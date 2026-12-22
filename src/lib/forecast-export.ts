export type StoreSkuForecastExportRow = {
  country: string
  state: string
  city: string
  storeId: string
  store: string
  sku: string
  styleName: string
  categoryId: string
  gender: string
  size: string
  grain: string
  period: string
  measure: string
  unit: string
  model: string
  forecast: number
  lower80: number
  upper80: number
  lower95: number
  upper95: number
  estimated: boolean
}

function csvCell(value: string | number | boolean) {
  return `"${String(value).replaceAll('"', '""')}"`
}

export function rowsToCsv(headers: readonly string[], rows: readonly (readonly (string | number | boolean)[])[]) {
  return [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n')
}

export function storeSkuForecastCsv(rows: readonly StoreSkuForecastExportRow[]) {
  const headers = [
    'country',
    'state',
    'city',
    'store_id',
    'store',
    'sku',
    'style_name',
    'category_id',
    'gender',
    'size',
    'grain',
    'period',
    'measure',
    'unit',
    'model',
    'forecast',
    'lower_80',
    'upper_80',
    'lower_95',
    'upper_95',
    'estimated',
  ]
  return rowsToCsv(headers, rows.map((row) => [
    row.country,
    row.state,
    row.city,
    row.storeId,
    row.store,
    row.sku,
    row.styleName,
    row.categoryId,
    row.gender,
    row.size,
    row.grain,
    row.period,
    row.measure,
    row.unit,
    row.model,
    row.forecast,
    row.lower80,
    row.upper80,
    row.lower95,
    row.upper95,
    row.estimated,
  ]))
}
