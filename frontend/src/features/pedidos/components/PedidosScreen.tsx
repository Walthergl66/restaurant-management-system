'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, RefreshCw } from 'lucide-react'
import { fmt, ESTADO_PEDIDO } from '@/shared/lib/utils'
import { usePedidosMonitor } from '../hooks'
import { origenPedido, rutaPedido } from '../presentacion'
import type { EstadoPedidoMonitor } from '../types'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'
import { useMesas } from '@/features/mesas'
import { codigoCorto } from '@/shared/lib/codigoPedido'

const ESTADOS: (EstadoPedidoMonitor | 'TODOS')[] = ['TODOS','BORRADOR','CONFIRMADO','EN_PREPARACION','LISTO','ENVIADO','ENTREGADO','ANULADO']

export default function PedidosScreen() {
  const router = useRouter()
  const [search, setSearch]   = useState('')
  const [filtro, setFiltro]   = useState<EstadoPedidoMonitor | 'TODOS'>('TODOS')

  const pedidosQuery = usePedidosMonitor()
  const { data: mesas = [] } = useMesas()
  const { data: pedidos = [], isLoading, refetch } = pedidosQuery

  if (hasQueryIssue([pedidosQuery])) return <div className="page-stack"><h1>Pedidos</h1><QueryBoundary queries={[pedidosQuery]} label="los pedidos" /></div>

  const filtered = pedidos.filter(p => {
    const okEstado = filtro === 'TODOS' || p.estado === filtro
    const okSearch = !search
      || p.codigo.toLowerCase().includes(search.toLowerCase())
      || origenPedido(p, mesas).toLowerCase().includes(search.toLowerCase())
    return okEstado && okSearch
  })

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
      {/* header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 }}>
        <h1 style={{ fontSize:20, fontWeight:800 }}>Pedidos</h1>
        <div style={{ display:'flex', gap:8 }}>
          <button className="btn-ghost" onClick={() => refetch()} aria-label="Actualizar pedidos"><RefreshCw size={15}/></button>
        </div>
      </div>

      {/* filters */}
      <div style={{ display:'flex', flexWrap:'wrap', gap:8 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, background:'var(--surface)', border:'1px solid var(--border)', borderRadius:12, padding:'8px 14px', flex:1, minWidth:220 }}>
          <Search size={15} color="var(--muted)"/>
          <input
            className="input"
            style={{ border:'none', background:'none', padding:0, flex:1 }}
            placeholder="Buscar código, mesa u origen…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
          {ESTADOS.map(e => (
            <button
              key={e}
              onClick={() => setFiltro(e)}
              style={{
                padding:'8px 14px', borderRadius:10, fontSize:12, fontWeight:600, cursor:'pointer', border:'none',
                background: filtro === e ? 'var(--yellow)' : 'var(--surface)',
                color: filtro === e ? '#000' : 'var(--muted)',
                outline: filtro !== e ? '1px solid var(--border)' : 'none',
              }}
            >
              {e === 'TODOS' ? 'Todos' : ESTADO_PEDIDO[e]?.label ?? e}
            </button>
          ))}
        </div>
      </div>

      {/* table */}
      <div className="card" style={{ padding:0, overflow:'hidden' }}>
        {isLoading
          ? <p style={{ padding:32, textAlign:'center', color:'var(--dim)' }}>Cargando…</p>
          : filtered.length === 0
            ? <p style={{ padding:32, textAlign:'center', color:'var(--dim)' }}>Sin pedidos</p>
            : (
              <div className="table-scroll"><table className="tbl">
                <thead>
                  <tr>
                    {['Código','Origen','Ítems','Total','Estado','Creado'].map(h => <th key={h}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => (
                    <tr key={rutaPedido(p)} style={{ cursor:'pointer' }} onClick={() => router.push(rutaPedido(p))}>
                      <td style={{ fontWeight:700, color:'var(--fuchsia)' }}>#{codigoCorto(p.codigo)}</td>
                      <td style={{ color:'var(--muted)' }}>{origenPedido(p, mesas)}</td>
                      <td style={{ color:'var(--muted)' }}>{p.lineas?.length ?? 0}</td>
                      <td style={{ fontWeight:700, color:'var(--yellow)' }}>{fmt(p.total)}</td>
                      <td>
                        {p.completadoAt
                          ? <span className="badge badge-entregado">Completado</span>
                          : <span className={`badge ${ESTADO_PEDIDO[p.estado]?.badge ?? ''}`}>{ESTADO_PEDIDO[p.estado]?.label ?? p.estado}</span>}
                      </td>
                      <td style={{ fontSize:12, color:'var(--muted)' }}>{p.createdAt ? format(new Date(p.createdAt),'dd/MM/yy HH:mm',{locale:es}) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )
        }
      </div>

    </div>
  )
}
