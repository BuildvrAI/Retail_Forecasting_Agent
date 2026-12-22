import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export const PALETTE = ['#b9532f', '#c9a27a', '#7d8b5a', '#6b3a4a', '#d6a34a', '#56607f', '#8c857b', '#a3765c']
export const INK = '#1c1a17'
export const GRID = '#efebe5'
export const AXIS = '#a9a39a'

function useWidth<T extends HTMLElement>(initial = 720) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function niceScale(maxValue: number, minValue = 0, ticks = 4) {
  const span = Math.max(1e-9, maxValue - minValue)
  const raw = span / ticks
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const lo = Math.floor(minValue / step) * step
  const hi = Math.ceil(maxValue / step) * step
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(v)
  return { lo, hi, ticks: out }
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(8, x + 14), width - 200)
  return (
    <div
      className="pointer-events-none absolute z-10 min-w-[170px] rounded-xl border border-line bg-white/95 px-3 py-2.5 text-xs shadow-[0_12px_32px_-12px_rgba(28,26,23,0.25)] backdrop-blur animate-fade"
      style={{ left, top: Math.max(0, y - 10) }}
    >
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Line / area chart with optional forecast bands
// ---------------------------------------------------------------------------
export type LineSeries = {
  name: string
  color: string
  values: (number | null)[]
  dashed?: boolean
  area?: boolean
  strokeWidth?: number
}

export function LineChart({
  labels,
  series,
  bands = [],
  height = 280,
  format,
  divider,
  dividerLabel = 'Forecast',
  ariaLabel,
}: {
  labels: string[]
  series: LineSeries[]
  bands?: { lo: (number | null)[]; hi: (number | null)[]; color: string; opacity?: number }[]
  height?: number
  format: (v: number) => string
  divider?: number
  dividerLabel?: string
  ariaLabel: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { l: 52, r: 16, t: 16, b: 30 }
  const w = Math.max(200, width)
  const iw = w - pad.l - pad.r
  const ih = height - pad.t - pad.b

  const { lo, hi, ticks } = useMemo(() => {
    const all = [
      ...series.flatMap((s) => s.values),
      ...bands.flatMap((b) => [...b.hi, ...b.lo]),
    ].filter((v): v is number => v != null)
    return niceScale(Math.max(...all, 1), 0)
  }, [series, bands])

  const x = (i: number) => pad.l + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw)
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih

  const path = (vals: (number | null)[]) => {
    let d = ''
    let pen = false
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false
        return
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }
  const areaPath = (vals: (number | null)[]) => {
    const idx = vals.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
    if (!idx.length) return ''
    return `${path(vals)}L${x(idx[idx.length - 1])},${y(lo)}L${x(idx[0])},${y(lo)}Z`
  }
  const bandPath = (b: { lo: (number | null)[]; hi: (number | null)[] }) => {
    const idx = b.hi.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0)
    if (!idx.length) return ''
    const top = idx.map((i, k) => `${k ? 'L' : 'M'}${x(i)},${y(b.hi[i]!)}`).join('')
    const bottom = [...idx].reverse().map((i) => `L${x(i)},${y(b.lo[i]!)}`).join('')
    return `${top}${bottom}Z`
  }

  const step = Math.ceil(labels.length / Math.max(2, Math.floor(iw / 64)))

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      <svg
        role="img"
        aria-label={ariaLabel}
        width={w}
        height={height}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const px = e.clientX - rect.left - pad.l
          const i = Math.round((px / iw) * (labels.length - 1))
          setHover(Math.max(0, Math.min(labels.length - 1, i)))
        }}
      >
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`area-${i}-${s.color.slice(1)}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pad.l - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS} className="num">
              {format(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % step === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={AXIS}>
              {l}
            </text>
          ) : null,
        )}
        {divider != null && (
          <g>
            <rect x={x(divider)} y={pad.t} width={w - pad.r - x(divider)} height={ih} fill="#faf8f5" />
            <line x1={x(divider)} x2={x(divider)} y1={pad.t} y2={pad.t + ih} stroke={INK} strokeDasharray="2 4" />
            <text x={x(divider) + 8} y={pad.t + 12} fontSize={10.5} fill={INK} fontWeight={600} letterSpacing="0.12em">
              {dividerLabel.toUpperCase()} →
            </text>
          </g>
        )}
        {bands.map((b, i) => (
          <path key={i} d={bandPath(b)} fill={b.color} opacity={b.opacity ?? 0.14} />
        ))}
        {series.map((s, i) =>
          s.area ? <path key={`a${i}`} d={areaPath(s.values)} fill={`url(#area-${i}-${s.color.slice(1)})`} /> : null,
        )}
        {series.map((s, i) => (
          <path
            key={i}
            d={path(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.strokeWidth ?? 2.25}
            strokeDasharray={s.dashed ? '5 5' : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke={INK} strokeOpacity={0.25} />
            {series.map((s, i) =>
              s.values[hover] != null ? (
                <circle key={i} cx={x(hover)} cy={y(s.values[hover]!)} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.25} />
              ) : null,
            )}
          </g>
        )}
      </svg>
      {hover != null && (
        <Tooltip x={x(hover)} y={pad.t} width={w}>
          <div className="mb-1.5 font-semibold text-ink">{labels[hover]}</div>
          {series.map((s) =>
            s.values[hover] != null ? (
              <div key={s.name} className="flex items-center justify-between gap-4 py-0.5">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
                <span className="num font-semibold text-ink">{format(s.values[hover]!)}</span>
              </div>
            ) : null,
          )}
          {bands[0]?.hi[hover] != null && (
            <div className="mt-1 border-t border-line pt-1 text-muted">
              Range <span className="num text-ink">{format(bands[0].lo[hover]!)} – {format(bands[0].hi[hover]!)}</span>
            </div>
          )}
        </Tooltip>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Grouped bar chart
// ---------------------------------------------------------------------------
export function BarChart({
  labels,
  series,
  height = 260,
  format,
  ariaLabel,
  stacked = false,
}: {
  labels: string[]
  series: { name: string; color: string; values: number[] }[]
  height?: number
  format: (v: number) => string
  ariaLabel: string
  stacked?: boolean
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { l: 52, r: 12, t: 12, b: 30 }
  const w = Math.max(200, width)
  const iw = w - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const maxV = stacked
    ? Math.max(...labels.map((_, i) => series.reduce((s, se) => s + se.values[i], 0)), 1)
    : Math.max(...series.flatMap((s) => s.values), 1)
  const { lo, hi, ticks } = niceScale(maxV)
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih
  const band = iw / labels.length
  const groupW = band * 0.68
  const barW = stacked ? groupW : groupW / series.length

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height }}>
      <svg role="img" aria-label={ariaLabel} width={w} height={height} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pad.l - 10} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS} className="num">
              {format(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) => {
          const gx = pad.l + i * band + (band - groupW) / 2
          let acc = 0
          return (
            <g key={l} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + i * band} y={pad.t} width={band} height={ih} fill={hover === i ? '#faf8f5' : 'transparent'} />
              {series.map((s, k) => {
                const v = s.values[i]
                const top = stacked ? y(acc + v) : y(v)
                const bottom = stacked ? y(acc) : y(0)
                const bx = stacked ? gx : gx + k * barW
                acc += v
                return (
                  <rect
                    key={s.name}
                    x={bx + (stacked ? 0 : 1)}
                    y={top}
                    width={Math.max(1, barW - (stacked ? 0 : 2))}
                    height={Math.max(0, bottom - top)}
                    rx={stacked ? 0 : Math.min(4, barW / 3)}
                    fill={s.color}
                    opacity={hover == null || hover === i ? 1 : 0.55}
                  />
                )
              })}
              <text x={pad.l + i * band + band / 2} y={height - 8} textAnchor="middle" fontSize={11} fill={AXIS}>
                {labels.length > 14 && i % 2 ? '' : l}
              </text>
            </g>
          )
        })}
      </svg>
      {hover != null && (
        <Tooltip x={pad.l + hover * band + band / 2} y={pad.t} width={w}>
          <div className="mb-1.5 font-semibold text-ink">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-4 py-0.5">
              <span className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="num font-semibold text-ink">{format(s.values[hover])}</span>
            </div>
          ))}
        </Tooltip>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Donut
