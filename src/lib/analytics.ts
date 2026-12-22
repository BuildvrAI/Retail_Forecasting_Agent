import {
  CATEGORIES,
  GENDERS,
  LAST_ACTUAL,
  MONTHS,
  SALES_FACTS,
  CURRENCY,
  STORES,
  STORE_SKU_SALES_FACTS,
  USD_TO_INR,
  WEEKLY_STORE_SKU_SALES_FACTS,
  WEEKLY_SALES_FACTS,
  WEEKS,
  type SalesFact,
} from '../data/fixtures'

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------
export type PeriodKey = 'MTD' | 'L3M' | 'YTD' | 'L12M' | 'SS26' | 'AW26'

export const PERIODS: { key: PeriodKey; label: string; hint: string }[] = [
  { key: 'MTD', label: 'Month', hint: 'Nov 2026' },
  { key: 'L3M', label: 'Last 3 months', hint: 'Sep – Nov 2026' },
  { key: 'YTD', label: 'Year to date', hint: 'Jan – Nov 2026' },
  { key: 'L12M', label: 'Last 12 months', hint: 'Dec 2025 – Nov 2026' },
  { key: 'SS26', label: 'SS26 season', hint: 'Feb – Jul 2026' },
  { key: 'AW26', label: 'AW26 season', hint: 'Aug – Nov 2026 (to date)' },
]

export type Filters = {
  period: PeriodKey
  states: string[]
  cities: string[]
  channels: string[]
  genders: string[]
  categories: string[]
  stores: string[]
  sizes: string[]
  months: string[]
  storeFormats: string[]
  seasons: string[]
}

export const EMPTY_FILTERS: Filters = {
  period: 'YTD',
  states: [],
  cities: [],
  channels: [],
  genders: [],
  categories: [],
  stores: [],
  sizes: [],
  months: [],
  storeFormats: [],
  seasons: [],
}

/** Month indices [start, end] inclusive for the selected period (this year). */
export function periodRange(period: PeriodKey): [number, number] {
  const last = LAST_ACTUAL // Nov 2026
  switch (period) {
    case 'MTD':
      return [last, last]
    case 'L3M':
      return [last - 2, last]
    case 'YTD':
      return [24, last]
    case 'L12M':
      return [last - 11, last]
    case 'SS26':
      return [25, 30]
    case 'AW26':
      return [31, last]
  }
}

function matchesDims(f: SalesFact, filters: Filters) {
  const store = STORES[f.s]
  if (filters.states.length && !filters.states.includes(store.state)) return false
  if (filters.cities.length && !filters.cities.includes(store.city)) return false
  if (filters.channels.length && !filters.channels.includes(store.channel)) return false
  if (filters.stores.length && !filters.stores.includes(store.id)) return false
  if (filters.storeFormats.length && !filters.storeFormats.includes(store.format)) return false
  if (filters.genders.length && !filters.genders.includes(GENDERS[f.g])) return false
  if (filters.categories.length && !filters.categories.includes(CATEGORIES[f.c].id)) return false
  if (filters.sizes.length && !filters.sizes.includes(f.z)) return false
  if (filters.months.length && !filters.months.includes(String(f.m))) return false
  if (filters.seasons.length && !filters.seasons.includes(MONTHS[f.m].season)) return false
  return true
}

export function filterFacts(filters: Filters, range?: [number, number]) {
  const [a, b] = range ?? periodRange(filters.period)
  return SALES_FACTS.filter((f) => f.m >= a && f.m <= b && matchesDims(f, filters))
}

// ---------------------------------------------------------------------------
// Aggregation
// ---------------------------------------------------------------------------
export type Totals = {
  sales: number
  units: number
  cost: number
  markdown: number
}

export type Metrics = Totals & {
  margin: number
  marginPct: number
  aur: number
  mdPct: number
}

const zero = (): Totals => ({ sales: 0, units: 0, cost: 0, markdown: 0 })

function add(t: Totals, f: SalesFact) {
  t.sales += f.sales
  t.units += f.units
  t.cost += f.cost
  t.markdown += f.markdown
}

