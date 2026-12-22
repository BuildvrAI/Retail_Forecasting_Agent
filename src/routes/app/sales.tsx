import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, BarChart3, Grid3x3, Table2, MousePointerClick, FileDown } from 'lucide-react'
import { CATEGORIES, STORES } from '../../data/fixtures'
import {
  DIMENSIONS,
  PERIODS,
  breakdown,
  count,
  inrAUR,
  matrix,
  money,
  pct,
  totals,
  type BreakdownRow,
  type Dimension,
  type Filters,
} from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import { BarChart, Legend, PALETTE } from '../../components/charts'
import { Button, Card, Delta, EmptyState, PageHeader, PillTabs, Segmented, cx } from '../../components/ui'

export const Route = createFileRoute('/app/sales')({
  head: () => ({ meta: [{ title: 'Sales explorer · Threadline' }] }),
  component: Sales,
})

type MetricKey = 'sales' | 'units' | 'marginPct' | 'aur' | 'mdPct'
const METRICS: { key: MetricKey; label: string; fmt: (v: number) => string; inverse?: boolean }[] = [
  { key: 'sales', label: 'Net sales', fmt: (v) => money(v) },
  { key: 'units', label: 'Units', fmt: (v) => count(v) },
  { key: 'marginPct', label: 'GM %', fmt: (v) => pct(v) },
  { key: 'aur', label: 'AUR', fmt: inrAUR },
  { key: 'mdPct', label: 'Markdown %', fmt: (v) => pct(v), inverse: true },
]

type SortKey = 'key' | 'sales' | 'growth' | 'share' | 'units' | 'aur' | 'marginPct' | 'mdPct'

/** Apply a drill from a row label back onto the global filters. */
function drillPatch(dim: Dimension, key: string): Partial<Filters> | null {
  switch (dim) {
    case 'category': {
      const c = CATEGORIES.find((x) => x.name === key)
      return c ? { categories: [c.id] } : null
    }
    case 'store': {
      const s = STORES.find((x) => `${x.city} · ${x.name}` === key)
      return s ? { stores: [s.id] } : null
    }
    case 'gender':
      return { genders: [key] }
    case 'state':
      return { states: [key] }
    case 'city':
      return { cities: [key] }
    case 'channel':
      return { channels: [key] }
    case 'size':
      return { sizes: [key] }
    default:
      return null
  }
}

const NEXT_DIM: Partial<Record<Dimension, Dimension>> = {
  category: 'gender',
  gender: 'category',
  state: 'store',
  city: 'store',
  store: 'category',
  channel: 'category',
  size: 'category',
}

