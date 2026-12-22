import { Outlet, createFileRoute } from '@tanstack/react-router'
import { AppShell } from '../components/AppShell'
import { FilterProvider } from '../lib/filters'
import { RetailDataProvider } from '../lib/RetailDataProvider'

export const Route = createFileRoute('/app')({
  component: AppLayout,
})

function AppLayout() {
  return (
    <RetailDataProvider>
      <FilterProvider>
        <AppShell>
          <Outlet />
        </AppShell>
      </FilterProvider>
    </RetailDataProvider>
  )
}
