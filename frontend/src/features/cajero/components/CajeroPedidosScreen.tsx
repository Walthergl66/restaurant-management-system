'use client'

import { CashierShell } from '@/features/cajero'
import PedidosScreen from '@/features/pedidos/components/PedidosScreen'

export default function CajeroPedidosScreen() {
  return (
    <CashierShell>
      <div className="cashier-embedded">
        <PedidosScreen />
      </div>
    </CashierShell>
  )
}
