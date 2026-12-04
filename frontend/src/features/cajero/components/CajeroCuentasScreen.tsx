'use client'

import { CashierShell } from '@/features/cajero'
import CuentasScreen from '@/features/cuentas/components/CuentasScreen'

export default function CajeroCuentasScreen() {
  return (
    <CashierShell>
      <div className="cashier-embedded">
        <CuentasScreen />
      </div>
    </CashierShell>
  )
}
