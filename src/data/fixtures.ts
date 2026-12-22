import salesFactsUrl from './sales-facts.csv?url'
import inventoryUrl from './inventory.csv?url'
import coverageUrl from './coverage.csv?url'
import storeSkuSalesUrl from './store-sku-sales.csv?url'
import storeSkuInventoryUrl from './store-sku-inventory.csv?url'
import storesCsv from './stores.csv?raw'

// ---------------------------------------------------------------------------
// Dimensions
// ---------------------------------------------------------------------------
export const SOURCE_CURRENCY = 'USD'
export const CURRENCY = 'INR'
export const USD_TO_INR = 84
export const RETAIL_DATA_URLS = [salesFactsUrl, inventoryUrl, coverageUrl, storeSkuSalesUrl, storeSkuInventoryUrl] as const

export type Category = {
  id: string
  name: string
  image: string
  aur: number // average unit retail
  imu: number // initial markup (gross margin before markdowns)
  growth: number // YoY growth factor
  seasonality: number[] // Jan..Dec index
  genderMix: [number, number, number, number] // Women, Men, Kids, Unisex
}

export const CATEGORIES: Category[] = [
  { id: 'dresses', name: 'Dresses', image: 'cat-womenswear.png', aur: 118, imu: 0.66, growth: 1.09,
    seasonality: [0.6, 0.7, 0.95, 1.15, 1.35, 1.45, 1.3, 1.1, 0.9, 0.8, 0.85, 1.1], genderMix: [0.88, 0, 0.12, 0] },
  { id: 'tops', name: 'Tops & Shirts', image: 'cat-menswear.png', aur: 54, imu: 0.68, growth: 1.04,
    seasonality: [0.75, 0.8, 1.0, 1.1, 1.2, 1.25, 1.15, 1.05, 0.95, 0.9, 0.95, 1.1], genderMix: [0.48, 0.36, 0.1, 0.06] },
  { id: 'knitwear', name: 'Knitwear', image: 'cat-menswear.png', aur: 96, imu: 0.64, growth: 1.11,
    seasonality: [1.1, 0.85, 0.65, 0.5, 0.4, 0.35, 0.45, 0.8, 1.2, 1.45, 1.6, 1.75], genderMix: [0.5, 0.38, 0.08, 0.04] },
  { id: 'outerwear', name: 'Outerwear', image: 'hero.png', aur: 248, imu: 0.62, growth: 1.02,
    seasonality: [1.0, 0.7, 0.6, 0.55, 0.35, 0.25, 0.3, 0.6, 1.15, 1.6, 1.85, 1.7], genderMix: [0.52, 0.4, 0.08, 0] },
  { id: 'denim', name: 'Denim', image: 'cat-denim.png', aur: 89, imu: 0.63, growth: 0.97,
    seasonality: [0.85, 0.85, 1.0, 1.0, 0.95, 0.9, 0.95, 1.15, 1.25, 1.05, 1.0, 1.05], genderMix: [0.5, 0.38, 0.12, 0] },
  { id: 'footwear', name: 'Footwear', image: 'cat-footwear.png', aur: 132, imu: 0.58, growth: 1.07,
    seasonality: [0.8, 0.8, 1.05, 1.1, 1.05, 1.0, 0.95, 1.05, 1.1, 1.0, 1.05, 1.15], genderMix: [0.46, 0.38, 0.12, 0.04] },
  { id: 'accessories', name: 'Accessories', image: 'cat-accessories.png', aur: 46, imu: 0.71, growth: 1.13,
    seasonality: [0.7, 0.85, 0.9, 0.95, 1.0, 1.0, 0.95, 0.9, 0.95, 1.05, 1.35, 1.95], genderMix: [0.58, 0.2, 0.04, 0.18] },
  { id: 'kidswear', name: 'Kidswear', image: 'cat-kids.png', aur: 34, imu: 0.65, growth: 1.05,
    seasonality: [0.7, 0.75, 0.95, 1.0, 1.0, 1.05, 1.2, 1.45, 1.2, 0.9, 0.95, 1.2], genderMix: [0, 0, 1, 0] },
]

export const GENDERS = ['Women', 'Men', 'Kids', 'Unisex'] as const
export type Gender = (typeof GENDERS)[number]

export type Store = {
  id: string
  country: string
  state: string
  name: string
  city: string
  format: 'Flagship' | 'Core' | 'Outlet' | 'Digital'
  channel: 'Stores' | 'Online'
  size: number // volume factor
  sqft: number
}

