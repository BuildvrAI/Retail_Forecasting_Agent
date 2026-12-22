import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { CATEGORIES, GENDERS, LAST_ACTUAL, OTB_MONTHS, OTB_PLAN, SALES_FACTS, SIZE_OPTIONS, STATES, STORES, STORE_SKU_INVENTORY, STORE_SKU_SALES_FACTS, STYLES, WEEKS, WEEKLY_SALES_FACTS, loadRetailData, replaceOtbPlan, sizesFor } from '../data/fixtures'
import { EMPTY_FILTERS, breakdown, count, money, monthlySeries, storeSkuHistories, totals, weeklySeries } from './analytics'
import { DEFAULT_HW, backtest, runModel, runModelWithFallback } from './forecast'
import { storeSkuForecastCsv } from './forecast-export'
import { generateOtbPlan } from './otb-plan'

beforeAll(() => {
  loadRetailData(
    readFileSync(resolve(process.cwd(), 'src/data/sales-facts.csv'), 'utf8'),
    readFileSync(resolve(process.cwd(), 'src/data/inventory.csv'), 'utf8'),
    readFileSync(resolve(process.cwd(), 'src/data/coverage.csv'), 'utf8'),
    readFileSync(resolve(process.cwd(), 'src/data/store-sku-sales.csv'), 'utf8'),
    readFileSync(resolve(process.cwd(), 'src/data/store-sku-inventory.csv'), 'utf8'),
  )
  replaceOtbPlan(generateOtbPlan(STORE_SKU_SALES_FACTS, STORE_SKU_INVENTORY))
})

describe('currency formatting', () => {
  it('uses lakh and crore abbreviations for INR while retaining million counts', () => {
    expect(money(1_000_000 / 84)).toBe('₹10L')
    expect(money(10_000_000 / 84)).toBe('₹1.00Cr')
    expect(count(1_000_000)).toBe('1.00M')
  })
})

describe('size-level forecast export', () => {
  it('writes store, SKU, size, period, and prediction intervals to CSV', () => {
    const csv = storeSkuForecastCsv([{
      country: 'India',
      state: 'Maharashtra',
      city: 'Mumbai',
      storeId: 'MUM01',
      store: 'Colaba Flagship',
      sku: 'TL-TOP-001-M',
      styleName: 'Sample Top',
      categoryId: 'tops',
      gender: 'Women',
      size: 'M',
      grain: 'monthly',
      period: 'Dec 2026',
      measure: 'Net sales',
      unit: 'INR',
      model: 'Holt-Winters',
      forecast: 1200000,
      lower80: 1000000,
      upper80: 1400000,
      lower95: 800000,
      upper95: 1600000,
      estimated: true,
    }])

    expect(csv).toContain('"country","state","city","store_id","store","sku"')
    expect(csv).toContain('"India","Maharashtra","Mumbai","MUM01","Colaba Flagship","TL-TOP-001-M"')
    expect(csv).toContain('"Holt-Winters","1200000","1000000","1400000","800000","1600000","true"')
  })
})

describe('sparse store-SKU forecasts', () => {
  it('uses the seasonal moving-average baseline when the selected model returns non-finite values', () => {
    const sparseHistory = [...Array(12).fill(0), ...Array.from({ length: 23 }, (_, index) => index % 4 === 0 ? 2 : 0)]
    const result = runModelWithFallback('ensemble', sparseHistory, 6)

    expect(result.fallbackUsed).toBe(true)
    expect(result.values).toHaveLength(6)
    expect(result.values.every(Number.isFinite)).toBe(true)
    expect(result.values.some((value) => value > 0)).toBe(true)
  })
})