// ---------------------------------------------------------------------------
export function Donut({
  segments,
  size = 188,
  thickness = 22,
  center,
  ariaLabel,
}: {
  segments: { label: string; value: number; color: string }[]
  size?: number
  thickness?: number
  center?: ReactNode
  ariaLabel: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg role="img" aria-label={ariaLabel} width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={GRID} strokeWidth={thickness} />
        {segments.map((s, i) => {
          const len = (s.value / total) * c
          const el = (
            <circle
              key={s.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === i ? thickness + 6 : thickness}
              strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
              strokeDashoffset={-offset}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              style={{ transition: 'stroke-width .2s' }}
            />
          )
          offset += len
          return el
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {hover != null ? (
          <>
            <span className="text-[11px] text-muted">{segments[hover].label}</span>
            <span className="font-display text-2xl font-semibold num">{((segments[hover].value / total) * 100).toFixed(1)}%</span>
          </>
        ) : (
          center
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sparkline
// ---------------------------------------------------------------------------
export function Sparkline({ values, color = PALETTE[0], width = 120, height = 36, area = true }: { values: number[]; color?: string; width?: number; height?: number; area?: boolean }) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const x = (i: number) => (i / (values.length - 1)) * width
  const y = (v: number) => height - 3 - ((v - min) / (max - min || 1)) * (height - 6)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const gid = `spark-${color.slice(1)}-${values.length}`
  return (
    <svg width={width} height={height} aria-hidden="true" className="overflow-visible">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.22} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {area && <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${gid})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={2.5} fill={color} />
    </svg>
  )
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5">
          {it.dashed ? (
            <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: it.color }} />
          ) : (
            <span className="h-2 w-2 rounded-full" style={{ background: it.color }} />
          )}
          {it.label}
        </span>
      ))}
    </div>
  )
}
