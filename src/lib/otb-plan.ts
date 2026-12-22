import { MONTHS, OTB_MONTHS, type OtbRow, type StoreSkuInventory, type StoreSkuSalesFact } from '../data/fixtures'
import { runModelWithFallback } from './forecast'

type SalesHistory = {
  storeId: string
  sku: string
  categoryId: string
  gender: StoreSkuSalesFact['gender']
  size: string
  estimated: boolean
  sales: number[]
  units: number[]
  markdown: number[]
}

type SkuForecast = SalesHistory & {
  forecastSales: number[]
  forecastUnits: number[]
  markdownRate: number
  forecastModel: string
}

const keyOf = (storeId: string, sku: string) => `${storeId}\u0000${sku}`

function forecastByStoreSku(salesFacts: StoreSkuSalesFact[]) {
  const histories = new Map<string, SalesHistory>()
  for (const fact of salesFacts) {
    const month = MONTHS[fact.m]
    if (!month) throw new Error(`Store-SKU sales row contains unknown month index ${fact.m}.`)
    const key = keyOf(fact.storeId, fact.sku)
    let history = histories.get(key)
    if (!history) {
      history = {
        storeId: fact.storeId,
        sku: fact.sku,
        categoryId: fact.categoryId,
        gender: fact.gender,
        size: fact.size,
        estimated: fact.estimated,
        sales: Array(MONTHS.length).fill(0),
        units: Array(MONTHS.length).fill(0),
        markdown: Array(MONTHS.length).fill(0),
      }
      histories.set(key, history)
    } else if (history.categoryId !== fact.categoryId || history.size !== fact.size || history.gender !== fact.gender) {
      throw new Error(`Store-SKU sales rows disagree on product dimensions for ${fact.storeId} / ${fact.sku}.`)
    }
    history.sales[fact.m] += fact.sales
    history.units[fact.m] += fact.units
    history.markdown[fact.m] += fact.markdown
    history.estimated ||= fact.estimated
  }

  return [...histories.values()].flatMap((history): SkuForecast[] => {
    if (!history.sales.some((value) => value > 0) && !history.units.some((value) => value > 0)) return []
    const salesRun = runModelWithFallback('ensemble', history.sales, OTB_MONTHS.length, undefined, 12, `sales for store ${history.storeId}, SKU ${history.sku}`)
    const unitsRun = runModelWithFallback('ensemble', history.units, OTB_MONTHS.length, undefined, 12, `units for store ${history.storeId}, SKU ${history.sku}`)
    const forecastSales = salesRun.values
    const forecastUnits = unitsRun.values
    for (let index = 0; index < OTB_MONTHS.length; index++) {
      if (!Number.isFinite(forecastSales[index]) || !Number.isFinite(forecastUnits[index])) {
        throw new Error(`Could not forecast store ${history.storeId}, SKU ${history.sku}.`)
      }
      forecastSales[index] = Math.max(0, forecastSales[index])
      forecastUnits[index] = Math.max(0, forecastUnits[index])
    }
    const trailingStart = Math.max(0, MONTHS.length - 12)
    const trailingSales = history.sales.slice(trailingStart).reduce((total, value) => total + value, 0)
    const trailingMarkdown = history.markdown.slice(trailingStart).reduce((total, value) => total + value, 0)
    const markdownRate = trailingSales + trailingMarkdown > 0
      ? Math.min(0.95, trailingMarkdown / (trailingSales + trailingMarkdown))
      : 0
    return [{
      ...history,
      forecastSales,
      forecastUnits,
      markdownRate,
      forecastModel: salesRun.fallbackUsed || unitsRun.fallbackUsed
        ? 'Seasonal moving average fallback'
        : 'Ensemble',
    }]
  })
}

/** Forecast each store-SKU series first, then join its plan to the matching inventory snapshot. */
export function generateOtbPlan(salesFacts: StoreSkuSalesFact[], inventoryRows: StoreSkuInventory[]): OtbRow[] {
  const forecasts = forecastByStoreSku(salesFacts)
  const inventoryByKey = new Map<string, StoreSkuInventory>()
  for (const row of inventoryRows) {
    const key = keyOf(row.storeId, row.sku)
    if (inventoryByKey.has(key)) throw new Error(`Duplicate store inventory row for ${row.storeId} / ${row.sku}.`)
    inventoryByKey.set(key, row)
  }

  return forecasts.flatMap((forecast) => {
    const inventory = inventoryByKey.get(keyOf(forecast.storeId, forecast.sku))
    if (!inventory) throw new Error(`Forecast for store ${forecast.storeId}, SKU ${forecast.sku} has no matching inventory row.`)
    if (
      inventory.categoryId !== forecast.categoryId ||
      inventory.gender !== forecast.gender ||
      inventory.size !== forecast.size
    ) {
      throw new Error(`Inventory product dimensions do not match forecast for store ${forecast.storeId}, SKU ${forecast.sku}.`)
    }

    const price = inventory.price
    const weeklyDemand = inventory.sold4w / 4
    const currentCoverWeeks = weeklyDemand > 0
      ? inventory.onHand / weeklyDemand
      : inventory.coverageWeeks
    const targetCoverWeeks = Math.min(52, Math.max(0, currentCoverWeeks))
    let bomUnits = inventory.onHand
    let existingReceiptsUnits = inventory.onOrder + inventory.inTransit

    return OTB_MONTHS.map((monthLabel, monthIndex) => {
      const forecastUnits = forecast.forecastUnits[monthIndex]
      const plannedSales = forecast.forecastSales[monthIndex]
      const plannedMarkdown = forecast.markdownRate < 1
        ? plannedSales * forecast.markdownRate / (1 - forecast.markdownRate)
        : 0
      const targetEomUnits = forecastUnits * (targetCoverWeeks / 4)
      const requiredReceiptsUnits = Math.max(0, targetEomUnits + forecastUnits - bomUnits)
      const plannedReceiptsUnits = Math.max(existingReceiptsUnits, requiredReceiptsUnits)
      const eomUnits = Math.max(0, bomUnits + plannedReceiptsUnits - forecastUnits)
      const row: OtbRow = {
        monthLabel,
        storeId: forecast.storeId,
        sku: forecast.sku,
        categoryId: forecast.categoryId,
        gender: forecast.gender,
        size: forecast.size,
        forecastModel: forecast.forecastModel,
        forecastUnits,
        plannedSales,
        plannedMarkdown,
        bom: bomUnits * price,
        eom: eomUnits * price,
        plannedReceipts: plannedReceiptsUnits * price,
        plannedReceiptsUnits,
        estimated: forecast.estimated || inventory.estimated,
      }
      bomUnits = eomUnits
      existingReceiptsUnits = 0
      return row
    })
  })
}
