/**
 * Lightweight forecasting models that run in the browser against the stub
 * history. They are genuine implementations (not canned curves), so changing
 * scope, model, or parameters really changes the output. A later milestone
 * moves heavier models (Prophet, gradient boosting) into a server-side model
 * service — see PLAN.md.
 */

export type ModelId = 'snaive' | 'sma' | 'hw' | 'decomp' | 'sarima' | 'ensemble'

export type ModelInfo = {
  id: ModelId
  name: string
  family: string
  blurb: string
  bestFor: string
}

export const MODELS: ModelInfo[] = [
  { id: 'hw', name: 'Holt-Winters', family: 'Exponential smoothing', blurb: 'Multiplicative level, trend and seasonality, smoothed with α / β / γ.', bestFor: 'Strongly seasonal categories' },
  { id: 'sarima', name: 'SARIMA', family: 'Box-Jenkins', blurb: '(1,0,0)(0,1,0)₁₂ — seasonal differencing with an autoregressive term and drift.', bestFor: 'Stable lines with momentum' },
  { id: 'decomp', name: 'Trend × Season', family: 'Regression', blurb: 'Classical decomposition: ratio-to-moving-average seasonality and an OLS trend.', bestFor: 'Long history, clear growth' },
  { id: 'sma', name: 'Seasonal moving avg.', family: 'Baseline', blurb: 'Deseasonalised 3-month moving average, re-seasonalised forward.', bestFor: 'Noisy, short-life styles' },
  { id: 'snaive', name: 'Seasonal naive', family: 'Baseline', blurb: 'Same month last year. The benchmark every model has to beat.', bestFor: 'Benchmarking' },
  { id: 'ensemble', name: 'Ensemble', family: 'Combination', blurb: 'Equal-weight blend of Holt-Winters, SARIMA and Trend × Season.', bestFor: 'Robust default' },
]

export type HwParams = { alpha: number; beta: number; gamma: number }
export const DEFAULT_HW: HwParams = { alpha: 0.35, beta: 0.05, gamma: 0.3 }

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length)

function seasonalNaive(y: number[], h: number, seasonLength: number) {
  return Array.from({ length: h }, (_, i) => y[y.length - seasonLength + (i % seasonLength)])
}

/** Ratio-to-centred-moving-average seasonal indices (normalised to mean 1). */
function seasonalIndices(y: number[], seasonLength: number) {
  const halfSeason = seasonLength / 2
  const ratios: number[][] = Array.from({ length: seasonLength }, () => [])
  for (let t = halfSeason; t < y.length - halfSeason; t++) {
    let cma = 0
    for (let k = -halfSeason; k <= halfSeason; k++) cma += Math.abs(k) === halfSeason ? 0.5 * y[t + k] : y[t + k]
    cma /= seasonLength
    if (cma > 0) ratios[t % seasonLength].push(y[t] / cma)
  }
  const raw = ratios.map((r) => (r.length ? mean(r) : 1))
  const positiveMean = mean(raw.filter((value) => value > 0)) || 1
  const stabilized = raw.map((value) => Math.max(value, positiveMean * 0.05))
  const m = mean(stabilized)
  return stabilized.map((value) => value / m)
}

function seasonalMovingAverage(y: number[], h: number, seasonLength: number) {
  const si = seasonalIndices(y, seasonLength)
  const des = y.map((v, t) => v / si[t % seasonLength])
  const level = mean(des.slice(-Math.max(3, Math.round(seasonLength / 4))))
  return Array.from({ length: h }, (_, i) => level * si[(y.length + i) % seasonLength])
}

function decomposition(y: number[], h: number, seasonLength: number) {
  const si = seasonalIndices(y, seasonLength)
  const des = y.map((v, t) => v / si[t % seasonLength])
  const n = des.length
  const tBar = (n - 1) / 2
  const yBar = mean(des)
  let num = 0
  let den = 0
  des.forEach((v, t) => {
    num += (t - tBar) * (v - yBar)
    den += (t - tBar) ** 2
  })
  const slope = num / den
  const intercept = yBar - slope * tBar
  return Array.from({ length: h }, (_, i) => (intercept + slope * (n + i)) * si[(n + i) % seasonLength])
}

function holtWinters(y: number[], h: number, p: HwParams, seasonLength: number) {
  let level = mean(y.slice(0, seasonLength))
  let trend = (mean(y.slice(seasonLength, 2 * seasonLength)) - level) / seasonLength
  const season = y.slice(0, seasonLength).map((v) => v / level)
  for (let t = seasonLength; t < y.length; t++) {
    const s = season[t % seasonLength]
    const prevLevel = level
    level = p.alpha * (y[t] / s) + (1 - p.alpha) * (level + trend)
    trend = p.beta * (level - prevLevel) + (1 - p.beta) * trend
    season[t % seasonLength] = p.gamma * (y[t] / level) + (1 - p.gamma) * s
  }
  return Array.from({ length: h }, (_, i) => (level + (i + 1) * trend) * season[(y.length + i) % seasonLength])
}

