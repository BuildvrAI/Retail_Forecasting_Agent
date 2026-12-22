import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { ArrowRight, ArrowUpRight, Sparkles, TriangleAlert, TrendingDown, TrendingUp, Lightbulb } from 'lucide-react'
import { CATEGORIES, INSIGHTS, LAST_ACTUAL, MONTH_ABBR, STYLES, WEEKS, type InventoryStatus } from '../../data/fixtures'
import { PERIODS, breakdown, count, inrAUR, money, monthlySeries, pct, totals, weeklySeries } from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import { Donut, LineChart, Legend, PALETTE, Sparkline } from '../../components/charts'
import { Card, Delta, KpiCard, Meter, PageHeader, STATUS_META, Segmented, cdn, cx } from '../../components/ui'

export const Route = createFileRoute('/app/')({
  head: () => ({ meta: [{ title: 'Overview · Threadline' }] }),
  component: Overview,
})

type Metric = 'sales' | 'units' | 'margin'

const TONE = {
  risk: { icon: TriangleAlert, cls: 'bg-risk-soft text-risk' },
  warn: { icon: TrendingDown, cls: 'bg-warn-soft text-warn' },
  good: { icon: TrendingUp, cls: 'bg-good-soft text-good' },
  info: { icon: Lightbulb, cls: 'bg-excess-soft text-excess' },
}

const CYCLE = [
  { n: '01', label: 'Review actuals', to: '/app/sales', done: true },
  { n: '02', label: 'Diagnose inventory', to: '/app/inventory', done: true },
  { n: '03', label: 'Generate forecast', to: '/app/forecast', done: false },
  { n: '04', label: 'Plan open-to-buy', to: '/app/otb', done: false },
  { n: '05', label: 'Share report', to: '/app/reports', done: false },
] as const

