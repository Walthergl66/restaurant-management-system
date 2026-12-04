'use client'

import { CashierShell } from '@/features/cajero'
import ComandasScreen from '@/features/comandas/components/ComandasScreen'

export default function CajeroComandasScreen() {
  return (
    <CashierShell>
      <div className="cashier-embedded">
        <ComandasScreen />
      </div>
    </CashierShell>
  )
}