function Sales() {
  const { filters, update } = useFilters()
  const [dim, setDim] = useState<Dimension>('category')
  const [metric, setMetric] = useState<MetricKey>('sales')
  const [view, setView] = useState<'chart' | 'table' | 'matrix'>('chart')
  const [colDim, setColDim] = useState<Dimension>('gender')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'sales', dir: -1 })

  const period = PERIODS.find((p) => p.key === filters.period)!
  const rows = useMemo(() => breakdown(filters, dim), [filters, dim])
  const ty = useMemo(() => totals(filters), [filters])
  const ly = useMemo(() => totals(filters, 1), [filters])
  const m = METRICS.find((x) => x.key === metric)!

  const sorted = useMemo(() => {
    const copy = [...rows]
    copy.sort((a, b) => {
      const av = sort.key === 'key' ? a.key : a[sort.key]
      const bv = sort.key === 'key' ? b.key : b[sort.key]
      return (av > bv ? 1 : av < bv ? -1 : 0) * sort.dir
    })
    return copy
  }, [rows, sort])
  const chartRows = rows

  const best = [...rows].sort((a, b) => b.growth - a.growth)[0]
  const worst = [...rows].sort((a, b) => a.growth - b.growth)[0]
  const top3Share = [...rows].sort((a, b) => b.sales - a.sales).slice(0, 3).reduce((s, r) => s + r.share, 0)

  const onDrill = (row: BreakdownRow) => {
    const patch = drillPatch(dim, row.key)
    if (!patch) return
    update(patch)
    const next = NEXT_DIM[dim]
    if (next) setDim(next)
  }
  const canDrill = !!NEXT_DIM[dim]

  const effectiveCol: Dimension = colDim === dim ? (dim === 'gender' ? 'category' : 'gender') : colDim
  const mx = useMemo(() => (view === 'matrix' ? matrix(filters, dim, effectiveCol) : null), [filters, dim, effectiveCol, view])
  const mxMax = mx ? Math.max(...[...mx.rows.values()].flatMap((r) => [...r.values()]), 1) : 1

  const Th = ({ k, label, right = true }: { k: SortKey; label: string; right?: boolean }) => (
    <th scope="col" className={cx('whitespace-nowrap px-3 py-3 font-semibold', right && 'text-right')}>
      <button
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}
        className={cx('inline-flex items-center gap-1 hover:text-ink', sort.key === k ? 'text-ink' : 'text-muted')}
      >
        {label}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  )

  return (
    <div>
      <PageHeader
        eyebrow={`Sales explorer · ${period.label} vs last year`}
        title="Slice sales"
        accent="down to size."
        description="Pick a cut, including individual sizes, choose a metric, then click any row to drill in. Each drill becomes a filter, so you can move from category to size to store without losing your place."
        actions={
          <Button variant="secondary">
            <FileDown size={15} /> Export CSV
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { l: 'Net sales', v: money(ty.sales), d: ty.sales / ly.sales - 1 },
          { l: 'Units', v: count(ty.units), d: ty.units / ly.units - 1 },
          { l: 'Gross margin', v: money(ty.margin), d: ty.margin / ly.margin - 1 },
          { l: 'Markdown $', v: money(ty.markdown), d: ty.markdown / ly.markdown - 1, inv: true },
        ].map((k, i) => (
          <div key={k.l} className="rounded-2xl bg-paper px-5 py-4 animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
            <p className="text-[12.5px] font-medium text-muted">{k.l}</p>
            <p className="mt-1 font-display text-[26px] font-semibold tracking-[-0.02em] num">{k.v}</p>
            <Delta value={k.d} inverse={k.inv} />
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PillTabs tabs={DIMENSIONS.map((d) => ({ key: d.key, label: d.label }))} value={dim} onChange={setDim} />
          <div className="flex items-center gap-1 rounded-full border border-line p-0.5">
            {(
              [
                ['chart', BarChart3, 'Chart'],
                ['table', Table2, 'Table'],
                ['matrix', Grid3x3, 'Matrix'],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                key={k}
                onClick={() => setView(k)}
                aria-pressed={view === k}
                className={cx('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-semibold', view === k ? 'bg-ink text-white' : 'text-muted hover:text-ink')}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>
        {view !== 'matrix' && <Segmented options={METRICS.map((x) => ({ key: x.key, label: x.label }))} value={metric} onChange={setMetric} />}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {!rows.length ? (
            <EmptyState title="No sales in this slice" body="The current filter combination has no transactions. Remove a filter or widen the period." />
          ) : view === 'chart' ? (
            <Card title={`${m.label} by ${DIMENSIONS.find((d) => d.key === dim)!.label.toLowerCase()}`} subtitle="This year against the same period last year" action={<Legend items={[{ label: 'This year', color: PALETTE[0] }, { label: 'Last year', color: '#d8d2c8' }]} />}>
              <BarChart
                ariaLabel={`${m.label} by ${dim}`}
                height={340}
                labels={chartRows.map((r) => (r.key.length > 14 ? r.key.split(' · ')[0] : r.key))}
                format={m.fmt}
                series={[
                  { name: 'This year', color: PALETTE[0], values: chartRows.map((r) => r[metric]) },
                  { name: 'Last year', color: '#d8d2c8', values: chartRows.map((r) => r.ly[metric]) },
                ]}
              />
              {canDrill && (
                <p className="mt-4 flex items-center gap-1.5 text-[12px] text-faint">
                  <MousePointerClick size={13} /> Switch to Table to click a row and drill down
                </p>
              )}
            </Card>
          ) : view === 'table' ? (
            <div className="card overflow-hidden animate-rise">
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="border-b border-line bg-paper text-left text-[12px]">
                    <tr>
                      <Th k="key" label={DIMENSIONS.find((d) => d.key === dim)!.label} right={false} />
                      <Th k="sales" label="Net sales" />
                      <Th k="growth" label="vs LY" />
                      <Th k="share" label="Mix" />
                      <Th k="units" label="Units" />
                      <Th k="aur" label="AUR" />
                      <Th k="marginPct" label="GM %" />
                      <Th k="mdPct" label="MD %" />
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((r) => (
                      <tr
                        key={r.key}
                        onClick={() => onDrill(r)}
                        className={cx('border-b border-line-2 transition last:border-0', canDrill && 'cursor-pointer hover:bg-paper')}
                      >
                        <th scope="row" className="px-3 py-3.5 text-left font-semibold">
                          {r.key}
                        </th>
                        <td className="px-3 py-3.5 text-right num font-semibold">{money(r.sales)}</td>
                        <td className="px-3 py-3.5 text-right">
                          <Delta value={r.growth} suffix="" />
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="ml-auto flex w-28 items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-2">
                              <div className="h-full rounded-full bg-clay" style={{ width: `${r.share * 100 * 2.2}%` }} />
                            </div>
                            <span className="w-10 text-right num text-muted">{pct(r.share, 1)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right num">{count(r.units, false)}</td>
                        <td className="px-3 py-3.5 text-right num">{inrAUR(r.aur)}</td>
                        <td className="px-3 py-3.5 text-right num">{pct(r.marginPct)}</td>
                        <td className={cx('px-3 py-3.5 text-right num', r.mdPct > 0.12 && 'font-semibold text-risk')}>{pct(r.mdPct)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-line bg-paper text-[13px] font-semibold">
                    <tr>
                      <th scope="row" className="px-3 py-3 text-left">Total</th>
                      <td className="px-3 py-3 text-right num">{money(ty.sales)}</td>
                      <td className="px-3 py-3 text-right"><Delta value={ty.sales / ly.sales - 1} suffix="" /></td>
                      <td className="px-3 py-3 text-right num text-muted">100%</td>
                      <td className="px-3 py-3 text-right num">{count(ty.units, false)}</td>
                      <td className="px-3 py-3 text-right num">{inrAUR(ty.aur)}</td>
                      <td className="px-3 py-3 text-right num">{pct(ty.marginPct)}</td>
                      <td className="px-3 py-3 text-right num">{pct(ty.mdPct)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <Card
              title="Sales matrix"
              subtitle="Net sales, shaded by value. Choose a row and column cut."
              action={
                <PillTabs
                  size="sm"
                  tabs={DIMENSIONS.filter((d) => d.key !== dim).map((d) => ({ key: d.key, label: d.label }))}
                  value={effectiveCol}
                  onChange={setColDim}
                />
              }
            >
              {mx && (
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-1 text-[12px]">
                    <thead>
                      <tr>
                        <th />
                        {mx.cols.map((c) => (
                          <th key={c} scope="col" className="whitespace-nowrap px-2 pb-1 text-left font-semibold text-muted">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[...mx.rows.entries()].map(([r, cols]) => (
                        <tr key={r}>
                          <th scope="row" className="whitespace-nowrap pr-3 text-left font-semibold">
                            {r}
                          </th>
                          {mx.cols.map((c) => {
                            const v = cols.get(c) ?? 0
                            const t = v / mxMax
                            return (
                              <td
                                key={c}
                                title={`${r} × ${c}: ${money(v)}`}
                                className="h-11 min-w-[78px] rounded-lg px-2 text-right num font-semibold transition hover:ring-2 hover:ring-ink"
                                style={{
                                  background: v ? `rgba(185, 83, 47, ${0.06 + t * 0.85})` : '#faf8f5',
                                  color: t > 0.5 ? '#fff' : '#1c1a17',
                                }}
                              >
                                {v ? money(v) : '—'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <div className="rounded-2xl bg-ink p-6 text-white animate-rise">
            <p className="eyebrow !text-white/50">Fastest growing</p>
            <p className="mt-2 font-display text-[22px] font-semibold leading-tight">{best?.key ?? '—'}</p>
            {best && <p className="mt-1 text-[13px] text-white/70 num">+{(best.growth * 100).toFixed(1)}% vs LY · {money(best.sales)}</p>}
          </div>
          <div className="card p-6 animate-rise">
            <p className="eyebrow">Needs attention</p>
            <p className="mt-2 font-display text-[20px] font-semibold leading-tight">{worst?.key ?? '—'}</p>
            {worst && (
              <p className="mt-1 text-[13px] text-muted num">
                {(worst.growth * 100).toFixed(1)}% vs LY · MD {pct(worst.mdPct)}
              </p>
            )}
          </div>
          <div className="card p-6 animate-rise">
            <p className="eyebrow">Concentration</p>
            <p className="mt-2 font-display text-[28px] font-semibold num">{pct(top3Share, 0)}</p>
            <p className="mt-1 text-[13px] text-muted">of sales come from the top three {DIMENSIONS.find((d) => d.key === dim)!.label.toLowerCase()} values.</p>
          </div>
          <div className="rounded-2xl border border-dashed border-line p-5 text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">Tip.</span> Combine the Gender tab with a Store filter to compare how Women’s and Men’s sell at a flagship versus a core door.
          </div>
        </aside>
      </div>
    </div>
  )
}
