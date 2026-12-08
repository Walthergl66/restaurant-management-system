'use client'
import FiltroLista from '@/shared/ui/FiltroLista'
import { useMemo, useState } from 'react'
import { useAuthStore, hasPermiso } from '@/features/auth'
import { codigoCorto } from '@/shared/lib/codigoPedido'
import {
  useAsignar,
  useAsignarLote,
  usePedidosPendientes,
  useRepartidoresHabilitados,
} from '../hooks'

export default function PendientesPanel() {
  const user = useAuthStore(s => s.user)
  const puedeGestionar = hasPermiso(user, 'delivery:asignaciones-gestionar')

  const { data: pedidos = [], isLoading, isError } = usePedidosPendientes()
  const { data: habilitados = [] } = useRepartidoresHabilitados()
  const asignar = useAsignar()
  const asignarLote = useAsignarLote()

  const [seleccion, setSeleccion] = useState<number[]>([])
  const [repartidorId, setRepartidorId] = useState<number | ''>('')

  const idsDisponibles = useMemo(() => pedidos.map(p => p.pedidoClienteId), [pedidos])
  const todosSeleccionados = seleccion.length > 0 && seleccion.length === idsDisponibles.length

  const toggle = (id: number) =>
    setSeleccion(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]))

  const toggleTodos = () =>
    setSeleccion(todosSeleccionados ? [] : idsDisponibles)

  const asignarUno = (pedidoClienteId: number) => {
    if (repartidorId === '') return
    asignar.mutate({ pedidoClienteId, repartidorId })
  }

  const asignarVarios = () => {
    if (repartidorId === '' || seleccion.length === 0) return
    asignarLote.mutate(
      { pedidoClienteIds: seleccion, repartidorId },
      { onSuccess: () => setSeleccion([]) },
    )
  }

  const sinRepartidor = repartidorId === ''

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <h2 className="section-title">En la bolsa de repartidores</h2>

      {puedeGestionar && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginLeft: 'auto' }}>
          <button
            className="btn-fuchsia"
            onClick={asignarVarios}
            disabled={sinRepartidor || seleccion.length === 0 || asignarLote.isPending}
          >
            Asignar varios ({seleccion.length})
          </button>
          <FiltroLista
            valor={repartidorId === '' ? 'TODOS' : String(repartidorId)}
            onChange={v => setRepartidorId(v === 'TODOS' ? '' : Number(v))}
            etiquetaTodos="Elegir repartidor"
            ariaLabel="Repartidor para asignar"
            grupos={[{ titulo: 'Repartidores habilitados', opciones: habilitados.map(r => ({ valor: String(r.id), etiqueta: `Repartidor #${r.id} (usuario ${r.usuarioId})` })) }]}
          />
        </div>
      )}
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {isLoading ? (
          <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</p>
        ) : isError ? (
          <p style={{ padding: 32, textAlign: 'center', color: 'var(--error)' }}>No se pudieron cargar los pedidos</p>
        ) : pedidos.length === 0 ? (
          <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Sin pedidos listos para asignar</p>
        ) : (
          <div className="table-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  {puedeGestionar && (
                    <th style={{ width: 36 }}>
                      <input type="checkbox" checked={todosSeleccionados} onChange={toggleTodos} aria-label="Seleccionar todos" />
                    </th>
                  )}
                  {['Pedido', 'Cliente', 'Dirección', 'Teléfono'].map(h => <th key={h}>{h}</th>)}
                  {puedeGestionar && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {pedidos.map(p => (
                  <tr key={p.pedidoClienteId} className={seleccion.includes(p.pedidoClienteId) ? 'fila-marcada' : undefined}>
                    {puedeGestionar && (
                      <td>
                        <input
                          type="checkbox"
                          checked={seleccion.includes(p.pedidoClienteId)}
                          onChange={() => toggle(p.pedidoClienteId)}
                          aria-label={`Seleccionar pedido ${p.codigo ?? p.pedidoClienteId}`}
                        />
                      </td>
                    )}
                    <td style={{ fontWeight: 700, color: 'var(--fuchsia)', fontSize: 12 }}>#{codigoCorto(p.codigo) || p.pedidoClienteId}</td>
                    <td style={{ fontWeight: 600 }}>{p.clienteNombre ?? '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--muted)', maxWidth: 220 }}>{p.direccion ?? '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--muted)' }}>{p.telefono ?? '—'}</td>
                    {puedeGestionar && (
                      <td>
                        <button
                          className="btn-ghost"
                          style={{ padding: '6px 12px' }}
                          onClick={() => asignarUno(p.pedidoClienteId)}
                          disabled={sinRepartidor || asignar.isPending}
                          title={sinRepartidor ? 'Elige un repartidor' : 'Asignar'}
                        >
                          Asignar
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