describe('size-level data', () => {
  it('uses the India store master and provides state/city cuts', () => {
    expect(STORES.every((store) => store.country === 'India')).toBe(true)
    expect(STATES).toContain('Maharashtra')
    expect(STORES.find((store) => store.id === 'MUM01')).toMatchObject({ state: 'Maharashtra', city: 'Mumbai' })
  })

  it('creates valid sizes for sales facts and inventory variants', () => {
    expect(SALES_FACTS.length).toBeGreaterThan(0)
    expect(SALES_FACTS.every((fact) => SIZE_OPTIONS.includes(fact.z))).toBe(true)
    expect(STYLES.every((style) => sizesFor(style.categoryId, style.gender).includes(style.size))).toBe(true)
    expect(WEEKLY_SALES_FACTS.length).toBeGreaterThan(SALES_FACTS.length)
    expect(WEEKS).toHaveLength(153)
    expect(sizesFor('footwear', 'Women')).toContain('US 8')
    expect(sizesFor('accessories', 'Women')).toEqual(['One size'])
  })

  it('preserves aggregate sales and units when slicing on size', () => {
    const allSizes = totals({ ...EMPTY_FILTERS, sizes: [...SIZE_OPTIONS] })
    const all = totals(EMPTY_FILTERS)
    const sizeRows = breakdown(EMPTY_FILTERS, 'size')

    expect(allSizes.sales).toBeCloseTo(all.sales, 6)
    expect(allSizes.units).toBe(all.units)
    expect(sizeRows.reduce((sum, row) => sum + row.sales, 0)).toBeCloseTo(all.sales, 6)
    expect(sizeRows.reduce((sum, row) => sum + row.units, 0)).toBe(all.units)

    const monthlySales = monthlySeries(EMPTY_FILTERS, 'sales').reduce((sum, value) => sum + value, 0)
    const weeklySales = weeklySeries(EMPTY_FILTERS, 'sales').reduce((sum, value) => sum + value, 0)
    const monthlyUnits = monthlySeries(EMPTY_FILTERS, 'units').reduce((sum, value) => sum + value, 0)
    const weeklyUnits = weeklySeries(EMPTY_FILTERS, 'units').reduce((sum, value) => sum + value, 0)
    expect(weeklySales).toBeCloseTo(monthlySales, 6)
    expect(weeklyUnits).toBe(monthlyUnits)
  })

  it('reconciles allocated store-SKU sales and inventory to their source totals', () => {
    const storeByIndex = STORES
    expect(STYLES.every((style) => style.onHand <= style.sold4w * 1.5)).toBe(true)
    expect(STYLES.some((style) => style.onHand === Math.floor(style.sold4w * 1.5))).toBe(true)
    const salesTotals = new Map<string, { units: number; sales: number }>()
    for (const fact of STORE_SKU_SALES_FACTS) {
      const key = `${fact.m}:${fact.storeId}:${fact.categoryId}:${fact.gender}:${fact.size}`
      const totals = salesTotals.get(key) ?? { units: 0, sales: 0 }
      totals.units += fact.units
      totals.sales += fact.sales
      salesTotals.set(key, totals)
    }

    for (const fact of SALES_FACTS) {
      const key = `${fact.m}:${storeByIndex[fact.s].id}:${CATEGORIES[fact.c].id}:${GENDERS[fact.g]}:${fact.z}`
      const totals = salesTotals.get(key)
      expect(totals).toBeDefined()
      expect(totals!.units).toBe(fact.units)
      expect(totals!.sales).toBeCloseTo(fact.sales, 6)
    }

    const stockBySku = new Map<string, number>()
    for (const row of STORE_SKU_INVENTORY) stockBySku.set(row.sku, (stockBySku.get(row.sku) ?? 0) + row.onHand)
    for (const style of STYLES) expect(stockBySku.get(style.id)).toBe(style.onHand)
  })

  it('backtests and forecasts a selected size at weekly and monthly grain', () => {
    const filters = { ...EMPTY_FILTERS, categories: ['tops'], sizes: ['M'], months: [], seasons: [] }
    const monthlyHistory = monthlySeries(filters, 'units')
    const weeklyHistory = weeklySeries(filters, 'units')
    const monthlyForecast = runModel('hw', monthlyHistory.slice(0, -6), 6)
    const weeklyForecast = runModel('hw', weeklyHistory.slice(0, -13), 12, DEFAULT_HW, 52)
    const weeklyTest = backtest('hw', weeklyHistory, 13, DEFAULT_HW, 52)

    expect(monthlyHistory).toHaveLength(LAST_ACTUAL + 1)
    expect(weeklyHistory).toHaveLength(WEEKS.length)
    expect(monthlyHistory.some((units) => units > 0)).toBe(true)
    expect(weeklyHistory.some((units) => units > 0)).toBe(true)
    expect(monthlyForecast).toHaveLength(6)
    expect(weeklyForecast).toHaveLength(12)
    expect(weeklyForecast.every(Number.isFinite)).toBe(true)
    expect(Number.isFinite(weeklyTest.accuracy.wape)).toBe(true)
  })

  it('forecasts each store-SKU first, then joins inventory to generate OTB', () => {
    const first = OTB_PLAN.find((row) => STORE_SKU_SALES_FACTS.some((fact) =>
      fact.storeId === row.storeId && fact.sku === row.sku && fact.sales > 0,
    ))
    if (!first) throw new Error('Expected OTB data to include a sales-linked store-SKU.')
    const inventory = STORE_SKU_INVENTORY.find((row) => row.storeId === first.storeId && row.sku === first.sku)
    if (!inventory) throw new Error('Expected store-SKU OTB to join its inventory snapshot.')
    const matchingRows = OTB_PLAN.filter((row) => row.storeId === first.storeId && row.sku === first.sku)
    const salesHistory = storeSkuHistories(EMPTY_FILTERS, 'monthly', 'sales').find((row) => row.storeId === first.storeId && row.sku === first.sku)
    const unitHistory = storeSkuHistories(EMPTY_FILTERS, 'monthly', 'units').find((row) => row.storeId === first.storeId && row.sku === first.sku)
    if (!salesHistory || !unitHistory) throw new Error('Expected sales history for the selected store-SKU.')
    const salesForecast = runModelWithFallback('ensemble', salesHistory.history, OTB_MONTHS.length).values.map((value) => Math.max(0, value))
    const unitForecast = runModelWithFallback('ensemble', unitHistory.history, OTB_MONTHS.length).values.map((value) => Math.max(0, value))

    expect(OTB_PLAN.length).toBeGreaterThan(0)
    expect(OTB_PLAN.some((row) => row.forecastModel === 'Seasonal moving average fallback')).toBe(true)
    expect(matchingRows.map((row) => row.monthLabel)).toEqual(OTB_MONTHS)
    expect(matchingRows[0].bom).toBeCloseTo(inventory.onHand * inventory.price, 6)
    expect(matchingRows.every((row) => row.forecastModel.length > 0)).toBe(true)
    matchingRows.forEach((row, index) => {
      expect(row.plannedSales).toBeCloseTo(salesForecast[index], 6)
      expect(row.forecastUnits).toBeCloseTo(unitForecast[index], 6)
    })
    expect(matchingRows.every((row) => [row.plannedSales, row.forecastUnits, row.plannedMarkdown, row.bom, row.eom, row.plannedReceipts, row.plannedReceiptsUnits].every(Number.isFinite))).toBe(true)
    expect(matchingRows.every((row) => row.plannedSales >= 0 && row.forecastUnits >= 0 && row.plannedMarkdown >= 0 && row.plannedReceipts >= 0 && row.eom >= 0)).toBe(true)
    expect(matchingRows[1].bom).toBeCloseTo(matchingRows[0].eom, 6)
  })
})
