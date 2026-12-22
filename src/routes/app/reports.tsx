import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { CATEGORIES, SAVED_REPORTS } from '../../data/fixtures'
import { breakdown, count, inrAUR, money, pct, totals } from '../../lib/analytics'
import { useFilters } from '../../lib/filters'
import { BarChart, Legend, PALETTE } from '../../components/charts'
import { Card, PageHeader, Segmented } from '../../components/ui'

export const Route = createFileRoute('/app/reports')({
  head: () => ({ meta: [{ title: 'Reports · Threadline' }] }),
  component: Reports,
})

function Reports() {
  const { filters } = useFilters()
  const [metric, setMetric] = useState<'sales' | 'units'>('sales')
  const rows = useMemo(() => breakdown(filters, 'size'), [filters])
  const current = useMemo(() => totals(filters), [filters])
  const previous = useMemo(() => totals(filters, 1), [filters])
  const visibleRows = rows.slice(0, 10)
  const format = metric === 'sales' ? money : count

  return (
    <div>
      <PageHeader
        eyebrow="Reports · Size-level analysis"
        title="Reports that"
        accent="get down to size."
        description="Review saved merchandising reports and compare sales and units across size curves. Global filters apply to the live report below."
      />

      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Net sales', value: money(current.sales), delta: current.sales / Math.max(1, previous.sales) - 1 },
          { label: 'Units', value: count(current.units), delta: current.units / Math.max(1, previous.units) - 1 },
          { label: 'Size options in scope', value: String(rows.length), delta: null },
          { label: 'Top size', value: rows[0]?.key ?? '—', delta: null },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-paper px-5 py-4">
            <p className="text-[12.5px] font-medium text-muted">{item.label}</p>
            <p className="mt-1 font-display text-[25px] font-semibold tracking-[-0.02em] num">{item.value}</p>
            {item.delta != null && <p className="mt-1 text-[12px] text-muted">{pct(item.delta, 1, true)} vs last year</p>}
          </div>
        ))}
      </div>

      <Card
        title="Size curve"
        subtitle="Current period compared with the same period last year"
        action={
          <>
            <Segmented
              options={[{ key: 'sales', label: 'Net sales' }, { key: 'units', label: 'Units' }]}
              value={metric}
              onChange={setMetric}
            />
            <Legend items={[{ label: 'This year', color: PALETTE[0] }, { label: 'Last year', color: '#d8d2c8' }]} />
          </>
        }
      >
        {visibleRows.length > 0 && (
          <BarChart
            ariaLabel={`${metric === 'sales' ? 'Net sales' : 'Units'} by size`}
            labels={visibleRows.map((row) => row.key)}
            format={format}
            height={300}
            series={[
              { name: 'This year', color: PALETTE[0], values: visibleRows.map((row) => row[metric]) },
              { name: 'Last year', color: '#d8d2c8', values: visibleRows.map((row) => row.ly[metric]) },
            ]}
          />
        )}
      </Card>

      <div className="mt-6 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="border-b border-line bg-paper text-left text-[12px] text-muted">
              <tr>
                <th scope="col" className="px-3 py-3 font-semibold">Size</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Net sales</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">vs LY</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Mix</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Units</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">AUR</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-line-2 last:border-0">
                  <th scope="row" className="px-3 py-3.5 text-left font-semibold">{row.key}</th>
                  <td className="px-3 py-3.5 text-right num font-semibold">{money(row.sales)}</td>
                  <td className="px-3 py-3.5 text-right num">{pct(row.growth, 1, true)}</td>
                  <td className="px-3 py-3.5 text-right num">{pct(row.share)}</td>
                  <td className="px-3 py-3.5 text-right num">{count(row.units, false)}</td>
                  <td className="px-3 py-3.5 text-right num">{inrAUR(row.aur)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-muted">No size-level sales match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <section className="mt-12">
        <p className="eyebrow mb-2">Saved reports</p>
        <h2 className="mb-5 font-display text-[25px] font-semibold">Recently opened by your team</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SAVED_REPORTS.map((report) => (
            <article key={report.id} className="rounded-2xl border border-line p-5">
              <div className="mb-3 flex flex-wrap gap-1.5">
                {report.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-paper px-2.5 py-1 text-[11px] font-semibold text-muted">{tag}</span>
                ))}
                <span className="rounded-full bg-clay-soft px-2.5 py-1 text-[11px] font-semibold text-clay">Size-level</span>
              </div>
              <h3 className="font-display text-[17px] font-semibold leading-snug">{report.title}</h3>
              <p className="mt-2 text-[12px] text-muted">{report.owner} · {report.role}</p>
              <p className="mt-3 text-[11.5px] text-faint">Updated {report.updated} · {report.views} views</p>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-8 text-[12px] text-faint">
        Size-level filters: {filters.sizes.length ? filters.sizes.join(', ') : 'All sizes'}
        {filters.categories.length > 0 && ` · Categories: ${filters.categories.map((id) => CATEGORIES.find((category) => category.id === id)?.name ?? id).join(', ')}`}
      </div>
    </div>
  )
}
