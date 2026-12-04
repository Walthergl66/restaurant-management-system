'use client'

import { CashierShell } from '@/features/cajero'
import CajaScreen from '@/features/caja/components/CajaScreen'

export default function CajeroTurnoScreen() {
  return (
    <CashierShell>
      <div className="cashier-embedded">
        <CajaScreen />
      </div>
    </CashierShell>
  )
}