export function toMetrics(t: Totals): Metrics {
  const margin = t.sales - t.cost
  return {
    ...t,
    margin,
    marginPct: t.sales ? margin / t.sales : 0,
    aur: t.units ? t.sales / t.units : 0,
    mdPct: t.sales + t.markdown ? t.markdown / (t.sales + t.markdown) : 0,
  }
}

export function totals(filters: Filters, shiftYears = 0): Metrics {
  const [a, b] = periodRange(filters.period)
  const t = zero()
  for (const f of filterFacts(filters, [a - 12 * shiftYears, b - 12 * shiftYears])) add(t, f)
  return toMetrics(t)
}

export type Dimension = 'category' | 'month' | 'store' | 'state' | 'city' | 'gender' | 'channel' | 'season' | 'format' | 'size'

export const DIMENSIONS: { key: Dimension; label: string }[] = [
  { key: 'category', label: 'Category' },
  { key: 'month', label: 'Month' },
  { key: 'store', label: 'Store' },
  { key: 'state', label: 'State' },
  { key: 'city', label: 'City' },
  { key: 'gender', label: 'Gender' },
  { key: 'channel', label: 'Channel' },
  { key: 'format', label: 'Store format' },
  { key: 'season', label: 'Season' },
  { key: 'size', label: 'Size' },
]

function keyOf(f: SalesFact, dim: Dimension): string {
  const store = STORES[f.s]
  switch (dim) {
    case 'category':
      return CATEGORIES[f.c].name
    case 'month':
      return MONTHS[f.m].short.replace(/ ’\d\d/, '')
    case 'store':
      return `${store.city} · ${store.name}`
    case 'state':
      return store.state
    case 'city':
      return store.city
    case 'gender':
      return GENDERS[f.g]
    case 'channel':
      return store.channel
    case 'format':
      return store.format
    case 'season':
      return MONTHS[f.m].season === 'SS' ? 'Spring / Summer' : 'Autumn / Winter'
    case 'size':
      return f.z
  }
}

export type BreakdownRow = Metrics & {
  key: string
  ly: Metrics
  growth: number
  share: number
}

export function breakdown(filters: Filters, dim: Dimension): BreakdownRow[] {
  const [a, b] = periodRange(filters.period)
  const ty = new Map<string, Totals>()
  const ly = new Map<string, Totals>()
  const order: string[] = []
  for (const f of SALES_FACTS) {
    if (!matchesDims(f, filters)) continue
    const isTy = f.m >= a && f.m <= b
    const isLy = f.m >= a - 12 && f.m <= b - 12
    if (!isTy && !isLy) continue
    const k = keyOf(f, dim)
    const map = isTy ? ty : ly
    if (!ty.has(k) && !ly.has(k)) order.push(k)
    if (!map.has(k)) map.set(k, zero())
    add(map.get(k)!, f)
  }
  const total = [...ty.values()].reduce((s, t) => s + t.sales, 0)
  const rows = order.map((key) => {
    const m = toMetrics(ty.get(key) ?? zero())
    const l = toMetrics(ly.get(key) ?? zero())
    return { ...m, key, ly: l, growth: l.sales ? m.sales / l.sales - 1 : 0, share: total ? m.sales / total : 0 }
  })
  if (dim !== 'month') rows.sort((x, y) => y.sales - x.sales)
  return rows
}

/** Monthly totals across the full actuals history, for the active dimension filters. */
export function monthlySeries(filters: Filters, metric: keyof Totals = 'sales'): number[] {
  const out = new Array(MONTHS.length).fill(0)
  for (const f of SALES_FACTS) if (matchesDims(f, filters)) out[f.m] += f[metric]
  return out
}

/** Weekly observations allocated from the monthly CSV base by days in each calendar week. */
export function weeklySeries(filters: Filters, metric: keyof Totals = 'sales'): number[] {
  const out = new Array(WEEKS.length).fill(0)
  for (const f of WEEKLY_SALES_FACTS) if (matchesDims(f, filters)) out[f.w] += f[metric]
  return out
}

