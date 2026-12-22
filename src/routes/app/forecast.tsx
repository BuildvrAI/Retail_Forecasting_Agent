import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Lock, Sparkles, Trophy, RotateCcw, CloudUpload, History, FileDown } from 'lucide-react'
import { CATEGORIES, GENDERS, LAST_ACTUAL, LAST_ACTUAL_WEEK, MONTHS, MONTH_ABBR, SIZE_OPTIONS, STATES, STORES, STORE_SKU_INVENTORY, USD_TO_INR, WEEKS } from '../../data/fixtures'
import { count, filterFacts, money, monthlySeries, pct, storeSkuHistories, sum, weeklySeries, type Filters } from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import {
  DEFAULT_DRIVERS,
  DEFAULT_HW,
  MODELS,
  backtest,
  driverMultiplier,
  intervals,
  runModel,
  runModelWithFallback,
  type Drivers,
  type HwParams,
  type ModelId,
} from '../../lib/forecast'
import { storeSkuForecastCsv, type StoreSkuForecastExportRow } from '../../lib/forecast-export'
import { LineChart, Legend, PALETTE } from '../../components/charts'
import { Button, PageHeader, Segmented, cx } from '../../components/ui'

export const Route = createFileRoute('/app/forecast')({
  head: () => ({ meta: [{ title: 'Forecast studio · Threadline' }] }),
  component: ForecastStudio,
})

type Level = 'total' | 'category' | 'gender' | 'state' | 'store' | 'size'
type CutDimension = Exclude<Level, 'total'>
type Measure = 'units' | 'sales'
type Grain = 'monthly' | 'weekly'

const STEPS = [
  { n: 1, label: 'Scope', hint: 'What to forecast' },
  { n: 2, label: 'Model', hint: 'How to forecast' },
  { n: 3, label: 'Drivers', hint: 'What will change' },
  { n: 4, label: 'Review', hint: 'Adjust & publish' },
]

const SEASONAL_CATS = ['outerwear', 'knitwear', 'accessories']

function futureDate(index: number, grain: Grain) {
  if (grain === 'weekly') {
    const lastStart = new Date(`${WEEKS[LAST_ACTUAL_WEEK].start}T00:00:00Z`).getTime()
    return new Date(lastStart + (index + 1) * 7 * 86400000)
  }
  const monthIndex = MONTHS.length + index
  return new Date(Date.UTC(2024 + Math.floor(monthIndex / 12), monthIndex % 12, 1))
}

function futureLabel(index: number, grain: Grain, long = false) {
  const date = futureDate(index, grain)
  if (grain === 'weekly') {
    const label = `${MONTH_ABBR[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, '0')}`
    return long ? `Week of ${label}, ${date.getUTCFullYear()}` : label
  }
  return long
    ? `${MONTH_ABBR[date.getUTCMonth()]} ${date.getUTCFullYear()}`
    : `${MONTH_ABBR[date.getUTCMonth()]} ’${String(date.getUTCFullYear()).slice(-2)}`
}

function Slider({ label, value, min, max, step, onChange, fmt, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string; hint?: string }) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[13px]">
        <span className="font-semibold">{label}</span>
        <span className="num rounded-full bg-sand px-2 py-0.5 text-[12px] font-semibold">{fmt(value)}</span>
      </span>
      {hint && <span className="mt-0.5 block text-[11.5px] text-faint">{hint}</span>}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="mt-2.5 w-full accent-[#b9532f]"
      />
    </label>
  )
}

