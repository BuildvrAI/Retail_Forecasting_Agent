import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { X, Truck, Tag, ArrowLeftRight, PackageCheck, Pause } from 'lucide-react'
import { CATEGORIES, COVERAGE_BY_SIZE, SIZE_OPTIONS, STORES, STYLES, type InventoryStatus, type Style } from '../../data/fixtures'
import { count, money, pct } from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import { LineChart, Legend, PALETTE } from '../../components/charts'
import { Button, Card, EmptyState, KpiCard, PageHeader, PillTabs, STATUS_META, StatusBadge, cdn, cx } from '../../components/ui'

export const Route = createFileRoute('/app/inventory')({
  head: () => ({ meta: [{ title: 'Inventory health · Threadline' }] }),
  component: Inventory,
})

type Tab = 'all' | InventoryStatus

function recommendation(s: Style) {
  const weekly = s.sold4w / 4
  switch (s.status) {
    case 'stockout':
      return { icon: Truck, label: `Expedite PO · +${count(Math.max(0, weekly * 6 - s.onOrder))} u`, tone: 'text-risk' }
    case 'depleting':
      return { icon: PackageCheck, label: `Replenish ${count(weekly * 4)} u`, tone: 'text-warn' }
    case 'excess':
      return { icon: ArrowLeftRight, label: 'Transfer to high-velocity doors', tone: 'text-excess' }
    case 'aged':
      return { icon: Tag, label: 'Markdown 30% · move to outlet', tone: 'text-plum' }
    default:
      return { icon: Pause, label: 'Hold · on plan', tone: 'text-good' }
  }
}

function catOf(id: string) {
  return CATEGORIES.find((c) => c.id === id)!
}

function coverColor(w: number) {
  if (w < 3) return { bg: '#f8e4e1', fg: '#b83a2e' }
  if (w < 5) return { bg: '#faefd9', fg: '#9a6a12' }
  if (w <= 12) return { bg: '#e5efe3', fg: '#3f6a41' }
  return { bg: '#e6e8f0', fg: '#454e6b' }
}

function RiskMap({ styles, onPick }: { styles: Style[]; onPick: (s: Style) => void }) {
  const [hover, setHover] = useState<Style | null>(null)
  const W = 640
  const H = 320
  const pad = { l: 44, r: 16, t: 16, b: 36 }
  const maxX = 30
  const x = (v: number) => pad.l + (Math.min(v, maxX) / maxX) * (W - pad.l - pad.r)
  const y = (v: number) => pad.t + (1 - v) * (H - pad.t - pad.b)
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Weeks of cover versus sell-through for each style size">
        <rect x={x(0)} y={pad.t} width={x(2.2) - x(0)} height={H - pad.t - pad.b} fill="#f8e4e1" opacity={0.6} />
        <rect x={x(15)} y={pad.t} width={x(maxX) - x(15)} height={H - pad.t - pad.b} fill="#e6e8f0" opacity={0.6} />
        <text x={x(0.4)} y={pad.t + 14} fontSize={10} fontWeight={700} fill="#b83a2e" letterSpacing="0.1em">STOCKOUT</text>
        <text x={x(15.6)} y={pad.t + 14} fontSize={10} fontWeight={700} fill="#56607f" letterSpacing="0.1em">EXCESS</text>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#efebe5" />
            <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10.5} fill="#a9a39a">{t * 100}%</text>
          </g>
        ))}
        {[0, 5, 10, 15, 20, 25, 30].map((t) => (
          <text key={t} x={x(t)} y={H - 14} textAnchor="middle" fontSize={10.5} fill="#a9a39a">{t}{t === 30 ? '+' : ''}</text>
        ))}
        <text x={W - pad.r} y={H - 1} textAnchor="end" fontSize={10.5} fill="#7a756d">Weeks of cover →</text>
        {styles.map((s) => {
          const r = 4 + Math.sqrt(s.onHand * s.price) / 22
          return (
            <circle
              key={s.id}
              cx={x(s.weeksOfCover)}
              cy={y(s.sellThrough)}
              r={Math.min(r, 16)}
              fill={STATUS_META[s.status].dot}
              fillOpacity={hover && hover.id !== s.id ? 0.25 : 0.75}
              stroke="#fff"
              strokeWidth={1.5}
              className="cursor-pointer"
              onMouseEnter={() => setHover(s)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onPick(s)}
            />
          )
        })}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute right-2 top-2 w-56 rounded-xl border border-line bg-white/95 p-3 text-xs shadow-lg backdrop-blur animate-fade">
          <p className="font-semibold text-ink">{hover.name}</p>
          <p className="text-muted">{hover.colorway} · {catOf(hover.categoryId).name} · Size {hover.size}</p>
          <div className="mt-2 grid grid-cols-2 gap-1 num">
            <span className="text-muted">Cover</span><span className="text-right font-semibold">{hover.weeksOfCover} wks</span>
            <span className="text-muted">Sell-through</span><span className="text-right font-semibold">{pct(hover.sellThrough, 0)}</span>
            <span className="text-muted">On hand</span><span className="text-right font-semibold">{count(hover.onHand)}</span>
          </div>
        </div>
      )}
    </div>
  )
}