const STORE_FORMATS = ['Flagship', 'Core', 'Outlet', 'Digital'] as const
const STORE_CHANNELS = ['Stores', 'Online'] as const
export const STORES: Store[] = parseCsv(storesCsv).map((row) => {
  if (!STORE_FORMATS.includes(row.format as (typeof STORE_FORMATS)[number])) throw new Error(`Unknown store format "${row.format}".`)
  if (!STORE_CHANNELS.includes(row.channel as (typeof STORE_CHANNELS)[number])) throw new Error(`Unknown store channel "${row.channel}".`)
  return {
    id: row.id,
    country: row.country,
    state: row.state,
    city: row.city,
    name: row.name,
    format: row.format as Store['format'],
    channel: row.channel as Store['channel'],
    size: numberField(row, 'size'),
    sqft: numberField(row, 'sqft'),
  }
})
export const COUNTRIES = [...new Set(STORES.map((store) => store.country))]
export const STATES = [...new Set(STORES.map((store) => store.state))]
export const REGIONS = STATES
export const CITIES = [...new Set(STORES.map((store) => store.city))]
export const CHANNELS = ['Stores', 'Online'] as const

const APPAREL_SIZES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL']
const KIDS_SIZES = ['2Y', '4Y', '6Y', '8Y', '10Y', '12Y', '14Y']
const ADULT_SHOE_SIZES = ['US 5', 'US 6', 'US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12']
const KIDS_SHOE_SIZES = ['US K 1', 'US K 2', 'US K 3', 'US K 4', 'US K 5', 'US K 6']

export const SIZE_OPTIONS = [
  ...APPAREL_SIZES,
  ...KIDS_SIZES,
  ...KIDS_SHOE_SIZES,
  ...ADULT_SHOE_SIZES,
  'One size',
]

export function sizesFor(categoryId: string, gender: Gender): string[] {
  if (categoryId === 'accessories') return ['One size']
  if (categoryId === 'footwear') return gender === 'Kids' ? KIDS_SHOE_SIZES : ADULT_SHOE_SIZES
  return gender === 'Kids' ? KIDS_SIZES : APPAREL_SIZES
}

function splitUnits(total: number, weights: number[]) {
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0)
  const exact = weights.map((weight) => total * weight / weightTotal)
  const allocated = exact.map(Math.floor)
  const remainder = total - allocated.reduce((sum, units) => sum + units, 0)
  const order = exact.map((value, index) => ({ index, fraction: value - allocated[index] })).sort((a, b) => b.fraction - a.fraction)
  for (let i = 0; i < remainder; i++) allocated[order[i % order.length].index]++
  return allocated
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export type Month = { index: number; year: number; month: number; label: string; short: string; season: 'SS' | 'AW' }

/** Actuals run Jan 2024 → Nov 2026 (35 closed months). */
export const MONTHS: Month[] = Array.from({ length: 35 }, (_, i) => {
  const year = 2024 + Math.floor(i / 12)
  const month = i % 12
  return {
    index: i,
    year,
    month,
    label: `${MONTH_NAMES[month]} ${year}`,
    short: `${MONTH_NAMES[month]} ’${String(year).slice(2)}`,
    season: month >= 1 && month <= 6 ? 'SS' : 'AW',
  }
})
export const LAST_ACTUAL = MONTHS.length - 1
export const monthLabel = (year: number, month: number) => `${MONTH_NAMES[month]} ${year}`
export const MONTH_ABBR = MONTH_NAMES

export type Week = { index: number; start: string; label: string }

const DAY_MS = 86400000
const firstMonthStart = Date.UTC(MONTHS[0].year, MONTHS[0].month, 1)
const firstWeekStart = firstMonthStart - ((new Date(firstMonthStart).getUTCDay() + 6) % 7) * DAY_MS
const lastMonthEnd = Date.UTC(MONTHS[LAST_ACTUAL].year, MONTHS[LAST_ACTUAL].month + 1, 0)
const lastWeekStart = lastMonthEnd - ((new Date(lastMonthEnd).getUTCDay() + 6) % 7) * DAY_MS

export const WEEKS: Week[] = Array.from({ length: Math.floor((lastWeekStart - firstWeekStart) / (7 * DAY_MS)) + 1 }, (_, index) => {
  const date = new Date(firstWeekStart + index * 7 * DAY_MS)
  const start = date.toISOString().slice(0, 10)
  const label = `${MONTH_NAMES[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, '0')} ’${String(date.getUTCFullYear()).slice(-2)}`
  return { index, start, label }
})
export const LAST_ACTUAL_WEEK = WEEKS.length - 1

