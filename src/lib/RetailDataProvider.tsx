import { useEffect, useState, type ReactNode } from 'react'
import {
  loadRetailData,
  OTB_PLAN,
  replaceOtbPlan,
  RETAIL_DATA_URLS,
  STORE_SKU_INVENTORY,
  STORE_SKU_SALES_FACTS,
} from '../data/fixtures'
import { generateOtbPlan } from './otb-plan'

type LoadState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string }

export function RetailDataProvider({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })

    Promise.all(
      RETAIL_DATA_URLS.map(async (url) => {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`Could not load retail CSV (${response.status} ${response.statusText}).`)
        return response.text()
      }),
    )
      .then(([sales, inventory, coverage, storeSkuSales, storeSkuInventory]) => {
        loadRetailData(sales, inventory, coverage, storeSkuSales, storeSkuInventory)
        replaceOtbPlan(generateOtbPlan(STORE_SKU_SALES_FACTS, STORE_SKU_INVENTORY))
        if (!OTB_PLAN.length) throw new Error('The sales and inventory data produced no open-to-buy rows.')
        setState({ status: 'ready' })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      })

    return () => controller.abort()
  }, [attempt])

  if (state.status === 'loading') {
    return <div className="flex min-h-[50vh] items-center justify-center text-[14px] font-medium text-muted" role="status">Loading retail data…</div>
  }

  if (state.status === 'error') {
    return (
      <div className="mx-auto mt-20 max-w-lg rounded-2xl border border-risk/20 bg-risk-soft p-6 text-risk" role="alert">
        <h1 className="font-display text-xl font-semibold">Retail data could not be loaded</h1>
        <p className="mt-2 text-[13px]">{state.message}</p>
        <button onClick={() => setAttempt((value) => value + 1)} className="mt-4 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-ink">
          Retry
        </button>
      </div>
    )
  }

  return children
}