function StyleDrawer({ style, onClose }: { style: Style; onClose: () => void }) {
  const weekly = style.sold4w / 4
  const trend = style.sold4w / Math.max(1, style.soldPrev4w)
  const receiptWeek = style.nextReceipt ? Math.max(1, Math.round(parseInt(style.nextReceipt) / 7)) : null
  const weeks = Array.from({ length: 13 }, (_, i) => i)
  const projected: number[] = []
  let oh = style.onHand
  weeks.forEach((w) => {
    if (w > 0) {
      oh = Math.max(0, oh - weekly * Math.pow(trend, w / 8))
      if (receiptWeek === w) oh += style.onOrder
    }
    projected.push(Math.round(oh))
  })
  const safety = weeks.map(() => Math.round(weekly * 2))
  const rec = recommendation(style)
  const cat = catOf(style.categoryId)
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={style.name}>
      <button className="absolute inset-0 bg-ink/25 backdrop-blur-[2px] animate-fade" aria-label="Close" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-[560px] flex-col overflow-y-auto bg-white shadow-2xl animate-rise">
        <div className="relative aspect-[16/9] w-full shrink-0 bg-sand">
          <img src={cdn(cat.image, 1120, 630)} alt={`${cat.name} still life`} className="h-full w-full object-cover" />
          <button onClick={onClose} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow" aria-label="Close panel">
            <X size={16} />
          </button>
        </div>
        <div className="p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] text-faint">{style.id}</p>
              <h2 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-[-0.02em]">{style.name}</h2>
              <p className="mt-1 text-[13px] text-muted">{style.colorway} · {cat.name} · {style.gender} · Size {style.size} · {style.season}</p>
            </div>
            <StatusBadge status={style.status} />
          </div>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              ['On hand', count(style.onHand, false)],
              ['On order', count(style.onOrder, false)],
              ['In transit', count(style.inTransit, false)],
              ['4-wk sales', count(style.sold4w, false)],
              ['Cover', `${style.weeksOfCover} wks`],
              ['Sell-through', pct(style.sellThrough, 0)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-paper p-3">
                <p className="text-[11.5px] text-muted">{l}</p>
                <p className="mt-0.5 font-display text-[18px] font-semibold num">{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-7">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-[16px] font-semibold">Projected stock, next 12 weeks</h3>
              <Legend items={[{ label: 'Projected', color: PALETTE[0] }, { label: 'Safety stock', color: '#a9a39a', dashed: true }]} />
            </div>
            <LineChart
              ariaLabel="Projected on-hand units by week"
              labels={weeks.map((w) => (w === 0 ? 'Now' : `W${w}`))}
              height={210}
              format={(v) => count(v)}
              series={[
                { name: 'Projected on hand', color: PALETTE[0], values: projected, area: true },
                { name: 'Safety stock', color: '#a9a39a', values: safety, dashed: true, strokeWidth: 1.5 },
              ]}
            />
            <p className="mt-2 text-[12px] text-faint">
              Run-rate {count(weekly)} u/week, trending {trend >= 1 ? '+' : ''}{((trend - 1) * 100).toFixed(0)}% vs prior 4 weeks.
              {style.nextReceipt ? ` Next receipt ${style.nextReceipt}.` : ' No open purchase orders.'}
            </p>
          </div>
          <div className="mt-7 rounded-2xl border border-line p-5">
            <p className="eyebrow">Recommended action</p>
            <p className={cx('mt-2 flex items-center gap-2 font-display text-[18px] font-semibold', rec.tone)}>
              <rec.icon size={18} /> {rec.label}
            </p>
            <p className="mt-1.5 text-[13px] text-muted">{STATUS_META[style.status].desc}. Retail value on hand {money(style.onHand * style.price)}.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="clay" size="sm">Create action</Button>
              <Button variant="secondary" size="sm">Assign to buyer</Button>
              <Button variant="ghost" size="sm">Snooze 7 days</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Inventory() {
  const { filters } = useFilters()
  const [tab, setTab] = useState<Tab>('all')
  const [picked, setPicked] = useState<Style | null>(null)
  const [heatMode, setHeatMode] = useState<'cover' | 'status'>('cover')
  const [coverageSize, setCoverageSize] = useState('M')

  const scoped = useMemo(
    () =>
      STYLES.filter(
        (s) =>
          (!filters.categories.length || filters.categories.includes(s.categoryId)) &&
          (!filters.genders.length || filters.genders.includes(s.gender)) &&
          (!filters.sizes.length || filters.sizes.includes(s.size)),
      ),
    [filters],
  )
  const counts = scoped.reduce<Record<InventoryStatus, number>>((a, s) => ({ ...a, [s.status]: a[s.status] + 1 }), {
    stockout: 0,
    depleting: 0,
    healthy: 0,
    excess: 0,
    aged: 0,
  })
  const list = (tab === 'all' ? scoped : scoped.filter((s) => s.status === tab)).slice().sort((a, b) => {
    const order: InventoryStatus[] = ['stockout', 'depleting', 'aged', 'excess', 'healthy']
    return order.indexOf(a.status) - order.indexOf(b.status) || a.weeksOfCover - b.weeksOfCover
  })

  const onHand = scoped.reduce((a, s) => a + s.onHand, 0)
  const costValue = scoped.reduce((a, s) => a + s.onHand * s.cost, 0)
  const weekly = scoped.reduce((a, s) => a + s.sold4w / 4, 0)
  const atRisk = scoped.filter((s) => s.status === 'stockout' || s.status === 'depleting').reduce((a, s) => a + (s.sold4w / 4) * 3 * s.price, 0)
  const excessValue = scoped.filter((s) => s.status === 'excess' || s.status === 'aged').reduce((a, s) => a + Math.max(0, s.onHand - (s.sold4w / 4) * 10) * s.cost, 0)

  const storeRows = filters.stores.length ? STORES.filter((s) => filters.stores.includes(s.id)) : STORES
  const catCols = filters.categories.length ? CATEGORIES.filter((c) => filters.categories.includes(c.id)) : CATEGORIES
  const coverageSizes = filters.sizes.length ? filters.sizes : [coverageSize]

  return (
    <div>
      <PageHeader
        eyebrow="Inventory health · Snapshot 30 Nov 2026"
        title="Catch the gaps"
        accent="before the customer does."
        description="Every live style scored by weeks of cover, sell-through, age and momentum. Click a dot or a row to see the projected stock curve and the recommended next move."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <KpiCard label="Units on hand" value={count(onHand)} foot={`${scoped.length} style sizes`} />
        <KpiCard label="Inventory at cost" value={money(costValue)} foot="Owned stock" delay={40} />
        <KpiCard label="Weeks of cover" value={(onHand / Math.max(1, weekly)).toFixed(1)} foot="Weighted, all styles" delay={80} />
        <KpiCard label="Revenue at risk" value={money(atRisk)} foot="Next 3 weeks, low-cover styles" delay={120} />
        <KpiCard label="Excess at cost" value={money(excessValue)} foot="Above 10 weeks of cover" delay={160} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[1.1fr_1fr]">
        <Card title="Risk map" subtitle="Each dot is a style-size variant. Dot size shows retail value on hand." action={<Legend items={(['stockout', 'depleting', 'healthy', 'excess', 'aged'] as InventoryStatus[]).map((k) => ({ label: STATUS_META[k].label, color: STATUS_META[k].dot }))} />}>
          {scoped.length ? <RiskMap styles={scoped} onPick={setPicked} /> : <EmptyState title="No sizes in scope" body="Clear the category, gender, or size filter to see variants." />}
        </Card>

        <Card
          title="Coverage by door"
          subtitle="Weeks of cover, store × category at size level"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                Size
                {filters.sizes.length ? (
                  <span className="rounded-full border border-line px-2.5 py-1 text-ink">{filters.sizes.join(', ')}</span>
                ) : (
                  <select
                    aria-label="Coverage size"
                    value={coverageSize}
                    onChange={(e) => setCoverageSize(e.target.value)}
                    className="rounded-full border border-line bg-white px-2.5 py-1 text-ink"
                  >
                    {SIZE_OPTIONS.map((size) => <option key={size}>{size}</option>)}
                  </select>
                )}
              </label>
              <div className="flex items-center gap-1 rounded-full border border-line p-0.5 text-[12px] font-semibold">
                {(['cover', 'status'] as const).map((k) => (
                  <button key={k} onClick={() => setHeatMode(k)} className={cx('rounded-full px-3 py-1', heatMode === k ? 'bg-sand text-ink' : 'text-muted')}>
                    {k === 'cover' ? 'Weeks' : 'Status'}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-[3px] text-[11.5px]">
              <thead>
                <tr>
                  <th />
                  {catCols.map((c) => (
                    <th key={c.id} scope="col" className="px-1 pb-1 text-left font-semibold text-muted">
                      <span className="block max-w-[64px] truncate">{c.name.split(' ')[0]}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {storeRows.map((s) => {
                  const si = STORES.indexOf(s)
                  return (
                    <tr key={s.id}>
                      <th scope="row" className="whitespace-nowrap pr-2 text-left font-semibold">{s.city}</th>
                      {catCols.map((c) => {
                        const values = coverageSizes
                          .map((size) => COVERAGE_BY_SIZE[size][si][CATEGORIES.indexOf(c)])
                          .filter((value): value is number => value != null)
                        const w = values.length ? values.reduce((total, value) => total + value, 0) / values.length : null
                        const col = w == null ? { bg: '#f5f3f0', fg: '#a9a39a' } : coverColor(w)
                        return (
                          <td key={c.id} title={`${s.city} · ${c.name} · ${coverageSizes.join(', ')}: ${w == null ? 'not sized' : `${w.toFixed(1)} weeks`}`} className="h-8 min-w-[48px] rounded-md text-center num font-semibold" style={{ background: col.bg, color: col.fg }}>
                            {w == null ? '—' : heatMode === 'cover' ? w.toFixed(1) : w < 3 ? '!' : w > 12 ? '+' : '·'}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-[11.5px] text-muted">
            {[['< 3 wks', '#f8e4e1'], ['3–5', '#faefd9'], ['5–12 target', '#e5efe3'], ['> 12', '#e6e8f0']].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: c }} />{l}</span>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[24px] font-semibold tracking-[-0.02em]">Style sizes</h2>
          <PillTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { key: 'all', label: 'All', count: scoped.length },
              { key: 'stockout', label: 'Stockout risk', count: counts.stockout },
              { key: 'depleting', label: 'Depleting', count: counts.depleting },
              { key: 'excess', label: 'Excess', count: counts.excess },
              { key: 'aged', label: 'Aged', count: counts.aged },
              { key: 'healthy', label: 'Healthy', count: counts.healthy },
            ]}
          />
        </div>
        {!list.length ? (
          <EmptyState title="Nothing here — nice." body="No styles currently fall into this status for the selected scope." />
        ) : (
          <div className="card overflow-hidden animate-rise">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="border-b border-line bg-paper text-left text-[12px] text-muted">
                  <tr>
                    {['Style', 'Size', 'Status', 'On hand', 'On order', '4-wk sales', 'Trend', 'Cover', 'Sell-through', 'Recommended'].map((h, i) => (
                      <th key={h} scope="col" className={cx('whitespace-nowrap px-3 py-3 font-semibold', i > 2 && i < 9 && 'text-right')}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => {
                    const t = s.sold4w / Math.max(1, s.soldPrev4w) - 1
                    const rec = recommendation(s)
                    const cat = catOf(s.categoryId)
                    return (
                      <tr key={s.id} onClick={() => setPicked(s)} className="cursor-pointer border-b border-line-2 last:border-0 hover:bg-paper">
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <img src={cdn(cat.image, 88, 88)} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" loading="lazy" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{s.name}</p>
                              <p className="truncate text-[11.5px] text-muted">{s.colorway} · {cat.name} · {s.gender}</p>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold">{s.size}</td>
                        <td className="px-3 py-3"><StatusBadge status={s.status} /></td>
                        <td className="px-3 py-3 text-right num">{count(s.onHand, false)}</td>
                        <td className="px-3 py-3 text-right num text-muted">{count(s.onOrder, false)}</td>
                        <td className="px-3 py-3 text-right num">{count(s.sold4w, false)}</td>
                        <td className={cx('px-3 py-3 text-right num font-semibold', t >= 0 ? 'text-good' : 'text-risk')}>{t >= 0 ? '+' : ''}{(t * 100).toFixed(0)}%</td>
                        <td className="px-3 py-3">
                          <div className="ml-auto flex w-28 items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-2">
                              <div className="h-full rounded-full" style={{ width: `${Math.min(100, (s.weeksOfCover / 26) * 100)}%`, background: STATUS_META[s.status].dot }} />
                            </div>
                            <span className="w-9 text-right num">{s.weeksOfCover}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right num">{pct(s.sellThrough, 0)}</td>
                        <td className={cx('whitespace-nowrap px-3 py-3 text-[12.5px] font-semibold', rec.tone)}>
                          <span className="inline-flex items-center gap-1.5"><rec.icon size={14} /> {rec.label}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      {picked && <StyleDrawer style={picked} onClose={() => setPicked(null)} />}
    </div>
  )
}
