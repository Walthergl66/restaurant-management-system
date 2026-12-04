'use client'

import { CashierShell } from '@/features/cajero'
import CobrosScreen from '@/features/cobros/components/CobrosScreen'

export default function CajeroCobrosAppScreen() {
  return (
    <CashierShell>
      <div className="cashier-embedded">
        <CobrosScreen />
      </div>
    </CashierShell>
  )
}
