'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, HandCoins, RefreshCw } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { hasPermiso, useAuthStore } from '@/features/auth'
import { fmt, isNetworkError, pasoElDia, MENSAJE_PASO_EL_DIA } from '@/shared/lib/utils'
import { useRecibirRendicion, usePorCobrar, useRendiciones } from '@/features/cobros/hooks'
import { etiquetaEntrega, interpretarRecepcion, totalDeRendiciones } from '@/features/cobros/rendicion'
import type { CobroPorRendir, PedidoPorCobrar } from '@/features/cobros/types'
import CobrarPedidoModal from '@/features/cobros/components/CobrarPedidoModal'
import { codigoCorto } from '@/shared/lib/codigoPedido'

export default function CajeroCobrosAppScreen() {
  const user = useAuthStore((s) => s.user)
  const puedeCobrar = hasPermiso(user, 'pagos:cobrar')
  const puedeVerRendiciones = hasPermiso(user, 'pagos:rendiciones-ver')
  const puedeRecibir = hasPermiso(user, 'pagos:rendiciones')
  const porCobrar = usePorCobrar(puedeCobrar)
  const rendiciones = useRendiciones(puedeVerRendiciones)
  const [cobrando, setCobrando] = useState<PedidoPorCobrar | null>(null)

  const isFetching = porCobrar.isFetching || rendiciones.isFetching
  const isError = (puedeCobrar && porCobrar.isError) || (puedeVerRendiciones && rendiciones.isError)
  const isOffline = (puedeCobrar && isNetworkError(porCobrar.error)) || (puedeVerRendiciones && isNetworkError(rendiciones.error))
  const lastUpdatedAt = Math.max(porCobrar.dataUpdatedAt || 0, rendiciones.dataUpdatedAt || 0) || undefined

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && porCobrar.error) console.error('[cajero/cobros-app] por-cobrar', porCobrar.error)
  }, [porCobrar.error])
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && rendiciones.error) console.error('[cajero/cobros-app] rendiciones', rendiciones.error)
  }, [rendiciones.error])

  return (
    <CashierShell isFetching={isFetching} isError={isError} isOffline={isOffline} lastUpdatedAt={lastUpdatedAt}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader
          title="Cobros app"
          action={<button className="c-action-secondary" onClick={() => { porCobrar.refetch(); rendiciones.refetch() }}><RefreshCw size={16} /> Actualizar</button>}
        />

        {puedeCobrar && (
          <CashierCard style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 18px', borderBottom: '1px solid #DDCDB9' }}>
              <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Pedidos por cobrar en caja</h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#66584B' }}>Retiros y domicilios con transferencia pendiente de verificación.</p>
            </div>
            {porCobrar.isLoading ? <CashierLoadingState label="Consultando cobros pendientes..." />
              : porCobrar.isError ? <CashierErrorState title="No pudimos cargar los cobros" message="El servicio no está disponible en este momento. Intenta actualizar nuevamente." onRetry={() => porCobrar.refetch()} retryLabel="Volver a intentar" />
              : (porCobrar.data ?? []).length === 0 ? (
                <div style={{ padding: 28, textAlign: 'center' }}>
                  <div style={{ width: 56, height: 56, borderRadius: 18, background: 'rgba(40,115,75,.12)', color: '#28734B', display: 'inline-grid', placeItems: 'center', marginBottom: 12 }}>
                    <CheckCircle2 size={28} />
                  </div>
                  <div style={{ fontWeight: 800, color: '#211A14', fontSize: 16 }}>¡Todos los cobros al día!</div>
                  <div style={{ marginTop: 4, fontSize: 13, color: '#66584B' }}>No tienes pedidos pendientes de cobro en este momento.</div>
                </div>
              )
              : (
                <div className="table-scroll">
                  <table className="c-table">
                    <thead><tr><th>Pedido</th><th>Cliente</th><th>Entrega</th><th>Pago elegido</th><th>Total</th><th>Acción</th></tr></thead>
                    <tbody>
                      {(porCobrar.data ?? []).map((p) => (
                        <tr key={p.pedidoClienteId}>
                          <td style={{ fontWeight: 800, color: '#B0064F' }}>#{codigoCorto(p.codigo)}</td>
                          <td>{p.clienteNombre ?? '—'}</td>
                          <td style={{ color: '#66584B' }}>{etiquetaEntrega(p.metodoEntrega)}</td>
                          <td>{p.metodoPago === 'TRANSFERENCIA' ? 'Transferencia' : 'Efectivo'}</td>
                          <td style={{ fontWeight: 800 }}>{fmt(p.total)}</td>
                          <td><button className="c-action-primary" style={{ minHeight: 36, padding: '6px 12px' }} disabled={!!p.noCobradoAt || pasoElDia(p.creadoAt)} title={p.noCobradoAt || pasoElDia(p.creadoAt) ? MENSAJE_PASO_EL_DIA : undefined} onClick={() => setCobrando(p)}>Cobrar</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </CashierCard>
        )}

        {puedeVerRendiciones && (
          <CashierCard style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 18px', borderBottom: '1px solid #DDCDB9', display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Efectivo por recibir de repartidores</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#66584B' }}>Efectivo cobrado contra entrega pendiente de rendir al cajero.</p>
              </div>
              <div style={{ fontSize: 14, color: '#66584B' }}>Total por recibir: <strong style={{ color: '#191715' }}>{rendiciones.isError ? '—' : fmt(totalDeRendiciones(rendiciones.data ?? []))}</strong></div>
            </div>
            {rendiciones.isLoading ? <CashierLoadingState label="Consultando rendiciones..." />
              : rendiciones.isError ? <CashierErrorState title="No pudimos consultar las rendiciones" message="El servicio no está disponible en este momento. Intenta actualizar nuevamente." onRetry={() => rendiciones.refetch()} retryLabel="Volver a intentar" />
              : (rendiciones.data ?? []).length === 0 ? <CashierEmptyState title="No hay efectivo pendiente por recibir" description="Cuando un repartidor cobre contra entrega, aparecerá aquí." />
              : (
                <div style={{ display: 'grid', gap: 12, padding: 16 }}>
                  {(rendiciones.data ?? []).map((g) => (
                    <div key={g.cobradoPor} style={{ border: '1px solid #DDCDB9', borderRadius: 14, overflow: 'hidden', background: '#F3E9DB' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid #DDCDB9' }}>
                        <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 8, color: '#191715' }}><HandCoins size={16} color="#B45309" /> {g.cobradoPor}</span>
                        <strong style={{ color: '#191715' }}>{fmt(g.total)}</strong>
                      </div>
                      <div className="table-scroll">
                        <table className="c-table">
                          <thead><tr><th>Pedido</th><th>Monto</th><th>Hora</th><th>Acción</th></tr></thead>
                          <tbody>{g.cobros.map((c) => <FilaRendicion key={c.cobroId} cobro={c} puedeRecibir={puedeRecibir} />)}</tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </CashierCard>
        )}

        {!puedeCobrar && !puedeVerRendiciones && <CashierCard><CashierEmptyState title="Sin permisos de cobros" description="Tu usuario no tiene permisos para ver esta sección." /></CashierCard>}
      </div>

      {cobrando && <CobrarPedidoModal pedido={cobrando} onClose={() => setCobrando(null)} />}
    </CashierShell>
  )
}

function FilaRendicion({ cobro, puedeRecibir }: { cobro: CobroPorRendir; puedeRecibir: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [monto, setMonto] = useState('')
  const [motivo, setMotivo] = useState('')
  const recibir = useRecibirRendicion({ onRecibido: () => setAbierto(false) })
  const recepcion = interpretarRecepcion(monto, motivo, cobro.monto)

  const confirmar = () => {
    if (!recepcion.ok || recibir.isPending) return
    recibir.mutate({ cobroId: cobro.cobroId, payload: { montoRecibido: recepcion.montoRecibido, motivo: recepcion.difiere ? recepcion.motivo : undefined } })
  }

  return (
    <tr>
      <td style={{ fontWeight: 800, color: '#B0064F' }}>#{codigoCorto(cobro.codigo) || cobro.pedidoClienteId}</td>
      <td style={{ fontWeight: 700 }}>{fmt(cobro.monto)}</td>
      <td style={{ fontSize: 13, color: '#66584B' }}>{cobro.cobradoAt ? format(new Date(cobro.cobradoAt), 'dd/MM HH:mm', { locale: es }) : '—'}</td>
      <td>
        {puedeRecibir && !abierto && <button className="c-action-primary" style={{ minHeight: 34, padding: '6px 12px' }} onClick={() => setAbierto(true)}>Recibir</button>}
        {puedeRecibir && abierto && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="c-input" style={{ maxWidth: 110, minHeight: 36, padding: '6px 10px' }} inputMode="decimal" placeholder={String(cobro.monto)} value={monto} onChange={(e) => setMonto(e.target.value)} aria-label="Monto recibido" />
            {monto.trim() !== '' && !(recepcion.ok && !recepcion.difiere) && (
              <input className="c-input" style={{ maxWidth: 200, minHeight: 36, padding: '6px 10px' }} placeholder="Motivo de la diferencia" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} aria-label="Motivo de la diferencia" />
            )}
            <button className="c-action-primary" style={{ minHeight: 34, padding: '6px 12px' }} disabled={!recepcion.ok || recibir.isPending} onClick={confirmar}>Confirmar</button>
            <button className="c-action-secondary" style={{ minHeight: 34, padding: '6px 10px' }} onClick={() => setAbierto(false)}>Cancelar</button>
            {!recepcion.ok && <span role="alert" style={{ fontSize: 12, color: '#B83232' }}>{recepcion.error}</span>}
          </div>
        )}
      </td>
    </tr>
  )
}
