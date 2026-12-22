import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { FileDown } from 'lucide-react'
import { CATEGORIES, OTB_MONTHS, OTB_PLAN, STORES, STORE_SKU_INVENTORY, USD_TO_INR } from '../../data/fixtures'
import { count, money } from '../../lib/analytics'
import { rowsToCsv } from '../../lib/forecast-export'
import { useFilters } from '../../lib/filters'
import { BarChart, PALETTE } from '../../components/charts'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui'

export const Route = createFileRoute('/app/otb')({
  head: () => ({ meta: [{ title: 'Open-to-buy · Threadline' }] }),
  component: OpenToBuy,
})

const PREVIEW_LIMIT = 200
const inventoryKey = (storeId: string, sku: string) => `${storeId}\u0000${sku}`
type OtbCut = 'size' | 'category' | 'gender' | 'state' | 'city' | 'store'

function OpenToBuy() {
  const { filters } = useFilters()
  const [cut, setCut] = useState<OtbCut>('size')
  const storesById = useMemo(() => new Map(STORES.map((store) => [store.id, store])), [])
  const inventoryByKey = useMemo(() => new Map(STORE_SKU_INVENTORY.map((row) => [inventoryKey(row.storeId, row.sku), row])), [])
  const rows = useMemo(
    () =>
      OTB_PLAN.filter((row) => {
        const store = storesById.get(row.storeId)
        if (!store) throw new Error(`Unknown store "${row.storeId}" in open-to-buy plan.`)
        return (
          (!filters.categories.length || filters.categories.includes(row.categoryId)) &&
          (!filters.sizes.length || filters.sizes.includes(row.size)) &&
          (!filters.states.length || filters.states.includes(store.state)) &&
          (!filters.cities.length || filters.cities.includes(store.city)) &&
          (!filters.stores.length || filters.stores.includes(store.id)) &&
          (!filters.channels.length || filters.channels.includes(store.channel)) &&
          (!filters.storeFormats.length || filters.storeFormats.includes(store.format)) &&
          (!filters.genders.length || filters.genders.includes(row.gender))
        )
      }).sort((a, b) => a.monthLabel.localeCompare(b.monthLabel) || a.storeId.localeCompare(b.storeId) || a.sku.localeCompare(b.sku)),
    [filters, storesById],
  )
  const otbByCut = useMemo(() => {
    const totals = new Map<string, number>()
    for (const row of rows) {
      const store = storesById.get(row.storeId)
      if (!store) throw new Error(`Unknown store "${row.storeId}" in open-to-buy chart.`)
      const key = cut === 'category'
        ? CATEGORIES.find((category) => category.id === row.categoryId)?.name ?? row.categoryId
        : cut === 'gender'
          ? row.gender
          : cut === 'state'
            ? store.state
            : cut === 'city'
              ? store.city
              : cut === 'store'
                ? `${store.city} · ${store.name}`
                : row.size
      totals.set(key, (totals.get(key) ?? 0) + row.plannedReceipts)
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  }, [rows, cut, storesById])
  const forecastSales = rows.reduce((total, row) => total + row.plannedSales, 0)
  const otbAmount = rows.reduce((total, row) => total + row.plannedReceipts, 0)
  const openingStock = rows.filter((row) => row.monthLabel === OTB_MONTHS[0]).reduce((total, row) => total + row.bom, 0)
  const endingStock = rows.filter((row) => row.monthLabel === OTB_MONTHS[OTB_MONTHS.length - 1]).reduce((total, row) => total + row.eom, 0)

  const downloadCsv = () => {
    const csv = rowsToCsv(
      [
        'forecast_month', 'country', 'state', 'city', 'store', 'store_id', 'sku', 'style_name',
        'category_id', 'gender', 'size', 'forecast_model', 'forecast_units', 'forecast_sales_inr', 'otb_units',
        'otb_number_inr', 'planned_markdown_inr', 'bom_inr', 'eom_inr', 'estimated',
      ],
      rows.map((row) => {
        const store = storesById.get(row.storeId)
        const inventory = inventoryByKey.get(inventoryKey(row.storeId, row.sku))
        if (!store) throw new Error(`Unknown store "${row.storeId}" in open-to-buy export.`)
        if (!inventory) throw new Error(`Missing inventory for store ${row.storeId}, SKU ${row.sku} in open-to-buy export.`)
        const asInr = (value: number) => Number((value * USD_TO_INR).toFixed(2))
        return [
          row.monthLabel,
          store.country,
          store.state,
          store.city,
          store.name,
          row.storeId,
          row.sku,
          inventory.styleName,
          row.categoryId,
          row.gender,
          row.size,
          row.forecastModel,
          Number(row.forecastUnits.toFixed(2)),
          asInr(row.plannedSales),
          Number(row.plannedReceiptsUnits.toFixed(2)),
          asInr(row.plannedReceipts),
          asInr(row.plannedMarkdown),
          asInr(row.bom),
          asInr(row.eom),
          row.estimated,
        ]
      }),
    )
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'india-store-sku-open-to-buy.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <div>
      <PageHeader
        eyebrow="India open-to-buy · Dec 2026 – May 2027"
        title="Buy into"
        accent="each store and SKU."
        description="The ensemble first forecasts demand for each store-SKU-size, then joins that forecast to the matching store inventory snapshot to calculate planned receipts and OTB. Sparse series use the seasonal moving-average baseline when the ensemble is non-finite."
        actions={
          <Button variant="secondary" onClick={downloadCsv} disabled={!rows.length}>
            <FileDown size={15} /> Download store-SKU OTB CSV
          </Button>
        }
      />

      <p className="mb-6 rounded-xl bg-paper p-3.5 text-[12px] text-muted">
        Estimated sample data: SKU sales are allocated from store/category/size history, and SKU inventory is allocated to stores using coverage and recent sales. The model column identifies when a sparse series uses the seasonal moving-average fallback.
      </p>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Forecast sales', value: money(forecastSales) },
          { label: 'OTB · planned receipts', value: money(otbAmount) },
          { label: 'Opening stock value', value: money(openingStock) },
          { label: 'Ending stock value', value: money(endingStock) },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-paper px-5 py-4">
            <p className="text-[12.5px] font-medium text-muted">{item.label}</p>
            <p className="mt-1 font-display text-[25px] font-semibold tracking-[-0.02em] num">{item.value}</p>
          </div>
        ))}
      </div>

      <Card
        title={`OTB by ${cut}`}
        subtitle="Planned receipt value at retail, across the selected cut"
        action={
          <label className="flex items-center gap-2 text-[12px] font-semibold text-muted">
            <span>View by</span>
            <select
              aria-label="OTB breakdown"
              value={cut}
              onChange={(event) => setCut(event.target.value as OtbCut)}
              className="rounded-xl border border-line bg-white px-3 py-2 text-[13px] text-ink focus:border-ink focus:outline-none"
            >
              {(['size', 'category', 'gender', 'state', 'city', 'store'] as const).map((value) => (
                <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>
              ))}
            </select>
          </label>
        }
      >
        {otbByCut.length ? (
          <BarChart
            ariaLabel={`OTB planned receipts by ${cut}`}
            labels={otbByCut.map(([label]) => label)}
            format={money}
            height={300}
            series={[{ name: 'Planned receipts', color: PALETTE[0], values: otbByCut.map(([, value]) => value) }]}
          />
        ) : (
          <EmptyState title="No open-to-buy rows in scope" body="Clear a state, city, store, category, or size filter to see the plan." />
        )}
      </Card>

      <div className="mt-6 card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <p className="text-[12px] text-muted">
            {rows.length > PREVIEW_LIMIT
              ? `Showing first ${PREVIEW_LIMIT} of ${rows.length.toLocaleString('en-IN')} rows. Download CSV for the complete plan.`
              : `${rows.length.toLocaleString('en-IN')} filtered store-SKU-period rows.`}
          </p>
          <p className="text-[11px] text-faint">OTB amount is planned receipts at retail value, shown in INR.</p>
        </div>
        <div className="max-h-[680px] overflow-auto">
          <table className="w-full min-w-[1250px] text-[12px]">
            <thead className="sticky top-0 border-b border-line bg-paper text-left text-[11px] text-muted">
              <tr>
                <th scope="col" className="px-3 py-3 font-semibold">Forecast month</th>
                <th scope="col" className="px-3 py-3 font-semibold">State</th>
                <th scope="col" className="px-3 py-3 font-semibold">City</th>
                <th scope="col" className="px-3 py-3 font-semibold">Store</th>
                <th scope="col" className="px-3 py-3 font-semibold">SKU</th>
                <th scope="col" className="px-3 py-3 font-semibold">Product</th>
                <th scope="col" className="px-3 py-3 font-semibold">Size</th>
                <th scope="col" className="px-3 py-3 font-semibold">Forecast model</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Forecast units</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Forecast sales</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">OTB units</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">OTB amount</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">BOM</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">EOM</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, PREVIEW_LIMIT).map((row) => {
                const store = storesById.get(row.storeId)
                const inventory = inventoryByKey.get(inventoryKey(row.storeId, row.sku))
                if (!store) throw new Error(`Unknown store "${row.storeId}" in open-to-buy table.`)
                if (!inventory) throw new Error(`Missing inventory for store ${row.storeId}, SKU ${row.sku} in open-to-buy table.`)
                return (
                  <tr key={`${row.monthLabel}-${row.storeId}-${row.sku}`} className="border-b border-line-2 last:border-0">
                    <th scope="row" className="whitespace-nowrap px-3 py-3 text-left font-semibold">{row.monthLabel}</th>
                    <td className="px-3 py-3">{store.state}</td>
                    <td className="px-3 py-3">{store.city}</td>
                    <td className="px-3 py-3">{store.name}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-semibold">{row.sku}</td>
                    <td className="px-3 py-3">{inventory.styleName}</td>
                    <td className="px-3 py-3">{row.size}</td>
                    <td className="px-3 py-3">{row.forecastModel}</td>
                    <td className="px-3 py-3 text-right num">{count(row.forecastUnits, false)}</td>
                    <td className="px-3 py-3 text-right num">{money(row.plannedSales)}</td>
                    <td className="px-3 py-3 text-right num">{count(row.plannedReceiptsUnits, false)}</td>
                    <td className="px-3 py-3 text-right num font-semibold">{money(row.plannedReceipts)}</td>
                    <td className="px-3 py-3 text-right num">{money(row.bom)}</td>
                    <td className="px-3 py-3 text-right num">{money(row.eom)}</td>
                  </tr>
                )
              })}
              {!rows.length && (
                <tr><td colSpan={14} className="px-3 py-8 text-center text-muted">No store-SKU plan rows match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
