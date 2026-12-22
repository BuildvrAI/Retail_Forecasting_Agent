import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { LayoutGrid, Rows3, Heart } from 'lucide-react'
import { CATEGORIES, STYLES } from '../../data/fixtures'
import { inrAUR, money, pct } from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import { Card, EmptyState, Meter, PageHeader, PillTabs, STATUS_META, Segmented, StatusBadge, cdn, cx } from '../../components/ui'
import { PALETTE } from '../../components/charts'

export const Route = createFileRoute('/app/assortment')({
  head: () => ({ meta: [{ title: 'Assortment · Threadline' }] }),
  component: Assortment,
})

type Sort = 'sales' | 'st' | 'new' | 'margin'

const TIERS = [
  { key: 'Entry', test: (r: number) => r < 0.85 },
  { key: 'Core', test: (r: number) => r >= 0.85 && r < 1.15 },
  { key: 'Premium', test: (r: number) => r >= 1.15 },
]

function Assortment() {
  const { filters } = useFilters()
  const [cat, setCat] = useState<string>('all')
  const [sort, setSort] = useState<Sort>('sales')
  const [dense, setDense] = useState(false)
  const [liked, setLiked] = useState<string[]>([])

  const scoped = useMemo(
    () =>
      STYLES.filter(
        (s) =>
          (cat === 'all' || s.categoryId === cat) &&
          (!filters.categories.length || filters.categories.includes(s.categoryId)) &&
          (!filters.genders.length || filters.genders.includes(s.gender)) &&
          (!filters.sizes.length || filters.sizes.includes(s.size)),
      ).sort((a, b) =>
        sort === 'sales' ? b.sold4w * b.price - a.sold4w * a.price : sort === 'st' ? b.sellThrough - a.sellThrough : sort === 'new' ? a.ageWeeks - b.ageWeeks : (b.price - b.cost) / b.price - (a.price - a.cost) / a.price,
      ),
    [cat, sort, filters],
  )

  const tiers = TIERS.map((t) => {
    const list = scoped.filter((s) => {
      const aur = CATEGORIES.find((c) => c.id === s.categoryId)!.aur
      return t.test(s.price / aur)
    })
    const rev = list.reduce((a, s) => a + s.sold4w * s.price, 0)
    return { ...t, styles: list.length, rev }
  })
  const totalRev = tiers.reduce((a, t) => a + t.rev, 0) || 1

  return (
    <div>
      <PageHeader
        eyebrow="Assortment · AW26 live range"
        title="The range,"
        accent="as a wall."
        description="Browse every live style-size variant the way a buyer walks the floor. Ranked by what is selling, with size-level performance and inventory one glance away."
      />

      <div className="mb-10 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title="Price architecture" subtitle="Good · better · best, relative to category average retail">
          <div className="space-y-4">
            {tiers.map((t, i) => (
              <div key={t.key}>
                <div className="mb-1.5 flex items-center justify-between text-[13px]">
                  <span className="font-semibold">{t.key}</span>
                  <span className="num text-muted">
                    {t.styles} styles · <span className="font-semibold text-ink">{pct(t.rev / totalRev, 0)}</span> of 4-wk revenue
                  </span>
                </div>
                <Meter value={t.rev / totalRev} color={PALETTE[i]} />
              </div>
            ))}
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          {[
            { l: 'Live style sizes', v: String(scoped.length) },
            { l: 'Avg. sell-through', v: pct(scoped.reduce((a, s) => a + s.sellThrough, 0) / Math.max(1, scoped.length), 0) },
            { l: '4-wk revenue', v: money(scoped.reduce((a, s) => a + s.sold4w * s.price, 0)) },
            { l: 'Avg. doors / style', v: (scoped.reduce((a, s) => a + s.stores, 0) / Math.max(1, scoped.length)).toFixed(1) },
          ].map((k) => (
            <div key={k.l} className="flex flex-col justify-end rounded-2xl bg-paper p-5">
              <p className="text-[12.5px] font-medium text-muted">{k.l}</p>
              <p className="mt-1 font-display text-[28px] font-semibold tracking-[-0.02em] num">{k.v}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PillTabs
          value={cat}
          onChange={setCat}
          tabs={[{ key: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ key: c.id, label: c.name }))]}
        />
        <div className="flex items-center gap-2">
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { key: 'sales', label: 'Best sellers' },
              { key: 'st', label: 'Sell-through' },
              { key: 'margin', label: 'Margin' },
              { key: 'new', label: 'Newest' },
            ]}
          />
          <div className="flex rounded-full border border-line p-0.5">
            <button aria-label="Large cards" onClick={() => setDense(false)} className={cx('rounded-full p-1.5', !dense ? 'bg-sand' : 'text-muted')}><LayoutGrid size={15} /></button>
            <button aria-label="Compact cards" onClick={() => setDense(true)} className={cx('rounded-full p-1.5', dense ? 'bg-sand' : 'text-muted')}><Rows3 size={15} /></button>
          </div>
        </div>
      </div>

      {!scoped.length ? (
        <EmptyState title="No style sizes match" body="Try another category tab or clear the gender or size filter." />
      ) : (
        <div className={cx('grid gap-x-5 gap-y-9', dense ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4')}>
          {scoped.map((s, i) => {
            const c = CATEGORIES.find((x) => x.id === s.categoryId)!
            const isLiked = liked.includes(s.id)
            return (
              <article key={s.id} className="group flex items-start gap-3 animate-rise" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
                <div className="relative w-1/4 shrink-0 overflow-hidden rounded-xl bg-sand">
                  <img
                    src={cdn(c.image, dense ? 90 : 140, dense ? 112 : 175)}
                    alt={`${s.name} in ${s.colorway}, size ${s.size}`}
                    loading="lazy"
                    className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.05]"
                    style={{ objectPosition: `${(i * 23) % 100}% 50%` }}
                  />
                  <span className="absolute left-1 top-1 rounded-full bg-white/90 px-1 py-0.5 font-mono text-[8px] font-semibold backdrop-blur">#{i + 1}</span>
                  <button
                    aria-label={isLiked ? 'Remove from shortlist' : 'Add to shortlist'}
                    onClick={() => setLiked((l) => (isLiked ? l.filter((x) => x !== s.id) : [...l, s.id]))}
                    className={cx('absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white/90 backdrop-blur transition', isLiked ? 'text-clay' : 'text-ink opacity-0 group-hover:opacity-100')}
                  >
                    <Heart size={11} fill={isLiked ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <div className="min-w-0 flex-1 px-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[14.5px] font-semibold">{s.name}</h3>
                      <p className="truncate text-[12px] text-muted">{s.colorway} · {s.gender} · Size {s.size} · {s.stores} doors</p>
                    </div>
                    <span className="shrink-0 font-display text-[15px] font-semibold num">{inrAUR(s.price)}</span>
                  </div>
                  {!dense && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1">
                        <Meter value={s.sellThrough} color={STATUS_META[s.status].dot} />
                      </div>
                      <span className="num text-[12px] font-semibold">{pct(s.sellThrough, 0)} ST</span>
                    </div>
                  )}
                  {!dense && (
                    <div className="mt-2.5">
                      <StatusBadge status={s.status} />
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