export type StoreSkuHistory = { storeId: string; sku: string; history: number[]; estimated: boolean }

export function storeSkuHistories(filters: Filters, grain: 'monthly' | 'weekly', measure: 'sales' | 'units'): StoreSkuHistory[] {
  const facts = grain === 'weekly' ? WEEKLY_STORE_SKU_SALES_FACTS : STORE_SKU_SALES_FACTS
  const bucketCount = grain === 'weekly' ? WEEKS.length : MONTHS.length
  const storesById = new Map(STORES.map((store) => [store.id, store]))
  const histories = new Map<string, StoreSkuHistory>()

  for (const fact of facts) {
    const store = storesById.get(fact.storeId)
    if (!store) throw new Error(`Unknown store "${fact.storeId}" in store-SKU sales facts.`)
    const month = MONTHS[fact.m]
    if (!month) throw new Error(`Unknown month index ${fact.m} in store-SKU sales facts.`)
    if (filters.states.length && !filters.states.includes(store.state)) continue
    if (filters.cities.length && !filters.cities.includes(store.city)) continue
    if (filters.channels.length && !filters.channels.includes(store.channel)) continue
    if (filters.stores.length && !filters.stores.includes(store.id)) continue
    if (filters.storeFormats.length && !filters.storeFormats.includes(store.format)) continue
    if (filters.genders.length && !filters.genders.includes(fact.gender)) continue
    if (filters.categories.length && !filters.categories.includes(fact.categoryId)) continue
    if (filters.sizes.length && !filters.sizes.includes(fact.size)) continue
    if (filters.months.length && !filters.months.includes(String(fact.m))) continue
    if (filters.seasons.length && !filters.seasons.includes(month.season)) continue

    const key = `${fact.storeId}\u0000${fact.sku}`
    let row = histories.get(key)
    if (!row) {
      row = { storeId: fact.storeId, sku: fact.sku, history: new Array(bucketCount).fill(0), estimated: fact.estimated }
      histories.set(key, row)
    }
    row.estimated ||= fact.estimated
    const bucket = grain === 'weekly' && 'w' in fact && typeof fact.w === 'number' ? fact.w : fact.m
    row.history[bucket] += fact[measure]
  }

  return [...histories.values()]
}

/** Two-dimensional matrix (rows × cols) of sales for heatmaps / pivots. */
export function matrix(filters: Filters, rowDim: Dimension, colDim: Dimension) {
  const rows = new Map<string, Map<string, number>>()
  const cols = new Set<string>()
  for (const f of filterFacts(filters)) {
    const r = keyOf(f, rowDim)
    const c = keyOf(f, colDim)
    cols.add(c)
    if (!rows.has(r)) rows.set(r, new Map())
    const row = rows.get(r)!
    row.set(c, (row.get(c) ?? 0) + f.sales)
  }
  return { rows, cols: [...cols] }
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export function money(v: number, compact = true) {
  const inr = v * USD_TO_INR
  if (!compact) return inr.toLocaleString('en-IN', { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 })
  const abs = Math.abs(inr)
  if (abs >= 1e7) return `₹${(inr / 1e7).toFixed(abs >= 1e8 ? 1 : 2)}Cr`
  if (abs >= 1e5) return `₹${(inr / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`
  if (abs >= 1e3) return `₹${(inr / 1e3).toFixed(1)}K`
  return `₹${inr.toFixed(0)}`
}

export function inrAUR(usdPerUnit: number) {
  return `₹${(usdPerUnit * USD_TO_INR).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function count(v: number, compact = true) {
  const abs = Math.abs(v)
  if (compact && abs >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (compact && abs >= 1e4) return `${(v / 1e3).toFixed(1)}K`
  return Math.round(v).toLocaleString('en-US')
}

export function pct(v: number, digits = 1, signed = false) {
  const s = `${(v * 100).toFixed(digits)}%`
  return signed && v > 0 ? `+${s}` : s
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