// ---------------------------------------------------------------------------
// Sales facts: month × category × store × gender × size
// ---------------------------------------------------------------------------
export type SalesFact = {
  m: number
  c: number
  s: number
  g: number
  z: string
  units: number
  sales: number
  cost: number
  markdown: number
}

export type WeeklySalesFact = SalesFact & { w: number; weekStart: string }
export const SALES_FACTS: SalesFact[] = []
export const WEEKLY_SALES_FACTS: WeeklySalesFact[] = []

// ---------------------------------------------------------------------------
// Styles (SKU-level inventory snapshot as of 30 Nov 2026)
// ---------------------------------------------------------------------------
export type InventoryStatus = 'stockout' | 'depleting' | 'healthy' | 'excess' | 'aged'

export type Style = {
  id: string
  name: string
  colorway: string
  size: string
  categoryId: string
  gender: Gender
  season: string
  price: number
  cost: number
  onHand: number
  onOrder: number
  inTransit: number
  sold4w: number
  soldPrev4w: number
  soldToDate: number
  ageWeeks: number
  weeksOfCover: number
  sellThrough: number
  status: InventoryStatus
  nextReceipt: string | null
  stores: number // number of doors stocking
}

export const STYLES: Style[] = []

export type StoreSkuSalesFact = {
  m: number
  storeId: string
  sku: string
  categoryId: string
  gender: Gender
  size: string
  units: number
  sales: number
  cost: number
  markdown: number
  estimated: boolean
}

export type WeeklyStoreSkuSalesFact = StoreSkuSalesFact & { w: number; weekStart: string }

export type StoreSkuInventory = {
  snapshotDate: string
  storeId: string
  sku: string
  styleName: string
  colorway: string
  categoryId: string
  gender: Gender
  size: string
  season: string
  price: number
  cost: number
  onHand: number
  onOrder: number
  inTransit: number
  sold4w: number
  soldPrev4w: number
  soldToDate: number
  coverageWeeks: number
  weeksOfCover: number
  sellThrough: number
  estimated: boolean
}

export const STORE_SKU_SALES_FACTS: StoreSkuSalesFact[] = []
export const WEEKLY_STORE_SKU_SALES_FACTS: WeeklyStoreSkuSalesFact[] = []
export const STORE_SKU_INVENTORY: StoreSkuInventory[] = []

export const COVERAGE_BY_SIZE: Record<string, (number | null)[][]> = Object.fromEntries(
  SIZE_OPTIONS.map((size) => [
    size,
    Array.from({ length: STORES.length }, () => Array<number | null>(CATEGORIES.length).fill(null)),
  ]),
)

// ---------------------------------------------------------------------------
// Open-to-buy plan (Dec 2026 → May 2027)
// ---------------------------------------------------------------------------
export type OtbRow = {
  monthLabel: string
  storeId: string
  sku: string
  categoryId: string
  gender: Gender
  size: string
  forecastModel: string
  forecastUnits: number
  plannedSales: number
  plannedMarkdown: number
  bom: number
  eom: number
  plannedReceipts: number
  plannedReceiptsUnits: number
  estimated: boolean
}

export const OTB_MONTHS = ['Dec 2026', 'Jan 2027', 'Feb 2027', 'Mar 2027', 'Apr 2027', 'May 2027']

export const OTB_PLAN: OtbRow[] = []
export function replaceOtbPlan(rows: OtbRow[]) {
  replaceContents(OTB_PLAN, rows)
}

// ---------------------------------------------------------------------------
// Insights + saved reports gallery
// ---------------------------------------------------------------------------
export type Insight = {
  id: string
  tone: 'risk' | 'warn' | 'good' | 'info'
  title: string
  body: string
  action: string
  to: '/app/inventory' | '/app/sales' | '/app/forecast' | '/app/otb' | '/app/assortment'
}