function Overview() {
  const { filters, update } = useFilters()
  const navigate = useNavigate()
  const [metric, setMetric] = useState<Metric>('sales')
  const [grain, setGrain] = useState<'monthly' | 'weekly'>('monthly')
  const period = PERIODS.find((p) => p.key === filters.period)!

  const ty = useMemo(() => totals(filters), [filters])
  const ly = useMemo(() => totals(filters, 1), [filters])
  const salesSeries = useMemo(() => monthlySeries(filters, 'sales'), [filters])
  const unitSeries = useMemo(() => monthlySeries(filters, 'units'), [filters])
  const costSeries = useMemo(() => monthlySeries(filters, 'cost'), [filters])
  const mdSeries = useMemo(() => monthlySeries(filters, 'markdown'), [filters])
  const weeklySales = useMemo(() => weeklySeries(filters, 'sales'), [filters])
  const weeklyUnits = useMemo(() => weeklySeries(filters, 'units'), [filters])
  const weeklyCost = useMemo(() => weeklySeries(filters, 'cost'), [filters])
  const byCat = useMemo(() => breakdown(filters, 'category'), [filters])
  const byGender = useMemo(() => breakdown(filters, 'gender'), [filters])
  const bySize = useMemo(() => breakdown(filters, 'size'), [filters])
  const byChannel = useMemo(() => breakdown(filters, 'channel'), [filters])
  const byStore = useMemo(() => breakdown(filters, 'store'), [filters])

  const pick = (m: Metric) =>
    m === 'sales' ? salesSeries : m === 'units' ? unitSeries : salesSeries.map((s, i) => s - costSeries[i])
  const pickWeekly = (m: Metric) =>
    m === 'sales' ? weeklySales : m === 'units' ? weeklyUnits : weeklySales.map((s, i) => s - weeklyCost[i])
  const series = grain === 'monthly' ? pick(metric) : pickWeekly(metric)
  const fmt = metric === 'units' ? (v: number) => count(v) : (v: number) => money(v)
  const pointCount = grain === 'monthly' ? 12 : 52
  const currentStart = grain === 'monthly' ? 24 : series.length - pointCount
  const periodOffset = pointCount
  const labels = grain === 'monthly' ? MONTH_ABBR : WEEKS.slice(-pointCount).map((week) => week.label)
  const thisYear = labels.map((_, i) => series[currentStart + i] ?? null)
  const lastYear = labels.map((_, i) => series[currentStart + i - periodOffset] ?? null)
  const twoYears = labels.map((_, i) => series[currentStart + i - 2 * periodOffset] ?? null)

  const last12 = (xs: number[]) => xs.slice(LAST_ACTUAL - 11, LAST_ACTUAL + 1)
  const marginSpark = last12(salesSeries).map((s, i) => (s - last12(costSeries)[i]) / s)
  const mdSpark = last12(mdSeries).map((m, i) => m / (m + last12(salesSeries)[i]))
  const scopedStyles = STYLES.filter(
    (s) =>
      (!filters.categories.length || filters.categories.includes(s.categoryId)) &&
      (!filters.genders.length || filters.genders.includes(s.gender)) &&
      (!filters.sizes.length || filters.sizes.includes(s.size)),
  )
  const statusCounts = scopedStyles.reduce<Record<InventoryStatus, number>>(
    (acc, s) => ({ ...acc, [s.status]: acc[s.status] + 1 }),
    { stockout: 0, depleting: 0, healthy: 0, excess: 0, aged: 0 },
  )
  const sellThrough = scopedStyles.reduce((a, s) => a + s.soldToDate, 0) / Math.max(1, scopedStyles.reduce((a, s) => a + s.soldToDate + s.onHand, 0))
  const maxStore = Math.max(...byStore.map((s) => s.sales), 1)
  const topSizes = bySize.slice(0, 5)
  const otherSizeSales = Math.max(0, ty.sales - topSizes.reduce((total, size) => total + size.sales, 0))

  return (
    <div>
      <PageHeader
        eyebrow={`Overview · ${period.label} · ${period.hint}`}
        title="Good morning, Amara."
        accent="Here’s how the floor is selling."
        description="Actuals across every door and the online flagship, compared with the same period last year. Filters above apply to every screen."
        actions={
          <>
            <Link to="/app/sales" className="focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-line px-5 text-[13.5px] font-semibold hover:border-ink/30">
              Explore sales
            </Link>
            <Link to="/app/forecast" className="focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[13.5px] font-semibold text-white hover:bg-ink-2">
              <Sparkles size={15} /> Generate forecast
            </Link>
          </>
        }
      />

      {/* Planning cycle */}
      <ol className="scrollbar-none mb-8 flex gap-2 overflow-x-auto animate-rise">
        {CYCLE.map((c, i) => (
          <li key={c.n} className="shrink-0">
            <Link
              to={c.to}
              className={cx(
                'group flex items-center gap-3 rounded-full border py-1.5 pl-1.5 pr-4 text-[13px] font-semibold transition',
                i === 2 ? 'border-clay bg-clay-soft text-clay' : c.done ? 'border-line text-muted' : 'border-line text-ink hover:border-ink/30',
              )}
            >
              <span className={cx('flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px]', i === 2 ? 'bg-clay text-white' : c.done ? 'bg-line-2 line-through' : 'bg-line-2')}>
                {c.n}
              </span>
              {c.label}
              {i === 2 && <span className="text-[11px] font-medium opacity-80">Up next</span>}
            </Link>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="Net sales" value={money(ty.sales)} delta={ty.sales / ly.sales - 1} spark={last12(salesSeries)} delay={0} />
        <KpiCard label="Units sold" value={count(ty.units)} delta={ty.units / ly.units - 1} spark={last12(unitSeries)} sparkColor={PALETTE[1]} delay={40} />
        <KpiCard label="Gross margin" value={pct(ty.marginPct)} delta={ty.marginPct - ly.marginPct} deltaSuffix="pts" spark={marginSpark} sparkColor={PALETTE[2]} delay={80} />
        <KpiCard label="Avg. unit retail" value={inrAUR(ty.aur)} delta={ty.aur / ly.aur - 1} delay={120} foot="AUR" />
        <KpiCard label="Markdown rate" value={pct(ty.mdPct)} delta={ty.mdPct - ly.mdPct} deltaSuffix="pts" inverse spark={mdSpark} sparkColor={PALETTE[3]} delay={160} />
        <KpiCard label="Season sell-through" value={pct(sellThrough)} foot={`${scopedStyles.length} live style sizes`} delay={200} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
        <Card
          title="Sales trend"
          subtitle={grain === 'monthly' ? 'Calendar months, this year against the two prior years' : 'Latest 52 weeks against the previous two years'}
          action={
            <div className="flex flex-wrap gap-2">
              <Segmented
                options={[
                  { key: 'sales', label: 'Net sales' },
                  { key: 'units', label: 'Units' },
                  { key: 'margin', label: 'Gross margin' },
                ]}
                value={metric}
                onChange={setMetric}
              />
              <Segmented
                options={[{ key: 'monthly', label: 'Month' }, { key: 'weekly', label: 'Week' }]}
                value={grain}
                onChange={setGrain}
              />
            </div>
          }
        >
          <LineChart
          ariaLabel={`${grain === 'monthly' ? 'Monthly' : 'Weekly'} trend versus prior periods`}
          labels={labels}
            format={fmt}
            height={310}
            series={[
              { name: '2024', color: '#d8d2c8', values: twoYears, strokeWidth: 1.5 },
              { name: '2025', color: PALETTE[1], values: lastYear, dashed: true },
              { name: '2026', color: PALETTE[0], values: thisYear, area: true, strokeWidth: 2.75 },
            ]}
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Legend items={[{ label: '2026 actual', color: PALETTE[0] }, { label: '2025', color: PALETTE[1], dashed: true }, { label: '2024', color: '#d8d2c8' }]} />
            <span className="text-[12px] text-faint">December 2026 opens after month-end close</span>
          </div>
        </Card>

        <Card title="Signals" subtitle="What changed since your last visit" className="!p-0 [&>div:first-child]:px-6 [&>div:first-child]:pt-6">
          <ul className="divide-y divide-line">
            {INSIGHTS.map((ins) => {
              const T = TONE[ins.tone]
              return (
                <li key={ins.id} className="group px-6 py-4">
                  <div className="flex gap-3">
                    <span className={cx('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', T.cls)}>
                      <T.icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold leading-snug">{ins.title}</p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{ins.body}</p>
                      <Link to={ins.to} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-clay hover:underline">
                        {ins.action} <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      {/* Category gallery */}
      <section className="mt-12">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Categories</p>
            <h2 className="font-display text-[28px] font-semibold tracking-[-0.02em]">
              Performance by <span className="font-serif font-normal italic">category</span>
            </h2>
          </div>
          <Link to="/app/sales" className="hidden items-center gap-1 text-[13px] font-semibold text-ink hover:text-clay sm:flex">
            Full breakdown <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {byCat.map((row, i) => {
            const cat = CATEGORIES.find((c) => c.name === row.key)!
            const spark = last12(monthlySeries({ ...filters, categories: [cat.id] }))
            return (
              <button
                key={row.key}
                onClick={() => {
                  update({ categories: [cat.id] })
                  navigate({ to: '/app/sales' })
                }}
                className="group text-left animate-rise"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-sand">
                  <img
                    src={cdn(cat.image, 640, 480)}
                    alt={`${cat.name} merchandising still life`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/0 to-transparent opacity-0 transition group-hover:opacity-100" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between opacity-0 transition group-hover:opacity-100">
                    <span className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold">Drill into {cat.name}</span>
                  </div>
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold backdrop-blur num">{pct(row.share)} of sales</span>
                </div>
                <div className="mt-3 flex items-start justify-between gap-3 px-0.5">
                  <div>
                    <p className="font-display text-[17px] font-semibold">{cat.name}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
                      <span className="num font-semibold text-ink">{money(row.sales)}</span>
                      <Delta value={row.growth} suffix="" />
                      <span className="text-faint">·</span>
                      <span className="num">{pct(row.marginPct, 0)} GM</span>
                    </p>
                  </div>
                  <Sparkline values={spark} color={row.growth >= 0 ? PALETTE[2] : PALETTE[0]} width={72} height={30} />
                </div>
              </button>
            )
          })}
        </div>
      </section>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-4">
        <Card title="Gender mix" subtitle="Share of net sales">
          <div className="flex flex-col items-center gap-6 sm:flex-row lg:flex-col 2xl:flex-row">
            <Donut
              ariaLabel="Sales by gender"
              segments={byGender.map((g, i) => ({ label: g.key, value: g.sales, color: PALETTE[i] }))}
              center={
                <>
                  <span className="text-[11px] text-muted">Net sales</span>
                  <span className="font-display text-2xl font-semibold num">{money(ty.sales)}</span>
                </>
              }
            />
            <ul className="w-full space-y-3">
              {byGender.map((g, i) => (
                <li key={g.key} className="flex items-center gap-3 text-[13px]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: PALETTE[i] }} />
                  <span className="flex-1 font-medium">{g.key}</span>
                  <span className="num text-muted">{pct(g.share)}</span>
                  <Delta value={g.growth} suffix="" />
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Size mix" subtitle="Net sales by size">
          {bySize.length ? (
            <div className="flex flex-col items-center gap-5">
              <Donut
                ariaLabel="Sales by size"
                segments={[
                  ...topSizes.map((size, i) => ({ label: size.key, value: size.sales, color: PALETTE[i % PALETTE.length] })),
                  ...(otherSizeSales ? [{ label: 'Other sizes', value: otherSizeSales, color: '#cfc8bd' }] : []),
                ]}
                center={
                  <>
                    <span className="text-[11px] text-muted">Net sales</span>
                    <span className="font-display text-xl font-semibold num">{money(ty.sales)}</span>
                  </>
                }
              />
              <ul className="w-full space-y-2">
                {topSizes.map((size, i) => (
                  <li key={size.key} className="flex items-center gap-2 text-[12px]">
                    <span className="h-2 w-2 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span className="flex-1 font-medium">{size.key}</span>
                    <span className="num text-muted">{pct(size.share)}</span>
                  </li>
                ))}
                {otherSizeSales > 0 && (
                  <li className="flex items-center gap-2 text-[12px]">
                    <span className="h-2 w-2 rounded-full" style={{ background: '#cfc8bd' }} />
                    <span className="flex-1 font-medium">Other sizes</span>
                    <span className="num text-muted">{pct(otherSizeSales / Math.max(1, ty.sales))}</span>
                  </li>
                )}
              </ul>
            </div>
          ) : (
            <p className="text-[13px] text-muted">No size sales in this scope.</p>
          )}
        </Card>

        <Card title="Top doors" subtitle="Ranked by net sales" action={<Link to="/app/sales" className="text-[12.5px] font-semibold text-clay hover:underline">All stores</Link>}>
          <ul className="space-y-3.5">
            {byStore.slice(0, 7).map((s, i) => (
              <li key={s.key}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium">
                    <span className="mr-2 font-mono text-[11px] text-faint">{String(i + 1).padStart(2, '0')}</span>
                    {s.key}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="num font-semibold">{money(s.sales)}</span>
                    <Delta value={s.growth} suffix="" />
                  </span>
                </div>
                <Meter value={s.sales / maxStore} color={i === 0 ? PALETTE[0] : '#1c1a17'} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Inventory health" subtitle="Live styles by risk status" action={<Link to="/app/inventory" className="text-[12.5px] font-semibold text-clay hover:underline">Open</Link>}>
          <div className="mb-5 flex h-3 overflow-hidden rounded-full">
            {(Object.keys(statusCounts) as InventoryStatus[]).map((k) =>
              statusCounts[k] ? <div key={k} style={{ flex: statusCounts[k], background: STATUS_META[k].dot }} title={STATUS_META[k].label} /> : null,
            )}
          </div>
          <ul className="space-y-3">
            {(Object.keys(statusCounts) as InventoryStatus[]).map((k) => (
              <li key={k} className="flex items-center gap-3 text-[13px]">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_META[k].dot }} />
                <span className="flex-1">
                  <span className="font-medium">{STATUS_META[k].label}</span>
                  <span className="block text-[11.5px] text-faint">{STATUS_META[k].desc}</span>
                </span>
                <span className="font-display text-lg font-semibold num">{statusCounts[k]}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-xl bg-paper p-3.5 text-[12.5px] text-muted">
            Channel split: {byChannel.map((c) => `${c.key} ${pct(c.share, 0)}`).join(' · ')}
          </div>
        </Card>
      </div>
    </div>
  )
}
