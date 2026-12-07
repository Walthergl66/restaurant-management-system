'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, RefreshCw, Search, ShoppingBag } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CashierShell } from '@/features/cajero'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { usePedidos } from '@/features/pedidos/hooks'
import type { EstadoPedido } from '@/features/pedidos/types'
import { ESTADO_PEDIDO, fmt, isNetworkError } from '@/shared/lib/utils'
import { useMesas } from '@/features/mesas'
import { etiquetaMesa } from '@/shared/lib/mesaCode'
import { codigoCorto } from '@/shared/lib/codigoPedido'

const ESTADOS: (EstadoPedido | 'TODOS')[] = ['TODOS', 'BORRADOR', 'CONFIRMADO', 'EN_PREPARACION', 'LISTO', 'ENTREGADO', 'ANULADO']

function canalLabel(p: { canal?: string | null; mesaId?: number | null }) {
  if (p.canal === 'DOMICILIO' || p.canal === 'DELIVERY') return { label: 'Domicilio', color: '#205DA2', bg: 'rgba(32,93,162,.12)' }
  if (p.canal === 'RETIRO' || p.canal === 'PARA_LLEVAR') return { label: 'Retiro', color: '#7542AA', bg: 'rgba(117,66,170,.12)' }
  return { label: p.mesaId != null ? 'Salón' : 'Salón', color: '#92400E', bg: 'rgba(245,167,25,.16)' }
}

export default function CajeroPedidosScreen() {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [filtro, setFiltro] = useState<EstadoPedido | 'TODOS'>('TODOS')
  const pedidosQuery = usePedidos()
  const { data: mesas = [] } = useMesas()
  const pedidos = pedidosQuery.data ?? []

  const filtered = pedidos.filter((p) => {
    const okEstado = filtro === 'TODOS' || p.estado === filtro
    const mesaTxt = p.mesaId != null ? etiquetaMesa(p.mesaId, mesas) : ''
    const q = search.trim().toLowerCase()
    const okSearch = !q || p.codigo.toLowerCase().includes(q) || mesaTxt.toLowerCase().includes(q)
    return okEstado && okSearch
  })

  return (
    <CashierShell isFetching={pedidosQuery.isFetching} isError={pedidosQuery.isError} isOffline={isNetworkError(pedidosQuery.error)} lastUpdatedAt={pedidosQuery.dataUpdatedAt || undefined}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader
          title="Pedidos"
          subtitle="Consulta pedidos, canales y estados para la atención en caja"
          action={<div style={{ display:'flex', gap:8, flexWrap:'wrap' }}><button className="c-action-primary" onClick={() => router.push('/cajero/pedidos/nuevo')}>+ Nuevo pedido</button><button className="c-action-secondary" onClick={() => pedidosQuery.refetch()}><RefreshCw size={16} /> Actualizar</button></div>}
        />

        <CashierCard style={{ padding: 16 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A7B6E' }} />
              <input className="c-input" style={{ paddingLeft: 36 }} placeholder="Buscar por código o mesa" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {ESTADOS.map((e) => (
                <button
                  key={e}
                  onClick={() => setFiltro(e)}
                  style={{
                    padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                    border: filtro === e ? '1px solid #E09A10' : '1px solid #DDCDB9',
                    background: filtro === e ? '#F5A719' : '#FFF9F0',
                    color: filtro === e ? '#191715' : '#66584B',
                  }}
                >
                  {e === 'TODOS' ? 'Todos' : ESTADO_PEDIDO[e]?.label ?? e}
                </button>
              ))}
            </div>
          </div>
        </CashierCard>

        <CashierCard style={{ overflow: 'hidden' }}>
          {pedidosQuery.isLoading ? (
            <CashierLoadingState label="Cargando pedidos..." />
          ) : pedidosQuery.isError ? (
            <CashierErrorState title="No pudimos cargar los pedidos" message="Intenta actualizar nuevamente." onRetry={() => pedidosQuery.refetch()} retryLabel="Volver a intentar" />
          ) : filtered.length === 0 ? (
            <CashierEmptyState icon={<ShoppingBag size={24} />} title="No hay pedidos para los filtros seleccionados" description="Ajusta la búsqueda o los filtros para ver otros resultados." />
          ) : (
            <div className="table-scroll">
              <table className="c-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Canal</th>
                    <th>Mesa / Destino</th>
                    <th>Ítems</th>
                    <th>Total</th>
                    <th>Estado</th>
                    <th>Hora</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => {
                    const canal = canalLabel(p)
                    return (
                      <tr key={p.codigo}>
                        <td style={{ fontWeight: 800, color: '#B0064F' }}>#{codigoCorto(p.codigo)}</td>
                        <td><span className="c-badge" style={{ background: canal.bg, color: canal.color }}>{canal.label}</span></td>
                        <td style={{ color: '#66584B' }}>{p.mesaId != null ? etiquetaMesa(p.mesaId, mesas) : '—'}</td>
                        <td style={{ color: '#66584B' }}>{p.lineas?.length ?? 0}</td>
                        <td style={{ fontWeight: 800 }}>{fmt(p.total)}</td>
                        <td><span className={`badge ${ESTADO_PEDIDO[p.estado]?.badge ?? ''}`}>{ESTADO_PEDIDO[p.estado]?.label ?? p.estado}</span></td>
                        <td style={{ fontSize: 13, color: '#66584B' }}>{p.createdAt ? format(new Date(p.createdAt), 'dd/MM HH:mm', { locale: es }) : '—'}</td>
                        <td>
                          <button className="c-action-secondary" style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => router.push(`/cajero/pedidos/${p.codigo}`)}>
                            <Eye size={15} /> Ver
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CashierCard>
      </div>
    </CashierShell>
  )
}