export const INSIGHTS: Insight[] = [
  { id: 'i1', tone: 'risk', title: 'Knitwear will stock out before the holiday peak',
    body: 'Halden Merino Crew and Isla Cashmere Rib have under 2 weeks of cover; December demand is forecast +18% vs November.',
    action: 'Review replenishment', to: '/app/inventory' },
  { id: 'i2', tone: 'warn', title: 'Denim is trending −3.4% vs last year',
    body: 'Softness is concentrated in Men’s slim fits at Core doors. Wide and barrel legs are holding.',
    action: 'Open Denim sales cut', to: '/app/sales' },
  { id: 'i3', tone: 'good', title: 'Accessories beat plan for 5 straight months',
    body: 'Digital over-indexes at 34% of category sales. Consider lifting Q1 buy depth by 8–10%.',
    action: 'Adjust open-to-buy', to: '/app/otb' },
  { id: 'i4', tone: 'info', title: 'Holt-Winters outperforms on Outerwear',
    body: 'Backtest WAPE 6.8% vs 11.2% for seasonal naive across the last 6 closed months.',
    action: 'Generate forecast', to: '/app/forecast' },
]

export type SavedReport = {
  id: string
  title: string
  owner: string
  role: string
  updated: string
  views: number
  tags: string[]
  cover: string
  kind: 'Sales' | 'Inventory' | 'Forecast' | 'Assortment'
  spark: number[]
}

export const SAVED_REPORTS: SavedReport[] = [
  { id: 'r1', title: 'AW26 Knitwear Sell-through by Door', owner: 'Amara Okafor', role: 'Senior Merchandiser', updated: '2h ago', views: 214, tags: ['Knitwear', 'AW26', 'Stores'], cover: 'cat-menswear.png', kind: 'Sales', spark: [12, 14, 13, 17, 21, 26, 31, 29, 35] },
  { id: 'r2', title: 'Holiday Outerwear Demand — Holt-Winters', owner: 'Teo Lindqvist', role: 'Demand Planner', updated: 'Yesterday', views: 168, tags: ['Outerwear', 'Forecast'], cover: 'hero.png', kind: 'Forecast', spark: [8, 9, 12, 18, 24, 30, 33, 28, 22] },
  { id: 'r3', title: 'Footwear Size-Curve Gaps', owner: 'Priya Raman', role: 'Allocation Analyst', updated: '3 days ago', views: 92, tags: ['Footwear', 'Size'], cover: 'cat-footwear.png', kind: 'Inventory', spark: [20, 19, 17, 18, 15, 12, 13, 11, 9] },
  { id: 'r4', title: 'Womenswear Dresses — SS27 Pre-buy', owner: 'Lucía Ferrer', role: 'Buyer, Womenswear', updated: '5 days ago', views: 301, tags: ['Dresses', 'SS27', 'Buy'], cover: 'cat-womenswear.png', kind: 'Assortment', spark: [6, 8, 11, 15, 19, 22, 26, 31, 34] },
  { id: 'r5', title: 'Accessories Digital Uplift Study', owner: 'Jonah Achterberg', role: 'E-com Merchandiser', updated: '1 week ago', views: 77, tags: ['Accessories', 'Online'], cover: 'cat-accessories.png', kind: 'Sales', spark: [10, 12, 15, 14, 18, 21, 24, 27, 33] },
  { id: 'r6', title: 'Denim Excess & Markdown Ladder', owner: 'Amara Okafor', role: 'Senior Merchandiser', updated: '1 week ago', views: 133, tags: ['Denim', 'Markdown'], cover: 'cat-denim.png', kind: 'Inventory', spark: [30, 29, 31, 28, 25, 24, 22, 19, 17] },
  { id: 'r7', title: 'Kidswear Back-to-School Recap', owner: 'Mei Tanaka', role: 'Planner, Kids', updated: '2 weeks ago', views: 58, tags: ['Kidswear', 'Seasonal'], cover: 'cat-kids.png', kind: 'Sales', spark: [9, 11, 14, 22, 31, 27, 18, 13, 12] },
]

export const CURRENT_USER = { name: 'Amara Okafor', role: 'Senior Merchandiser', initials: 'AO' }

type CsvRow = Record<string, string>

function parseCsv(text: string): CsvRow[] {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        value += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        value += char
      }
    } else if (char === '"' && value.length === 0) {
      quoted = true
    } else if (char === ',') {
      row.push(value)
      value = ''
    } else if (char === '\n') {
      row.push(value.replace(/\r$/, ''))
      if (row.some((cell) => cell.length)) rows.push(row)
      row = []
      value = ''
    } else {
      value += char
    }
  }
  if (quoted) throw new Error('CSV data contains an unterminated quoted field.')
  if (value.length || row.length) {
    row.push(value.replace(/\r$/, ''))
    if (row.some((cell) => cell.length)) rows.push(row)
  }
  const headers = rows.shift()
  if (!headers?.length) throw new Error('CSV data is missing its header row.')
  return rows.map((cells, rowIndex) => {
    if (cells.length !== headers.length) throw new Error(`CSV row ${rowIndex + 2} has ${cells.length} values; expected ${headers.length}.`)
    return Object.fromEntries(headers.map((header, index) => [header, cells[index]]))
  })
}

