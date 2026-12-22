import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { EMPTY_FILTERS, type Filters } from './analytics'

type FilterCtx = {
  filters: Filters
  update: (patch: Partial<Filters>) => void
  reset: () => void
}

const Ctx = createContext<FilterCtx | null>(null)

/** Global filters shared across all app screens (period, state, city, channel, gender, category, store). */
export function FilterProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const value = useMemo<FilterCtx>(
    () => ({
      filters,
      update: (patch) => setFilters((f) => ({ ...f, ...patch })),
      reset: () => setFilters((f) => ({ ...EMPTY_FILTERS, period: f.period })),
    }),
    [filters],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useFilters() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useFilters must be used inside FilterProvider')
  return ctx
}
