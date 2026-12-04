'use client'
import Link from 'next/link'
import { RefreshCw, Printer, ChefHat } from 'lucide-react'
import { hasPermiso, useAuthStore } from '@/features/auth'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'
import { useComandas, useReimprimir } from '../hooks'
import { etiquetaOrigen } from '../origen'
import { avisoImpresion } from '../impresion'
import type { ComandaEstado, ComandaResponse } from '../types'

const COLS: { estado: ComandaEstado; label: string; color: string; bg: string }[] = [
  { estado: 'PENDIENTE',      label: 'Pendientes', color: '#F5A623', bg: 'rgba(245,166,35,.07)'  },
  { estado: 'EN_PREPARACION', label: 'Preparando', color: '#E91E8C', bg: 'rgba(233,30,140,.07)' },
  { estado: 'LISTO',          label: 'Listos',     color: '#22c55e', bg: 'rgba(34,197,94,.07)'   },
]

/**
 * Monitor administrativo de comandas. La operación de cocina se realiza en /cocina;
 * este monitor permite supervisar estados, revisar detalles y reimprimir con permiso.
 */
export default function ComandasScreen() {
  const user = useAuthStore(state => state.user)
  const puedeReimprimir = hasPermiso(user, 'comandas:reenviar')
  const puedeAbrirCocina = user?.rol === 'ADMIN' || user?.rol === 'COCINA'
  const comandasQuery = useComandas()
  const { data: comandas = [], isLoading, refetch } = comandasQuery
  const reimprimir = useReimprimir()
  const sinImprimir = comandas.filter(c => c.impresion === 'FALLIDO').length

  if (hasQueryIssue([comandasQuery])) return <div className="page-stack"><h1>Comandas</h1><QueryBoundary queries={[comandasQuery]} label="las comandas" /></div>

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 }}>
        <div>
          <h1 style={{ fontSize:20, fontWeight:800 }}>Comandas</h1>
          <p style={{ color:'var(--muted)', fontSize:12, marginTop:4 }}>Monitor administrativo de preparación. La operación de cocina se gestiona en el entorno web de cocina o la app móvil, según el rol.</p>
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          {puedeAbrirCocina && <Link href="/cocina" className="btn-ghost"><ChefHat size={15}/> Abrir cocina</Link>}
          {sinImprimir > 0 && (
            <span role="alert" style={{ color:'var(--error)', fontSize:13, fontWeight:700 }}>
              {sinImprimir === 1 ? '1 comanda sin imprimir' : `${sinImprimir} comandas sin imprimir`}
            </span>
          )}
          <button className="btn-ghost" onClick={() => refetch()}><RefreshCw size={15}/> Actualizar</button>
        </div>
      </div>

      <div className="kitchen-kpis">
        {COLS.map(c => (
          <div key={c.estado} className="card" data-state={c.estado} style={{ textAlign:'center' }}>
            <p style={{ fontSize:30, fontWeight:900, color:c.color }}>{comandas.filter(x => x.estado === c.estado).length}</p>
            <p style={{ fontSize:12, color:'var(--muted)', marginTop:2 }}>{c.label}</p>
          </div>
        ))}
      </div>

      {isLoading
        ? <p style={{ color:'var(--dim)', textAlign:'center', padding:32 }}>Cargando…</p>
        : (
          <div className="kitchen-board">
            {COLS.map(col => {
              const items = comandas.filter(c => c.estado === col.estado)
              return (
                <div key={col.estado} className="kitchen-column" data-state={col.estado} style={{ background:col.bg, border:`1px solid ${col.color}33`, borderRadius:16, padding:16, minHeight:200 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:14 }}>
                    <span className="kitchen-column-dot" style={{ width:10, height:10, borderRadius:'50%', background:col.color }}/>
                    <h2 style={{ fontWeight:700, fontSize:14, color:col.color }}>{col.label}</h2>
                    <span className="kitchen-column-count" style={{ marginLeft:'auto', fontSize:11, fontWeight:700, background:`${col.color}22`, color:col.color, borderRadius:20, padding:'2px 8px' }}>{items.length}</span>
                  </div>

                  {items.length === 0
                    ? <p style={{ fontSize:12, color:'var(--dim)', textAlign:'center', padding:'24px 0' }}>Sin comandas</p>
                    : items.map(cmd => <ComandaTarjeta key={cmd.id} comanda={cmd} puedeReimprimir={puedeReimprimir} onReimprimir={() => reimprimir.mutate(cmd.id)} />)
                  }
                </div>
              )
            })}
          </div>
        )
      }
    </div>
  )
}

function ComandaTarjeta({ comanda, puedeReimprimir, onReimprimir }: { comanda: ComandaResponse; puedeReimprimir: boolean; onReimprimir: () => void }) {
  const esCancelacion = comanda.tipo === 'CANCELACION'
  const aviso = avisoImpresion(comanda)
  return (
    <div style={{ background:'var(--surface)', border: esCancelacion ? '2px solid var(--error)' : '1px solid var(--border)', borderRadius:12, padding:14, marginBottom:10 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:6 }}>
        <span style={{ fontSize:13, fontWeight:700, color:'var(--fuchsia)' }}>#{comanda.numeroComanda} · {etiquetaOrigen(comanda)}</span>
        {esCancelacion && <span className="badge badge-cancelado">Cancelación</span>}
      </div>
      {aviso && (
        <p style={{ fontSize:11, fontWeight:700, marginBottom:8, color: aviso.critico ? 'var(--error)' : 'var(--muted)' }}>{aviso.texto}</p>
      )}
      <p style={{ fontSize:11, color:'var(--muted)', marginBottom:8 }}>{comanda.areaNombre} · pedido {comanda.pedidoCodigo}</p>
      <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:puedeReimprimir ? 10 : 0 }}>
        {comanda.lineas.map((item, i) => (
          <div key={i} style={{ display:'flex', flexDirection:'column', gap:3, fontSize:12 }}>
            <span style={esCancelacion ? { textDecoration:'line-through', color:'var(--error)' } : undefined}><strong>{item.cantidad}×</strong> {item.nombreProducto}</span>
            {item.extras && <span style={{ color:'var(--muted)', fontSize:11 }}>Extras: {item.extras}</span>}
            {item.ingredientes && <strong style={{ color:'var(--yellow)', fontSize:12 }}>Sin: {item.ingredientes}</strong>}
            {item.observaciones && <span style={{ color:'var(--muted)', fontSize:11 }}>{item.observaciones}</span>}
          </div>
        ))}
      </div>
      {puedeReimprimir && (
        <button className="btn-ghost" style={{ padding:'6px 8px', fontSize:11 }} onClick={onReimprimir} title="Reimprimir comanda">
          <Printer size={12}/> Reimprimir
        </button>
      )}
    </div>
  )
}