function numberField(row: CsvRow, field: string) {
  const value = Number(row[field])
  if (!Number.isFinite(value)) throw new Error(`CSV field "${field}" must be numeric.`)
  return value
}

function replaceContents<T>(target: T[], values: T[]) {
  target.length = 0
  for (const value of values) target.push(value)
}

function deriveWeeklyFacts<T extends { m: number; units: number; sales: number; cost: number; markdown: number }>(
  facts: T[],
): (T & { w: number; weekStart: string })[] {
  const weekIndexByStart = new Map(WEEKS.map((week) => [week.start, week.index]))
  return facts.flatMap((fact) => {
    const month = MONTHS[fact.m]
    if (!month) throw new Error(`CSV sales row contains unknown month index ${fact.m}.`)
    const monthStart = Date.UTC(month.year, month.month, 1)
    const monthEnd = Date.UTC(month.year, month.month + 1, 1)
    const daysInMonth = (monthEnd - monthStart) / DAY_MS
    const firstWeekStart = monthStart - ((new Date(monthStart).getUTCDay() + 6) % 7) * DAY_MS
    const buckets: { start: string; days: number }[] = []
    for (let weekStart = firstWeekStart; weekStart < monthEnd; weekStart += 7 * DAY_MS) {
      const overlapStart = Math.max(monthStart, weekStart)
      const overlapEnd = Math.min(monthEnd, weekStart + 7 * DAY_MS)
      buckets.push({ start: new Date(weekStart).toISOString().slice(0, 10), days: (overlapEnd - overlapStart) / DAY_MS })
    }
    const unitBuckets = splitUnits(fact.units, buckets.map((bucket) => bucket.days))
    return buckets.map((bucket, index) => {
      const weekIndex = weekIndexByStart.get(bucket.start)
      if (weekIndex == null) throw new Error(`No weekly calendar entry for ${bucket.start}.`)
      const share = bucket.days / daysInMonth
      return {
        ...fact,
        w: weekIndex,
        weekStart: bucket.start,
        units: unitBuckets[index],
        sales: fact.sales * share,
        cost: fact.cost * share,
        markdown: fact.markdown * share,
      }
    })
  })
}