function sarima(y: number[], h: number, seasonLength: number) {
  const d = y.slice(seasonLength).map((v, i) => v - y[i])
  const mu = mean(d)
  let num = 0
  let den = 0
  for (let t = 1; t < d.length; t++) {
    num += (d[t] - mu) * (d[t - 1] - mu)
    den += (d[t - 1] - mu) ** 2
  }
  const phi = Math.max(-0.95, Math.min(0.95, den ? num / den : 0))
  const ext = [...y]
  let last = d[d.length - 1]
  for (let i = 0; i < h; i++) {
    last = mu + phi * (last - mu)
    ext.push(ext[ext.length - seasonLength] + last)
  }
  return ext.slice(y.length)
}

export function runModel(id: ModelId, y: number[], h: number, hw: HwParams = DEFAULT_HW, seasonLength = 12): number[] {
  switch (id) {
    case 'snaive':
      return seasonalNaive(y, h, seasonLength)
    case 'sma':
      return seasonalMovingAverage(y, h, seasonLength)
    case 'decomp':
      return decomposition(y, h, seasonLength)
    case 'hw':
      return holtWinters(y, h, hw, seasonLength)
    case 'sarima':
      return sarima(y, h, seasonLength)
    case 'ensemble': {
      const parts = [holtWinters(y, h, hw, seasonLength), sarima(y, h, seasonLength), decomposition(y, h, seasonLength)]
      return parts[0].map((_, i) => mean(parts.map((p) => p[i])))
    }
  }
}

export function runModelWithFallback(
  id: ModelId,
  y: number[],
  h: number,
  hw: HwParams = DEFAULT_HW,
  seasonLength = 12,
  context = 'forecast series',
) {
  const values = runModel(id, y, h, hw, seasonLength)
  if (values.every(Number.isFinite)) return { values, fallbackUsed: false }
  const invalidInputIndex = y.findIndex((value) => !Number.isFinite(value))
  if (invalidInputIndex !== -1) {
    throw new Error(`Cannot forecast ${context}: history contains a non-finite value at index ${invalidInputIndex}.`)
  }
  const fallback = runModel('sma', y, h, hw, seasonLength)
  const invalidForecastIndex = fallback.findIndex((value) => !Number.isFinite(value))
  if (invalidForecastIndex !== -1) {
    throw new Error(`Forecast model "${id}" and seasonal moving-average fallback returned non-finite values for ${context} at index ${invalidForecastIndex}.`)
  }
  return { values: fallback, fallbackUsed: true }
}

export type Accuracy = { mape: number; wape: number; bias: number; rmse: number }

export function backtest(id: ModelId, y: number[], holdout = 6, hw: HwParams = DEFAULT_HW, seasonLength = 12) {
  const train = y.slice(0, y.length - holdout)
  const actual = y.slice(y.length - holdout)
  const fittedResult = runModelWithFallback(id, train, holdout, hw, seasonLength)
  const fitted = fittedResult.values
  let ape = 0
  let ae = 0
  let e = 0
  let se = 0
  actual.forEach((a, i) => {
    const err = fitted[i] - a
    ape += a ? Math.abs(err) / a : 0
    ae += Math.abs(err)
    e += err
    se += err * err
  })
  const totalActual = actual.reduce((s, v) => s + v, 0)
  const acc: Accuracy = {
    mape: ape / holdout,
    wape: totalActual ? ae / totalActual : 0,
    bias: totalActual ? e / totalActual : 0,
    rmse: Math.sqrt(se / holdout),
  }
  return { fitted, actual, accuracy: acc, fallbackUsed: fittedResult.fallbackUsed }
}

export type Drivers = {
  promoUplift: number // e.g. 0.05 = +5%
  priceChange: number // e.g. -0.1 = 10% cheaper
  elasticity: number // e.g. -1.4
  newDoors: number
  weather: 'normal' | 'mild' | 'cold'
}

export const DEFAULT_DRIVERS: Drivers = { promoUplift: 0, priceChange: 0, elasticity: -1.4, newDoors: 0, weather: 'normal' }

export function driverMultiplier(d: Drivers, monthOfYear: number, seasonalCategory: boolean) {
  const price = 1 + d.elasticity * d.priceChange
  const doors = 1 + d.newDoors * 0.045
  const winter = monthOfYear >= 9 || monthOfYear <= 1
  const weather = !seasonalCategory || !winter ? 1 : d.weather === 'cold' ? 1.08 : d.weather === 'mild' ? 0.93 : 1
  return (1 + d.promoUplift) * price * doors * weather
}

/** Symmetric prediction interval, widening with √horizon, from backtest WAPE. */
export function intervals(forecast: number[], wape: number, z: number) {
  const base = Math.max(0.03, wape)
  return forecast.map((v, i) => {
    const w = v * base * z * 0.8 * Math.sqrt(i + 1) * 0.55
    return [Math.max(0, v - w), v + w] as [number, number]
  })
}