function ForecastStudio() {
  const { filters } = useFilters()
  const [step, setStep] = useState(1)
  const [level, setLevel] = useState<Level>('category')
  const [cutDimension, setCutDimension] = useState<CutDimension>('category')
  const [member, setMember] = useState<string>('outerwear')
  const [measure, setMeasure] = useState<Measure>('units')
  const [grain, setGrain] = useState<Grain>('monthly')
  const [horizon, setHorizon] = useState(6)
  const [model, setModel] = useState<ModelId>('hw')
  const [hw, setHw] = useState<HwParams>(DEFAULT_HW)
  const [compare, setCompare] = useState(false)
  const [drivers, setDrivers] = useState<Drivers>(DEFAULT_DRIVERS)
  const [overrides, setOverrides] = useState<Record<number, number>>({})
  const [published, setPublished] = useState<string | null>(null)

  const scopeFilters: Filters = useMemo(() => {
    const f = { ...filters }
    if (level === 'category') f.categories = [member]
    if (level === 'gender') f.genders = [member]
    if (level === 'state') f.states = [member]
    if (level === 'store') f.stores = [member]
    if (level === 'size') f.sizes = [member]
    return f
  }, [filters, level, member])

  const scopeName = level === 'total'
    ? 'India total'
    : level === 'category'
      ? CATEGORIES.find((c) => c.id === member)?.name ?? member
      : level === 'store'
        ? (() => {
            const store = STORES.find((candidate) => candidate.id === member)
            return store ? `${store.city} · ${store.name}` : member
          })()
        : level === 'size'
          ? `Size ${member}`
          : member
  const sizeLabel = level === 'size' ? member : filters.sizes.length ? filters.sizes.join(', ') : 'All sizes'
  const seasonLength = grain === 'weekly' ? 52 : 12
  const holdout = grain === 'weekly' ? 13 : 6
  const horizonUnit = grain === 'weekly' ? 'weeks' : 'months'
  const availableSizes = useMemo(
    () => new Set(filterFacts({ ...scopeFilters, sizes: [] }, [0, LAST_ACTUAL]).map((fact) => fact.z)),
    [scopeFilters],
  )
  const availableStores = useMemo(
    () => new Set(filterFacts({ ...scopeFilters, stores: [] }, [0, LAST_ACTUAL]).map((fact) => STORES[fact.s].id)),
    [scopeFilters],
  )
  const fmt = measure === 'units' ? (v: number) => count(v) : (v: number) => money(v)

  const modelFilters = useMemo(() => ({ ...scopeFilters, months: [], seasons: [] }), [scopeFilters])
  const history = useMemo(
    () => (grain === 'weekly' ? weeklySeries(modelFilters, measure) : monthlySeries(modelFilters, measure)),
    [grain, modelFilters, measure],
  )
  const seasonal = level === 'category' ? SEASONAL_CATS.includes(member) : true

  const board = useMemo(
    () =>
      MODELS.map((m) => ({ ...m, ...backtest(m.id, history, holdout, hw, seasonLength) })).sort((a, b) => a.accuracy.wape - b.accuracy.wape),
    [history, holdout, hw, seasonLength],
  )
  const bestId = board[0].id
  const selected = board.find((b) => b.id === model)!

  const cutForecastSeries = useMemo(() => {
    const inventoryByKey = new Map(STORE_SKU_INVENTORY.map((row) => [`${row.storeId}\u0000${row.sku}`, row]))
    const storesById = new Map(STORES.map((store) => [store.id, store]))
    const groups = new Map<string, { key: string; label: string; history: number[] }>()
    const comparisonFilters = { ...filters, months: [], seasons: [] }

    for (const series of storeSkuHistories(comparisonFilters, grain, measure)) {
      const inventory = inventoryByKey.get(`${series.storeId}\u0000${series.sku}`)
      const store = storesById.get(series.storeId)
      if (!inventory) throw new Error(`Missing inventory for forecast comparison store ${series.storeId}, SKU ${series.sku}.`)
      if (!store) throw new Error(`Unknown store "${series.storeId}" in forecast comparison.`)

      const key = cutDimension === 'category'
        ? inventory.categoryId
        : cutDimension === 'gender'
          ? inventory.gender
          : cutDimension === 'state'
            ? store.state
            : cutDimension === 'store'
              ? store.id
              : inventory.size
      const label = cutDimension === 'category'
        ? CATEGORIES.find((category) => category.id === key)?.name ?? key
        : cutDimension === 'store'
          ? `${store.city} · ${store.name}`
          : key
      let group = groups.get(key)
      if (!group) {
        group = { key, label, history: new Array(series.history.length).fill(0) }
        groups.set(key, group)
      }
      series.history.forEach((value, index) => {
        group!.history[index] += value
      })
    }

    return [...groups.values()]
      .filter((group) => group.history.some((value) => value > 0))
      .map((group) => {
        const forecast = runModelWithFallback(model, group.history, horizon, hw, seasonLength).values
        const seasonal = cutDimension !== 'category' || SEASONAL_CATS.includes(group.key)
        const values = forecast.map((value, index) =>
          Math.max(0, value * driverMultiplier(drivers, futureDate(index, grain).getUTCMonth(), seasonal)),
        )
        return { name: group.label, values, total: sum(values) }
      })
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)
      .map((series, index) => ({ ...series, color: PALETTE[index % PALETTE.length] }))
  }, [filters, grain, measure, cutDimension, model, horizon, hw, seasonLength, drivers])
  const cutForecastLabels = Array.from({ length: horizon }, (_, index) => futureLabel(index, grain))

  const base = useMemo(() => runModel(model, history, horizon, hw, seasonLength), [model, history, horizon, hw, seasonLength])
  const adjusted = base.map((v, i) => v * driverMultiplier(drivers, futureDate(i, grain).getUTCMonth(), seasonal))
  const final = adjusted.map((v, i) => overrides[i] ?? v)
  const band80 = intervals(final, selected.accuracy.wape, 1.28)
  const band95 = intervals(final, selected.accuracy.wape, 1.96)

  // Chart composition
  const SHOW = grain === 'weekly' ? 52 : 24
  const histStart = Math.max(0, history.length - SHOW)
  const historyLabels = grain === 'weekly'
    ? WEEKS.slice(histStart).map((week) => week.label)
    : MONTHS.slice(histStart).map((month) => month.short)
  const labels = [...historyLabels, ...Array.from({ length: horizon }, (_, i) => futureLabel(i, grain))]
  const pad = (arr: (number | null)[], before: number) => [...new Array(before).fill(null), ...arr]
  const lastActualIndex = history.length - 1
  const lastActual = history[lastActualIndex]
  const actualLine = [...history.slice(histStart), ...new Array(horizon).fill(null)]
  const fcLine = pad([lastActual, ...final], SHOW - 1)
  const lyLine = [...new Array(SHOW).fill(null), ...Array.from({ length: horizon }, (_, i) => history[lastActualIndex + 1 + i - seasonLength] ?? null)]
  const fitLine = pad([...selected.fitted], SHOW - holdout).slice(0, SHOW).concat(new Array(horizon).fill(null))
  const bands = [
    { lo: pad([lastActual, ...band95.map((b) => b[0])], SHOW - 1), hi: pad([lastActual, ...band95.map((b) => b[1])], SHOW - 1), color: PALETTE[0], opacity: 0.08 },
    { lo: pad([lastActual, ...band80.map((b) => b[0])], SHOW - 1), hi: pad([lastActual, ...band80.map((b) => b[1])], SHOW - 1), color: PALETTE[0], opacity: 0.14 },
  ]
  const compareLines = compare
    ? board
        .filter((b) => b.id !== model)
        .map((b, i) => ({
          name: b.name,
          color: ['#8c857b', '#7d8b5a', '#56607f', '#d6a34a', '#6b3a4a'][i],
          values: pad([lastActual, ...runModel(b.id, history, horizon, hw, seasonLength)], SHOW - 1),
          strokeWidth: 1.25,
          dashed: true,
        }))
    : []

  const totalFc = sum(final)
  const totalLy = sum(Array.from({ length: horizon }, (_, i) => history[lastActualIndex + 1 + i - seasonLength] ?? 0))

  const storeSkuForecasts = useMemo(() => {
    const inventoryByKey = new Map(STORE_SKU_INVENTORY.map((row) => [`${row.storeId}\u0000${row.sku}`, row]))
    const storesById = new Map(STORES.map((store) => [store.id, store]))
    return storeSkuHistories(modelFilters, grain, measure).flatMap((series) => {
      if (!series.history.some((value) => value > 0)) return []
      const key = `${series.storeId}\u0000${series.sku}`
      const inventory = inventoryByKey.get(key)
      const store = storesById.get(series.storeId)
      if (!inventory) throw new Error(`Missing inventory for forecast store ${series.storeId}, SKU ${series.sku}.`)
      if (!store) throw new Error(`Unknown store "${series.storeId}" in forecast output.`)

      const accuracy = backtest(model, series.history, holdout, hw, seasonLength).accuracy
      const isSeasonal = SEASONAL_CATS.includes(inventory.categoryId)
      const forecastRun = runModelWithFallback(model, series.history, horizon, hw, seasonLength)
      const forecast = forecastRun.values.map((value, index) =>
        value * driverMultiplier(drivers, futureDate(index, grain).getUTCMonth(), isSeasonal),
      )
      const band80 = intervals(forecast, accuracy.wape, 1.28)
      const band95 = intervals(forecast, accuracy.wape, 1.96)
      return [{
        store,
        inventory,
        estimated: series.estimated || inventory.estimated,
        forecastModel: forecastRun.fallbackUsed ? 'Seasonal moving avg. (sparse-data fallback)' : selected.name,
        points: forecast.map((value, index) => ({
          index,
          value,
          lower80: band80[index][0],
          upper80: band80[index][1],
          lower95: band95[index][0],
          upper95: band95[index][1],
        })),
      }]
    })
  }, [modelFilters, grain, measure, model, holdout, hw, seasonLength, horizon, drivers])

  const storeSkuForecastRows: StoreSkuForecastExportRow[] = storeSkuForecasts.flatMap(({ store, inventory, estimated, forecastModel, points }) =>
    points.map((point) => {
      const asDisplayValue = (value: number) => Number((measure === 'sales' ? value * USD_TO_INR : value).toFixed(2))
      return {
        country: store.country,
        state: store.state,
        city: store.city,
        storeId: store.id,
        store: store.name,
        sku: inventory.sku,
        styleName: inventory.styleName,
        categoryId: inventory.categoryId,
        gender: inventory.gender,
        size: inventory.size,
        grain,
        period: futureLabel(point.index, grain, true),
        measure: measure === 'sales' ? 'Net sales' : 'Units',
        unit: measure === 'sales' ? 'INR' : 'units',
        model: forecastModel,
        forecast: asDisplayValue(point.value),
        lower80: asDisplayValue(point.lower80),
        upper80: asDisplayValue(point.upper80),
        lower95: asDisplayValue(point.lower95),
        upper95: asDisplayValue(point.upper95),
        estimated,
      }
    }),
  )

  const downloadStoreSkuForecast = () => {
    const blob = new Blob([storeSkuForecastCsv(storeSkuForecastRows)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const safeScope = scopeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scope'
    link.href = url
    link.download = `forecast-by-store-sku-${safeScope}-${grain}-${measure}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const memberOptions =
    level === 'category'
      ? CATEGORIES.map((c) => ({ key: c.id, label: c.name }))
      : level === 'gender'
        ? GENDERS.map((gender) => ({ key: gender, label: gender }))
        : level === 'state'
          ? STATES.map((state) => ({ key: state, label: state }))
          : level === 'store'
            ? STORES.filter((store) => availableStores.has(store.id)).map((store) => ({
                key: store.id,
                label: `${store.city} · ${store.name}`,
              }))
            : level === 'size'
              ? SIZE_OPTIONS.map((size) => ({
                  key: size,
                  label: size,
                })).filter((option) => availableSizes.has(option.key))
              : []

  const publish = () => setPublished(`${scopeName} · ${selected.name} · ${horizon} ${horizonUnit}`)

  return (
    <div>
      <PageHeader
        eyebrow="Forecast studio · Demand planning"
        title="Generate a forecast"
        accent="you can stand behind."
        description="Forecast across India by category, state, city, store, or size. Review SKU-level forecasts at each store and download the complete store-SKU plan."
        actions={
          <Button variant="secondary">
            <History size={15} /> Versions
          </Button>
        }
      />

      {/* Stepper */}
      <ol className="mb-8 grid grid-cols-2 gap-2 md:grid-cols-4">
        {STEPS.map((s) => {
          const done = s.n < step
          const active = s.n === step
          return (
            <li key={s.n}>
              <button
                onClick={() => setStep(s.n)}
                className={cx(
                  'flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition',
                  active ? 'border-ink bg-ink text-white' : done ? 'border-line bg-paper' : 'border-line hover:border-ink/30',
                )}
              >
                <span
                  className={cx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[12px] font-semibold',
                    active ? 'bg-white text-ink' : done ? 'bg-good text-white' : 'bg-line-2 text-muted',
                  )}
                >
                  {done ? <Check size={14} strokeWidth={3} /> : s.n}
                </span>
                <span>
                  <span className="block text-[14px] font-semibold">{s.label}</span>
                  <span className={cx('block text-[11.5px]', active ? 'text-white/60' : 'text-muted')}>{s.hint}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[420px_1fr]">
        {/* Step panel */}
        <div className="card flex flex-col p-6 animate-rise" key={step}>
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <label className="eyebrow mb-2.5 block" htmlFor="forecast-level">Forecast level</label>
                <select
                  id="forecast-level"
                  value={level}
                  onChange={(event) => {
                    const l = event.target.value as Level
                    setLevel(l)
                    setOverrides({})
                    setMember(
                      l === 'category'
                        ? 'outerwear'
                        : l === 'gender'
                          ? 'Women'
                          : l === 'state'
                            ? STATES[0] ?? ''
                            : l === 'store'
                              ? STORES.find((store) => availableStores.has(store.id))?.id ?? ''
                            : l === 'size'
                              ? SIZE_OPTIONS.find((size) => availableSizes.has(size)) ?? ''
                              : '',
                    )
                  }}
                  className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] text-ink focus:border-ink focus:outline-none"
                >
                  <option value="total">Total</option>
                  <option value="category">Category</option>
                  <option value="gender">Gender</option>
                  <option value="state">State</option>
                  <option value="store">Store</option>
                  <option value="size">Size</option>
                </select>
              </div>
              {memberOptions.length > 0 && (
                <div>
                  <label className="eyebrow mb-2.5 block" htmlFor="forecast-member">Choose {level}</label>
                  <select
                    id="forecast-member"
                    value={member}
                    onChange={(event) => {
                      setMember(event.target.value)
                      setOverrides({})
                    }}
                    className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] text-ink focus:border-ink focus:outline-none"
                  >
                    {memberOptions.map((o) => (
                      <option key={o.key} value={o.key}>{o.label}</option>
                    ))}
                  </select>
                </div>
              )}
              {level === 'size' && memberOptions.length === 0 && (
                <p className="rounded-xl bg-paper p-3.5 text-[12.5px] text-muted">No sizes are available for the current global filters.</p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="eyebrow mb-2.5">Time grain</p>
                  <Segmented
                    value={grain}
                    onChange={(value) => {
                      setGrain(value)
                      setOverrides({})
                    }}
                    options={[{ key: 'monthly', label: 'Monthly' }, { key: 'weekly', label: 'Weekly' }]}
                  />
                </div>
                <div>
                  <p className="eyebrow mb-2.5">Measure</p>
                  <Segmented value={measure} onChange={(m) => { setMeasure(m); setOverrides({}) }} options={[{ key: 'units', label: 'Units' }, { key: 'sales', label: 'Net sales' }]} />
                </div>
                <div>
                  <p className="eyebrow mb-2.5">Horizon</p>
                  <Segmented
                    value={String(horizon)}
                    onChange={(h) => { setHorizon(parseInt(h)); setOverrides({}) }}
                    options={[3, 6, 12].map((value) => ({ key: String(value), label: `${value} ${grain === 'weekly' ? 'wk' : 'mo'}` }))}
                  />
                </div>
              </div>
              <p className="rounded-xl bg-paper p-3.5 text-[12.5px] leading-relaxed text-muted">
                Scope inherits country India, state, city, store, channel, format, gender, category, and size filters. Month and Season value filters are ignored so history remains continuous. Store-SKU sales and inventory are estimated from the linked base CSVs. History: Jan 2024 – Nov 2026 ({grain === 'weekly' ? `${WEEKS.length} weeks` : `${MONTHS.length} months`}).
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Backtest leaderboard · last {holdout} {grain === 'weekly' ? 'weeks' : 'months'}</p>
                <label className="flex items-center gap-2 text-[12.5px] font-semibold">
                  <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="accent-[#b9532f]" /> Overlay all
                </label>
              </div>
              <ul className="space-y-2">
                {board.map((b, i) => (
                  <li key={b.id}>
                    <button
                      onClick={() => setModel(b.id)}
                      className={cx('w-full rounded-2xl border p-4 text-left transition', model === b.id ? 'border-ink bg-paper' : 'border-line hover:border-ink/30')}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-2 text-[14px] font-semibold">
                            <span className="font-mono text-[11px] text-faint">#{i + 1}</span>
                            {b.name}
                            {b.id === bestId && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-clay-soft px-2 py-0.5 text-[10.5px] font-bold text-clay">
                                <Trophy size={11} /> Best fit
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-muted">{b.family} · {b.bestFor}</p>
                        </div>
                        <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', model === b.id ? 'border-ink bg-ink text-white' : 'border-line')}>
                          {model === b.id && <Check size={11} strokeWidth={3} />}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px]">
                        {[
                          ['WAPE', pct(b.accuracy.wape)],
                          ['MAPE', pct(b.accuracy.mape)],
                          ['Bias', pct(b.accuracy.bias, 1, true)],
                        ].map(([l, v]) => (
                          <div key={l} className="rounded-lg bg-white px-2 py-1.5 ring-1 ring-line">
                            <span className="block text-faint">{l}</span>
                            <span className="num font-semibold text-ink">{v}</span>
                          </div>
                        ))}
                      </div>
                    </button>
                  </li>
                ))}
                {[
                  ['Prophet', 'Additive with holidays & changepoints'],
                  ['LightGBM', 'Gradient boosting on price, promo, weather'],
                ].map(([n, d]) => (
                  <li key={n} className="flex items-center justify-between rounded-2xl border border-dashed border-line p-4 text-muted">
                    <span>
                      <span className="block text-[14px] font-semibold">{n}</span>
                      <span className="block text-[11.5px]">{d}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-line-2 px-2.5 py-1 text-[11px] font-semibold"><Lock size={11} /> Model service</span>
                  </li>
                ))}
              </ul>
              {(model === 'hw' || model === 'ensemble') && (
                <div className="space-y-4 rounded-2xl bg-paper p-4">
                  <div className="flex items-center justify-between">
                    <p className="eyebrow">Holt-Winters smoothing</p>
                    <button onClick={() => setHw(DEFAULT_HW)} className="flex items-center gap-1 text-[12px] font-semibold text-muted hover:text-ink"><RotateCcw size={12} /> Reset</button>
                  </div>
                  <Slider label="α  Level" value={hw.alpha} min={0.05} max={0.95} step={0.05} onChange={(alpha) => setHw({ ...hw, alpha })} fmt={(v) => v.toFixed(2)} />
                  <Slider label="β  Trend" value={hw.beta} min={0} max={0.5} step={0.01} onChange={(beta) => setHw({ ...hw, beta })} fmt={(v) => v.toFixed(2)} />
                  <Slider label="γ  Season" value={hw.gamma} min={0.05} max={0.95} step={0.05} onChange={(gamma) => setHw({ ...hw, gamma })} fmt={(v) => v.toFixed(2)} />
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <p className="text-[13px] leading-relaxed text-muted">Layer in commercial knowledge the history can’t see. Drivers multiply the statistical baseline for every forecast month.</p>
              <Slider label="Promotional uplift" hint="Planned campaigns, gift-with-purchase, loyalty events" value={drivers.promoUplift} min={-0.2} max={0.4} step={0.01} onChange={(promoUplift) => setDrivers({ ...drivers, promoUplift })} fmt={(v) => pct(v, 0, true)} />
              <Slider label="Price change" hint="Average change to full price vs last season" value={drivers.priceChange} min={-0.25} max={0.25} step={0.01} onChange={(priceChange) => setDrivers({ ...drivers, priceChange })} fmt={(v) => pct(v, 0, true)} />
              <Slider label="Price elasticity" hint="Category default −1.4; accessories are usually less elastic" value={drivers.elasticity} min={-3} max={-0.2} step={0.1} onChange={(elasticity) => setDrivers({ ...drivers, elasticity })} fmt={(v) => v.toFixed(1)} />
              <Slider label="New doors opening" hint="Each adds roughly 4.5% at comparable store size" value={drivers.newDoors} min={0} max={5} step={1} onChange={(newDoors) => setDrivers({ ...drivers, newDoors })} fmt={(v) => `${v}`} />
              <div>
                <p className="mb-2.5 text-[13px] font-semibold">Winter outlook</p>
                <Segmented value={drivers.weather} onChange={(weather) => setDrivers({ ...drivers, weather })} options={[{ key: 'mild', label: 'Mild' }, { key: 'normal', label: 'Normal' }, { key: 'cold', label: 'Cold' }]} />
                <p className="mt-1.5 text-[11.5px] text-faint">Affects seasonal categories in Oct – Feb only.</p>
              </div>
              <div>
                <p className="eyebrow mb-2.5">Retail calendar in horizon</p>
                <div className="flex flex-wrap gap-1.5">
                  {['Holiday gifting · Dec', 'Boxing Day sale · Dec', 'January clearance', 'Valentine’s · Feb', 'SS27 launch · Mar', 'Easter · Apr'].slice(0, Math.max(3, horizon)).map((e) => (
                    <span key={e} className="rounded-full border border-line px-3 py-1 text-[12px] font-medium">{e}</span>
                  ))}
                </div>
              </div>
              <button onClick={() => setDrivers(DEFAULT_DRIVERS)} className="flex items-center gap-1 self-start text-[12.5px] font-semibold text-muted hover:text-ink"><RotateCcw size={12} /> Reset drivers</button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <p className="text-[13px] leading-relaxed text-muted">Type over any month to override the system forecast. Overrides are tracked and shown in the chart.</p>
              <div className="overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-[13px]">
                  <thead className="bg-paper text-[11.5px] text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">{grain === 'weekly' ? 'Week' : 'Month'}</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">Size</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">System</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Final</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">vs LY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {final.map((v, i) => {
                      const lyV = history[lastActualIndex + 1 + i - seasonLength]
                      return (
                        <tr key={i} className="border-t border-line-2">
                          <th scope="row" className="px-3 py-2 text-left font-semibold">{futureLabel(i, grain, true)}</th>
                          <td className="px-3 py-2 text-left">{sizeLabel}</td>
                          <td className="px-3 py-2 text-right num text-muted">{fmt(adjusted[i])}</td>
                          <td className="px-3 py-1.5 text-right">
                            <input
                              aria-label={`Override for ${futureLabel(i, grain, true)}`}
                              inputMode="numeric"
                              value={Math.round(measure === 'sales' ? v * USD_TO_INR : v)}
                              onChange={(e) => {
                                const n = parseFloat(e.target.value.replace(/[^0-9.]/g, ''))
                                setOverrides((o) => {
                                  const next = { ...o }
                                  if (Number.isFinite(n)) next[i] = measure === 'sales' ? n / USD_TO_INR : n
                                  else delete next[i]
                                  return next
                                })
                              }}
                              className={cx('w-24 rounded-lg border px-2 py-1 text-right num font-semibold focus:border-ink focus:outline-none', overrides[i] != null ? 'border-clay bg-clay-soft text-clay' : 'border-line')}
                            />
                          </td>
                          <td className={cx('px-3 py-2 text-right num font-semibold', lyV && v / lyV >= 1 ? 'text-good' : 'text-risk')}>
                            {lyV ? pct(v / lyV - 1, 0, true) : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {Object.keys(overrides).length > 0 && (
                <button onClick={() => setOverrides({})} className="flex items-center gap-1 text-[12.5px] font-semibold text-clay hover:underline"><RotateCcw size={12} /> Clear {Object.keys(overrides).length} override(s)</button>
              )}
              {published ? (
                <div className="rounded-2xl bg-good-soft p-4 text-[13px] text-good animate-rise">
                  <p className="flex items-center gap-2 font-semibold"><Check size={15} strokeWidth={3} /> Published to AW26 / SS27 plan</p>
                  <p className="mt-1 text-good/80">{published} · version 4 · just now</p>
                </div>
              ) : (
                <Button variant="clay" onClick={publish} className="w-full">
                  <CloudUpload size={15} /> Publish forecast to plan
                </Button>
              )}
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
            <Button variant="ghost" size="sm" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1}>
              <ChevronLeft size={14} /> Back
            </Button>
            {step < 4 ? (
              <Button size="sm" onClick={() => setStep((s) => Math.min(4, s + 1))}>
                Next: {STEPS[step].label} <ChevronRight size={14} />
              </Button>
            ) : (
              <span className="text-[12px] text-faint">Step 4 of 4</span>
            )}
          </div>
        </div>

        {/* Live preview */}
        <div className="flex min-w-0 flex-col gap-6">
          <section className="card p-6 animate-rise">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-1.5">Live preview</p>
                <h2 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.02em]">
                  {scopeName} <span className="font-serif font-normal italic text-muted">· {measure === 'units' ? 'units' : 'net sales'}</span>
                </h2>
                <p className="mt-1 text-[13px] text-muted">
                  {selected.name} · {horizon}-{grain === 'weekly' ? 'week' : 'month'} horizon · {futureLabel(0, grain, true)} – {futureLabel(horizon - 1, grain, true)}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white">
                <Sparkles size={13} /> {model === bestId ? 'Best-fit model' : `Best fit: ${board[0].name}`}
              </span>
            </div>
            <LineChart
              ariaLabel={`History and forecast with prediction intervals for ${scopeName}`}
              labels={labels}
              format={fmt}
              height={340}
              divider={SHOW - 1}
              bands={bands}
              series={[
                { name: 'Actual', color: '#1c1a17', values: actualLine, strokeWidth: 2 },
                { name: 'Backtest fit', color: PALETTE[1], values: fitLine, dashed: true, strokeWidth: 1.5 },
                { name: `Same period LY (${grain === 'weekly' ? '52 wk' : '12 mo'})`, color: '#cfc8bd', values: lyLine, strokeWidth: 1.5 },
                ...compareLines,
                { name: 'Forecast', color: PALETTE[0], values: fcLine, strokeWidth: 2.75 },
              ]}
            />
            <div className="mt-4">
              <Legend
                items={[
                  { label: 'Actual', color: '#1c1a17' },
                  { label: 'Forecast', color: PALETTE[0] },
                  { label: '80% / 95% interval', color: '#e9c9bb' },
                  { label: 'Backtest fit', color: PALETTE[1], dashed: true },
                  { label: `Same period last year (${grain === 'weekly' ? '52 weeks' : '12 months'})`, color: '#cfc8bd' },
                ]}
              />
            </div>
          </section>

          <section className="card p-6 animate-rise">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow mb-1.5">Cut comparison</p>
                <h3 className="font-display text-[17px] font-semibold">Forecast by {cutDimension}</h3>
                <p className="mt-1 text-[12px] text-muted">Top ten forecast cuts · {horizon} {horizonUnit} · same model and drivers</p>
              </div>
              <label className="flex items-center gap-2 text-[12px] font-semibold text-muted">
                <span>Compare by</span>
                <select
                  aria-label="Forecast cut comparison"
                  value={cutDimension}
                  onChange={(event) => setCutDimension(event.target.value as CutDimension)}
                  className="rounded-xl border border-line bg-white px-3 py-2 text-[13px] text-ink focus:border-ink focus:outline-none"
                >
                  {(['category', 'gender', 'state', 'store', 'size'] as const).map((dimension) => (
                    <option key={dimension} value={dimension}>{dimension[0].toUpperCase() + dimension.slice(1)}</option>
                  ))}
                </select>
              </label>
            </div>
            {cutForecastSeries.length ? (
              <>
                <LineChart
                  ariaLabel={`Forecast comparison by ${cutDimension}`}
                  labels={cutForecastLabels}
                  format={fmt}
                  height={300}
                  series={cutForecastSeries.map(({ name, color, values }) => ({ name, color, values }))}
                />
                <div className="mt-3">
                  <Legend items={cutForecastSeries.map(({ name, color }) => ({ label: name, color }))} />
                </div>
              </>
            ) : (
              <p className="rounded-xl bg-paper p-4 text-[12.5px] text-muted">No forecasts are available for this cut and filter combination.</p>
            )}
          </section>

          <section className="card p-6 animate-rise">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow mb-1.5">Store-SKU output</p>
                <h3 className="font-display text-[17px] font-semibold">Forecast by store, SKU, size and {grain === 'weekly' ? 'week' : 'month'}</h3>
                <p className="mt-1 text-[12px] text-muted">
                  {storeSkuForecasts.length.toLocaleString('en-IN')} store-SKU combinations · {horizon} periods each · {selected.name} with current drivers
                </p>
                <p className="mt-1 text-[11px] text-faint">Store-SKU inputs are estimated allocations from the linked base CSVs.</p>
              </div>
              <Button variant="secondary" size="sm" onClick={downloadStoreSkuForecast} disabled={!storeSkuForecastRows.length}>
                <FileDown size={14} /> Download store-SKU CSV
              </Button>
            </div>
            {storeSkuForecastRows.length ? (
              <>
                <div className="max-h-[440px] overflow-auto rounded-xl border border-line">
                  <table className="w-full min-w-[1120px] text-[12px]">
                  <thead className="sticky top-0 bg-paper text-[11.5px] text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">State</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">City</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">Store</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">SKU</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">Size</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">Forecast model</th>
                      <th scope="col" className="px-3 py-2.5 text-left font-semibold">{grain === 'weekly' ? 'Week' : 'Month'}</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">Forecast</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">80% interval</th>
                      <th scope="col" className="px-3 py-2.5 text-right font-semibold">95% interval</th>
                    </tr>
                  </thead>
                  <tbody>
                    {storeSkuForecasts.slice(0, 200).flatMap(({ store, inventory, forecastModel, points }) => points.map((point) => (
                      <tr key={`${store.id}-${inventory.sku}-${point.index}`} className="border-t border-line-2">
                        <td className="px-3 py-2">{store.state}</td>
                        <td className="px-3 py-2">{store.city}</td>
                        <td className="px-3 py-2">{store.name}</td>
                        <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-semibold">{inventory.sku}</th>
                        <td className="px-3 py-2">{inventory.size}</td>
                        <td className="px-3 py-2">{forecastModel}</td>
                        <td className="whitespace-nowrap px-3 py-2">{futureLabel(point.index, grain, true)}</td>
                        <td className="px-3 py-2 text-right num font-semibold">{fmt(point.value)}</td>
                        <td className="px-3 py-2 text-right num text-muted">{fmt(point.lower80)} – {fmt(point.upper80)}</td>
                        <td className="px-3 py-2 text-right num text-muted">{fmt(point.lower95)} – {fmt(point.upper95)}</td>
                      </tr>
                    )))}
                  </tbody>
                  </table>
                </div>
                {storeSkuForecastRows.length > 200 && (
                  <p className="mt-2 text-[11.5px] text-faint">
                    Showing the first 200 of {storeSkuForecastRows.length.toLocaleString('en-IN')} store-SKU-period rows. The CSV includes all rows.
                  </p>
                )}
              </>
            ) : (
              <p className="rounded-xl bg-paper p-4 text-[12.5px] text-muted">No store-SKU forecasts are available for the current filters.</p>
            )}
          </section>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { l: 'Forecast total', v: fmt(totalFc), s: `${horizon} ${horizonUnit}` },
              { l: 'vs same period LY', v: totalLy ? pct(totalFc / totalLy - 1, 1, true) : '—', s: fmt(totalLy) },
              { l: 'Backtest WAPE', v: pct(selected.accuracy.wape), s: `MAPE ${pct(selected.accuracy.mape)}` },
              { l: 'Forecast bias', v: pct(selected.accuracy.bias, 1, true), s: selected.accuracy.bias > 0 ? 'Over-forecasting' : 'Under-forecasting' },
            ].map((k, i) => (
              <div key={k.l} className={cx('rounded-2xl p-5 animate-rise', i === 0 ? 'bg-ink text-white' : 'bg-paper')} style={{ animationDelay: `${i * 40}ms` }}>
                <p className={cx('text-[12.5px] font-medium', i === 0 ? 'text-white/60' : 'text-muted')}>{k.l}</p>
                <p className="mt-1 font-display text-[26px] font-semibold tracking-[-0.02em] num">{k.v}</p>
                <p className={cx('text-[12px]', i === 0 ? 'text-white/50' : 'text-faint')}>{k.s}</p>
              </div>
            ))}
          </div>

          <section className="card p-6 animate-rise">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-[17px] font-semibold">Forecast by {grain === 'weekly' ? 'week' : 'month'}</h3>
              <span className="text-[12px] text-faint">Drivers ×{driverMultiplier(drivers, futureDate(0, grain).getUTCMonth(), seasonal).toFixed(3)} on {futureLabel(0, grain, true)}</span>
            </div>
            <div className="scrollbar-none flex gap-2.5 overflow-x-auto pb-1">
              {final.map((v, i) => (
                <div key={i} className={cx('min-w-[118px] flex-1 rounded-xl border p-3.5', overrides[i] != null ? 'border-clay' : 'border-line')}>
                  <p className="text-[11.5px] font-semibold text-muted">{futureLabel(i, grain, true)}</p>
                  <p className="mt-1 font-display text-[19px] font-semibold num">{fmt(v)}</p>
                  <p className="text-[11px] text-faint num">{fmt(band80[i][0])} – {fmt(band80[i][1])}</p>
                  {overrides[i] != null && <p className="mt-1 text-[10.5px] font-bold uppercase tracking-wider text-clay">Override</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
