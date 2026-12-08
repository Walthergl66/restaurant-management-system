'use client'

import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { usePedido } from '@/features/pedidos/hooks'
import { useMesas } from '@/features/mesas'
import { etiquetaMesa } from '@/shared/lib/mesaCode'
import { fmt, isNetworkError } from '@/shared/lib/utils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

export default function CajeroPedidoDetallePage() {
  const params = useParams<{ codigo: string }>()
  const router = useRouter()
  const codigo = String(params?.codigo ?? '')
  const q = usePedido(codigo)
  const { data: mesas = [] } = useMesas()

  return (
    <CashierShell isFetching={q.isFetching} isError={q.isError} isOffline={isNetworkError(q.error)} lastUpdatedAt={q.dataUpdatedAt || undefined}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader title={`Pedido #${codigo}`} action={<button className="c-action-secondary" onClick={() => router.push('/cajero/pedidos')}><ArrowLeft size={16} /> Volver</button>} />
        <CashierCard style={{ padding: 18 }}>
          {q.isLoading ? <CashierLoadingState label="Cargando pedido..." />
            : q.isError ? <CashierErrorState title="No pudimos cargar el pedido" message="Intenta actualizar nuevamente." onRetry={() => q.refetch()} retryLabel="Volver a intentar" />
            : q.data ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', color: '#66584B', fontSize: 14 }}>
                  <span><strong style={{ color: '#211A14' }}>Estado:</strong> {q.data.estado}</span>
                  <span><strong style={{ color: '#211A14' }}>Mesa:</strong> {q.data.mesaId != null ? etiquetaMesa(q.data.mesaId, mesas) : '—'}</span>
                  <span><strong style={{ color: '#211A14' }}>Fecha:</strong> {q.data.createdAt ? format(new Date(q.data.createdAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</span>
                </div>
                <div className="table-scroll">
                  <table className="c-table">
                    <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
                    <tbody>
                      {(q.data.lineas ?? []).map((l, i) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 700 }}>{l.nombreProducto}{l.observaciones ? <div style={{ fontSize: 12, color: '#66584B' }}>{l.observaciones}</div> : null}</td>
                          <td>{l.cantidad}</td>
                          <td>{fmt(l.precioUnitario)}</td>
                          <td style={{ fontWeight: 800 }}>{fmt(l.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: 20, fontWeight: 900, color: '#191715' }}>Total: {fmt(q.data.total)}</div>
              </div>
            ) : <CashierEmptyState title="Pedido no encontrado" />}
        </CashierCard>
      </div>
    </CashierShell>
  )
}
