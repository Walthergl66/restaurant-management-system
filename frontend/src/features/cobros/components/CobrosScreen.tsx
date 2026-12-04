'use client'
import { useState } from 'react'
import { HandCoins } from 'lucide-react'
import { hasPermiso, useAuthStore } from '@/features/auth'
import { errMsg, fmt } from '@/shared/lib/utils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { useRecibirRendicion, usePorCobrar, useRendiciones } from '../hooks'
import { etiquetaEntrega, interpretarRecepcion, totalDeRendiciones } from '../rendicion'
import type { CobroPorRendir, PedidoPorCobrar } from '../types'
import CobrarPedidoModal from './CobrarPedidoModal'
import { codigoCorto } from '@/shared/lib/codigoPedido'

/**
 * Cobros de los pedidos de la app. El cajero cobra en caja el retiro y verifica la transferencia de un domicilio, y
 * recibe el efectivo que los repartidores cobraron contra entrega. El mesero solo ve lo que se debe.
 */
export default function CobrosScreen() {
  const user = useAuthStore(s => s.user)
  const puedeCobrar = hasPermiso(user, 'pagos:cobrar')
  const puedeVerRendiciones = hasPermiso(user, 'pagos:rendiciones-ver')
  const puedeRecibir = hasPermiso(user, 'pagos:rendiciones')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800 }}>Cobros de la app</h1>
      {puedeCobrar && <PorCobrarPanel />}
      {puedeVerRendiciones && <RendicionesPanel puedeRecibir={puedeRecibir} />}
      {!puedeCobrar && !puedeVerRendiciones && (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>No tienes permiso para ver los cobros.</div>
      )}
    </div>
  )
}

function PorCobrarPanel() {
  const { data: pedidos = [], isLoading, isError, error } = usePorCobrar(true)
  const [cobrando, setCobrando] = useState<PedidoPorCobrar | null>(null)

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ fontSize: 16, fontWeight: 800 }}>Pedidos por cobrar en caja</h2>
      <p style={{ fontSize: 12, color: 'var(--muted)' }}>
        El retiro se paga aquí antes de entregarlo y la transferencia de un domicilio se verifica antes de enviarlo. El efectivo de
        un domicilio lo cobra el repartidor.
      </p>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {isLoading ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</p>
          : isError ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--error)' }}>{errMsg(error, 'No se pudieron cargar los pedidos')}</p>
          : pedidos.length === 0 ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>No hay pedidos por cobrar</p>
          : (
            <div className="table-scroll">
              <table className="tbl">
                <thead><tr>{['Pedido', 'Cliente', 'Entrega', 'Eligió pagar', 'Total', 'Acciones'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>
                  {pedidos.map(p => (
                    <tr key={p.pedidoClienteId}>
                      <td style={{ fontWeight: 700, color: 'var(--fuchsia)', fontSize: 12 }}>#{codigoCorto(p.codigo)}</td>
                      <td>{p.clienteNombre ?? '—'}</td>
                      <td style={{ fontSize: 12, color: 'var(--muted)' }}>{etiquetaEntrega(p.metodoEntrega)}</td>
                      <td style={{ fontSize: 12 }}>{p.metodoPago === 'TRANSFERENCIA' ? 'Transferencia' : 'Efectivo'}</td>
                      <td style={{ fontWeight: 700 }}>{fmt(p.total)}</td>
                      <td><button className="btn-yellow" style={{ padding: '6px 12px' }} onClick={() => setCobrando(p)}>Cobrar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      {cobrando && <CobrarPedidoModal pedido={cobrando} onClose={() => setCobrando(null)} />}
    </section>
  )
}

function RendicionesPanel({ puedeRecibir }: { puedeRecibir: boolean }) {
  const { data: grupos = [], isLoading, isError, error } = useRendiciones(true)

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <h2 style={{ fontSize: 16, fontWeight: 800 }}>Efectivo por rendir de los repartidores</h2>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Total por recibir: <strong style={{ color: 'var(--yellow)' }}>{fmt(totalDeRendiciones(grupos))}</strong></span>
      </div>
      <p style={{ fontSize: 12, color: 'var(--muted)' }}>
        Lo que cada repartidor cobró contra entrega. Se marca pagado cuando el cajero recibe el dinero, y entonces entra a la caja.
        {!puedeRecibir && ' Tu usuario solo puede consultarlo.'}
      </p>
      {isLoading ? <p style={{ padding: 24, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</p>
        : isError ? <p style={{ padding: 24, textAlign: 'center', color: 'var(--error)' }}>{errMsg(error, 'No se pudo cargar el efectivo por rendir')}</p>
        : grupos.length === 0 ? <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Ningún repartidor debe efectivo</div>
        : grupos.map(g => (
          <div key={g.cobradoPor} className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}><HandCoins size={16} /> {g.cobradoPor}</span>
              <strong style={{ color: 'var(--yellow)' }}>{fmt(g.total)}</strong>
            </div>
            <div className="table-scroll">
              <table className="tbl">
                <thead><tr>{['Pedido', 'Cobrado', 'Hora', 'Acciones'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{g.cobros.map(c => <FilaRendicion key={c.cobroId} cobro={c} puedeRecibir={puedeRecibir} />)}</tbody>
              </table>
            </div>
          </div>
        ))}
    </section>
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
      <td style={{ fontWeight: 700, color: 'var(--fuchsia)', fontSize: 12 }}>#{codigoCorto(cobro.codigo) || cobro.pedidoClienteId}</td>
      <td style={{ fontWeight: 700 }}>{fmt(cobro.monto)}</td>
      <td style={{ fontSize: 11, color: 'var(--muted)' }}>{cobro.cobradoAt ? format(new Date(cobro.cobradoAt), 'dd/MM HH:mm', { locale: es }) : '—'}</td>
      <td>
        {puedeRecibir && !abierto && <button className="btn-yellow" style={{ padding: '6px 12px' }} onClick={() => setAbierto(true)}>Recibir</button>}
        {puedeRecibir && abierto && (
          <div className="inline-control" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input" style={{ maxWidth: 110 }} inputMode="decimal" placeholder={String(cobro.monto)} value={monto} onChange={e => setMonto(e.target.value)} aria-label="Monto recibido" />
            {monto.trim() !== '' && recepcion.ok && recepcion.difiere === false ? null : monto.trim() !== '' && (
              <input className="input" style={{ maxWidth: 200 }} placeholder="Motivo de la diferencia" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={200} aria-label="Motivo de la diferencia" />
            )}
            <button className="btn-fuchsia" disabled={!recepcion.ok || recibir.isPending} onClick={confirmar}>Confirmar</button>
            <button className="btn-ghost" style={{ padding: '6px 10px' }} onClick={() => setAbierto(false)}>Cancelar</button>
            {!recepcion.ok && <span role="alert" style={{ fontSize: 12, color: 'var(--error)' }}>{recepcion.error}</span>}
          </div>
        )}
      </td>
    </tr>
  )
}
