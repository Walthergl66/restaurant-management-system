'use client'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { fmt, ESTADO_PEDIDO } from '@/shared/lib/utils'
import { usePedido, usePedidoApp } from '../hooks'
import { origenPedido } from '../presentacion'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import axios from 'axios'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'
import { useMesas } from '@/features/mesas'
import { codigoCorto } from '@/shared/lib/codigoPedido'

export default function PedidoDetalle({ deApp = false }: { deApp?: boolean }) {
  const { codigo } = useParams<{ codigo: string }>()
  const router = useRouter()

  const pedidoSalon = usePedido(deApp ? undefined : codigo)
  const pedidoApp = usePedidoApp(deApp ? codigo : undefined)
  const pedidoQuery = deApp ? pedidoApp : pedidoSalon
  const { data: mesas = [] } = useMesas()
  const { data: pedido } = pedidoQuery

  if (axios.isAxiosError(pedidoQuery.error) && pedidoQuery.error.response?.status === 404) {
    return <div className="card"><p>Pedido no encontrado</p><button className="btn-ghost" onClick={() => router.push('/pedidos')}>Volver a pedidos</button></div>
  }
  if (hasQueryIssue([pedidoQuery])) return <QueryBoundary queries={[pedidoQuery]} label="el pedido" />
  if (!pedido) return <p style={{ color:'var(--dim)', padding:32 }}>Pedido no encontrado</p>

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:16, maxWidth:700 }}>
      <button onClick={() => router.push('/pedidos')} style={{ display:'flex', alignItems:'center', gap:6, fontSize:13, color:'var(--muted)', background:'none', border:'none', cursor:'pointer', width:'fit-content' }}>
        <ArrowLeft size={15}/> Volver
      </button>

      {/* cabecera */}
      <div className="card">
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:12 }}>
          <div>
            <p style={{ fontSize:11, color:'var(--muted)', textTransform:'uppercase', letterSpacing:1 }}>Código</p>
            <h1 style={{ fontSize:26, fontWeight:900, color:'var(--fuchsia)', marginTop:2 }}>#{codigoCorto(pedido.codigo)}</h1>
            <p style={{ fontSize:13, color:'var(--muted)', marginTop:4 }}>
              Origen: <span style={{ color:'var(--text)', fontWeight:600 }}>{origenPedido(pedido, mesas)}</span>
              {pedido.notas && <> · <span style={{ color:'var(--text)', fontWeight:600 }}>{pedido.notas}</span></>}
            </p>
            {pedido.createdAt && (
              <p style={{ fontSize:12, color:'var(--dim)', marginTop:2 }}>
                {format(new Date(pedido.createdAt), "EEEE d 'de' MMMM · HH:mm", { locale: es })}
              </p>
            )}
          </div>
          <span className={`badge ${ESTADO_PEDIDO[pedido.estado]?.badge ?? ''}`} style={{ padding:'6px 14px', fontSize:12 }}>
            {ESTADO_PEDIDO[pedido.estado]?.label ?? pedido.estado}
          </span>
        </div>
      </div>

      {/* líneas */}
      <div className="card">
        <h2 style={{ fontWeight:700, fontSize:15, marginBottom:14 }}>Ítems</h2>
        {!pedido.lineas?.length
          ? <p style={{ color:'var(--dim)', fontSize:13 }}>Sin ítems</p>
          : <>
              {pedido.lineas.map(l => (
                <div key={l.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'11px 0', borderBottom:'1px solid var(--border)' }}>
                  <div>
                    <p style={{ fontSize:14, fontWeight:600 }}>{l.nombreProducto}</p>
                    {!!l.extras?.length && (
                      <p style={{ fontSize:12, color:'var(--muted)', marginTop:2 }}>
                        Extras: {l.extras.map(e => e.nombre).join(', ')}
                      </p>
                    )}
                    {!!l.ingredientesRemovidos?.length && (
                      <p style={{ fontSize:12, color:'var(--muted)', marginTop:2 }}>
                        Sin: {l.ingredientesRemovidos.join(', ')}
                      </p>
                    )}
                    {l.observaciones && <p style={{ fontSize:12, color:'var(--muted)', marginTop:2 }}>{l.observaciones}</p>}
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <p style={{ fontSize:12, color:'var(--muted)' }}>{l.cantidad} × {fmt(l.precioUnitario)}</p>
                    <p style={{ fontSize:14, fontWeight:700, color:'var(--yellow)' }}>{fmt(l.subtotal)}</p>
                  </div>
                </div>
              ))}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', paddingTop:14, marginTop:4 }}>
                <span style={{ fontWeight:700, fontSize:15 }}>Total</span>
                <span style={{ fontSize:26, fontWeight:900, color:'var(--yellow)' }}>{fmt(pedido.total)}</span>
              </div>
            </>
        }
      </div>
    </div>
  )
}