/** Load source CSVs and derive weekly series without changing monthly totals. */
export function loadRetailData(
  salesCsv: string,
  inventoryCsv: string,
  coverageCsv: string,
  storeSkuSalesCsv: string,
  storeSkuInventoryCsv: string,
) {
  const sales = parseCsv(salesCsv).map((row): SalesFact => ({
    m: numberField(row, 'month_index'),
    c: numberField(row, 'category_index'),
    s: numberField(row, 'store_index'),
    g: numberField(row, 'gender_index'),
    z: row.size,
    units: numberField(row, 'units'),
    sales: numberField(row, 'sales'),
    cost: numberField(row, 'cost'),
    markdown: numberField(row, 'markdown'),
  }))
  const weeklySales = deriveWeeklyFacts(sales)
  const styles = parseCsv(inventoryCsv).map((row): Style => {
    if (!GENDERS.includes(row.gender as Gender)) throw new Error(`Unknown inventory gender "${row.gender}".`)
    const statuses: InventoryStatus[] = ['stockout', 'depleting', 'healthy', 'excess', 'aged']
    if (!statuses.includes(row.status as InventoryStatus)) throw new Error(`Unknown inventory status "${row.status}".`)
    return {
      id: row.id,
      name: row.name,
      colorway: row.colorway,
      size: row.size,
      categoryId: row.category_id,
      gender: row.gender as Gender,
      season: row.season,
      price: numberField(row, 'price'),
      cost: numberField(row, 'cost'),
      onHand: numberField(row, 'on_hand'),
      onOrder: numberField(row, 'on_order'),
      inTransit: numberField(row, 'in_transit'),
      sold4w: numberField(row, 'sold_4w'),
      soldPrev4w: numberField(row, 'sold_prev_4w'),
      soldToDate: numberField(row, 'sold_to_date'),
      ageWeeks: numberField(row, 'age_weeks'),
      weeksOfCover: numberField(row, 'weeks_of_cover'),
      sellThrough: numberField(row, 'sell_through'),
      status: row.status as InventoryStatus,
      nextReceipt: row.next_receipt || null,
      stores: numberField(row, 'stores'),
    }
  })
  const storeIds = new Set(STORES.map((store) => store.id))
  const categoryIds = new Set(CATEGORIES.map((category) => category.id))
  const storeSkuSales = parseCsv(storeSkuSalesCsv).map((row): StoreSkuSalesFact => {
    if (!storeIds.has(row.store_id)) throw new Error(`Unknown store "${row.store_id}" in store-SKU sales data.`)
    if (!categoryIds.has(row.category_id)) throw new Error(`Unknown category "${row.category_id}" in store-SKU sales data.`)
    if (!GENDERS.includes(row.gender as Gender)) throw new Error(`Unknown gender "${row.gender}" in store-SKU sales data.`)
    return {
      m: numberField(row, 'month_index'),
      storeId: row.store_id,
      sku: row.sku,
      categoryId: row.category_id,
      gender: row.gender as Gender,
      size: row.size,
      units: numberField(row, 'units'),
      sales: numberField(row, 'sales'),
      cost: numberField(row, 'cost'),
      markdown: numberField(row, 'markdown'),
      estimated: row.estimated === 'true',
    }
  })
  const weeklyStoreSkuSales = deriveWeeklyFacts(storeSkuSales)
  const storeSkuInventory = parseCsv(storeSkuInventoryCsv).map((row): StoreSkuInventory => {
    if (!storeIds.has(row.store_id)) throw new Error(`Unknown store "${row.store_id}" in store-SKU inventory data.`)
    if (!categoryIds.has(row.category_id)) throw new Error(`Unknown category "${row.category_id}" in store-SKU inventory data.`)
    if (!GENDERS.includes(row.gender as Gender)) throw new Error(`Unknown gender "${row.gender}" in store-SKU inventory data.`)
    return {
      snapshotDate: row.snapshot_date,
      storeId: row.store_id,
      sku: row.sku,
      styleName: row.style_name,
      colorway: row.colorway,
      categoryId: row.category_id,
      gender: row.gender as Gender,
      size: row.size,
      season: row.season,
      price: numberField(row, 'retail_price'),
      cost: numberField(row, 'cost'),
      onHand: numberField(row, 'on_hand'),
      onOrder: numberField(row, 'on_order'),
      inTransit: numberField(row, 'in_transit'),
      sold4w: numberField(row, 'sold_4w'),
      soldPrev4w: numberField(row, 'sold_prev_4w'),
      soldToDate: numberField(row, 'sold_to_date'),
      coverageWeeks: numberField(row, 'coverage_weeks'),
      weeksOfCover: numberField(row, 'weeks_of_cover'),
      sellThrough: numberField(row, 'sell_through'),
      estimated: row.estimated === 'true',
    }
  })
  const inventoryKeys = new Set(storeSkuInventory.map((row) => `${row.storeId}\u0000${row.sku}`))
  for (const fact of storeSkuSales) {
    if (!inventoryKeys.has(`${fact.storeId}\u0000${fact.sku}`)) {
      throw new Error(`No store inventory row joins sales for store "${fact.storeId}" and SKU "${fact.sku}".`)
    }
  }
  const coverage = new Map(parseCsv(coverageCsv).map((row) => [
    `${row.size}:${row.store_index}:${row.category_index}`,
    numberField(row, 'weeks'),
  ]))
  if (!sales.length || !styles.length || !storeSkuSales.length || !storeSkuInventory.length) {
    throw new Error('One or more retail data sources are empty.')
  }
  replaceContents(SALES_FACTS, sales)
  replaceContents(WEEKLY_SALES_FACTS, weeklySales)
  replaceContents(STYLES, styles)
  replaceContents(STORE_SKU_SALES_FACTS, storeSkuSales)
  replaceContents(WEEKLY_STORE_SKU_SALES_FACTS, weeklyStoreSkuSales)
  replaceContents(STORE_SKU_INVENTORY, storeSkuInventory)
  for (const size of SIZE_OPTIONS) {
    for (let store = 0; store < STORES.length; store++) {
      for (let category = 0; category < CATEGORIES.length; category++) {
        COVERAGE_BY_SIZE[size][store][category] = coverage.get(`${size}:${store}:${category}`) ?? null
      }
    }
  }
}
