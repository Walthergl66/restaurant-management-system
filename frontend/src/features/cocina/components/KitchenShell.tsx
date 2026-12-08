'use client'

import type { ReactNode } from 'react'

/** La cocina usa el mismo encabezado y barra lateral que el resto de la app (DashboardShell, ver app/cocina/layout.tsx). */
export default function KitchenShell({ children }: { children: ReactNode; lastUpdatedAt?: number; isFetching?: boolean; isError?: boolean }) {
  return <>{children}</>
}
