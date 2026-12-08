'use client'
import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts'
import { fmt } from '@/shared/lib/utils'
import { useReporteVentas, useResumenFinanzas, useVentasDias, useVentaDia } from '../hooks'
import { format, subDays } from 'date-fns'
import { es } from 'date-fns/locale'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'

const COLORS = ['#F5A623','#E91E8C','#22c55e','#3b82f6','#8b5cf6','#f97316']

export default function ReportesScreen() {
  const today = new Date()
  const [desde, setDesde] = useState(format(subDays(today,6),'yyyy-MM-dd'))
  const [hasta, setHasta] = useState(format(today,'yyyy-MM-dd'))

  const [diaSel, setDiaSel] = useState<string | null>(null)
  const ventasQuery = useReporteVentas({ desde, hasta })
  const finanzasQuery = useResumenFinanzas({ desde, hasta })
  const ventasDiasQuery = useVentasDias(desde, hasta)
  const detalleQuery = useVentaDia(diaSel)
  const ventasDias = ventasDiasQuery.data ?? []
  const detalle = detalleQuery.data
  const { data: rep } = ventasQuery
  const { data: fin } = finanzasQuery
  const finanzasDisponibles = !hasQueryIssue([finanzasQuery])

  const ticketPromedio = rep && rep.numeroVentas > 0 ? rep.total / rep.numeroVentas : 0

  // Al cambiar el rango se cierra el día elegido: podría quedar fuera del nuevo rango.
  const cambiarRango = (nuevoDesde: string, nuevoHasta: string) => {
    setDesde(nuevoDesde)
    setHasta(nuevoHasta)
    setDiaSel(null)
  }

  const RANGOS = [{ label:'Hoy',d:0 },{ label:'7 días',d:6 },{ label:'30 días',d:29 }]

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 }}>
        <h1 style={{ fontSize:20, fontWeight:800 }}>Reportes</h1>
        <div style={{ display:'flex', gap:6, flexWrap:'wrap', alignItems:'center' }}>
          {RANGOS.map(({ label, d }) => (
            <button
              key={label}
              onClick={() => cambiarRango(format(subDays(today,d),'yyyy-MM-dd'), format(today,'yyyy-MM-dd'))}
              style={{ padding:'7px 14px', borderRadius:10, fontSize:12, fontWeight:600, cursor:'pointer', border:'none',
                background: desde===format(subDays(today,d),'yyyy-MM-dd') && hasta===format(today,'yyyy-MM-dd') ? 'var(--yellow)' : 'var(--surface)',
                color:      desde===format(subDays(today,d),'yyyy-MM-dd') && hasta===format(today,'yyyy-MM-dd') ? '#000' : 'var(--muted)',
                outline: !(desde===format(subDays(today,d),'yyyy-MM-dd') && hasta===format(today,'yyyy-MM-dd')) ? '1px solid var(--border)' : 'none',
              }}
            >{label}</button>
          ))}
          <input type="date" value={desde} onChange={e => cambiarRango(e.target.value, hasta)} className="input" style={{ width:140, padding:'7px 10px', fontSize:12 }}/>
          <span className="section-hint">a</span>
          <input type="date" value={hasta} onChange={e => cambiarRango(desde, e.target.value)} className="input" style={{ width:140, padding:'7px 10px', fontSize:12 }}/>
        </div>
      </div>

      {(ventasQuery.isError || finanzasQuery.isError) && <p role="status" style={{ color: 'var(--muted)', fontSize: 13 }}>
        El reporte está incompleto. Solo se muestran los datos que se pudieron consultar.
      </p>}
            {/* ventas por día (pedidos completados) */}
            <QueryBoundary queries={[ventasDiasQuery]} label="las ventas por día">
              <div className="card" style={{ padding:0, overflow:'hidden' }}>
                <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border)' }}>
                  <h2 style={{ fontWeight:700, fontSize:15 }}>Ventas por día</h2>
                  <p className="section-hint">Pedidos completados (cobrados y entregados). Selecciona un día para ver sus pedidos.</p>
                </div>
                {ventasDias.length === 0
                  ? <p style={{ padding:20, fontSize:13, color:'var(--dim)' }}>Sin ventas en el período</p>
                  : (
                    <table className="tbl">
                      <thead><tr>{['Fecha','Total','Mesa','App','Pedidos'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                      <tbody>
                        {ventasDias.map(d => (
                          <tr key={d.fecha} style={{ cursor:'pointer', background: diaSel===d.fecha ? 'var(--surface)' : undefined }}
                              onClick={() => setDiaSel(diaSel===d.fecha ? null : d.fecha)}>
                            <td style={{ fontWeight:600 }}>
                              <button
                                type="button"
                                aria-expanded={diaSel===d.fecha}
                                onClick={e => { e.stopPropagation(); setDiaSel(diaSel===d.fecha ? null : d.fecha) }}
                                style={{ background:'none', border:'none', padding:0, font:'inherit', color:'inherit', cursor:'pointer', textDecoration:'underline' }}
                              >{format(new Date(`${d.fecha}T00:00:00`),'dd/MM/yyyy',{locale:es})}</button>
                            </td>
                            <td style={{ color:'var(--yellow)', fontWeight:700 }}>{fmt(d.total)}</td>
                            <td style={{ color:'var(--muted)' }}>{fmt(d.totalMesa)}</td>
                            <td style={{ color:'var(--muted)' }}>{fmt(d.totalApp)}</td>
                            <td style={{ color:'var(--muted)' }}>{d.numeroPedidos}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                }
                {diaSel && (
                  <div style={{ padding:'14px 20px', borderTop:'1px solid var(--border)' }}>
                    <h3 className="section-title" style={{ marginBottom:8 }}>Pedidos del {format(new Date(`${diaSel}T00:00:00`),'dd/MM/yyyy',{locale:es})}</h3>
                    {detalleQuery.isLoading
                      ? <p className="section-hint">Cargando…</p>
                      : detalleQuery.isError || !detalle
                        ? <p role="status" className="section-hint">No se pudo cargar el detalle del día.</p>
                        : (
                          <table className="tbl">
                            <thead><tr>{['Origen','Pedido','Monto','Completado'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                            <tbody>
                              {detalle.pedidos.map(p => (
                                <tr key={`${p.origen}-${p.codigo}`}>
                                  <td style={{ color:'var(--muted)' }}>{p.origen === 'MESA' ? 'Mesa' : 'App'}</td>
                                  <td style={{ fontWeight:700, color:'var(--fuchsia)' }}>#{p.codigo}</td>
                                  <td style={{ color:'var(--yellow)', fontWeight:700 }}>{fmt(p.monto)}</td>
                                  <td style={{ color:'var(--muted)' }}>{format(new Date(p.completadoAt),'HH:mm',{locale:es})}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                  </div>
                )}
              </div>
            </QueryBoundary>

      <QueryBoundary queries={[ventasQuery]} label="las ventas del período">
            {/* kpis */}
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(170px,1fr))', gap:12 }}>
              {[
                { label:'Cobrado',   value: fmt(rep?.total),                 color:'var(--yellow)'  },
                { label:'Total pedidos',  value: String(rep?.numeroVentas??0),     color:'var(--fuchsia)' },
                { label:'Ticket promedio',value: fmt(ticketPromedio),              color:'var(--yellow)'  },
                { label:'Resultado neto', value: finanzasDisponibles ? fmt(fin?.resultado) : '—', color:finanzasDisponibles ? (fin?.resultado??0)>=0?'var(--success)':'var(--error)' : 'var(--muted)' },
              ].map(k => (
                <div key={k.label} className="card">
                  <p style={{ fontSize:11, color:'var(--muted)', marginBottom:4 }}>{k.label}</p>
                  <p style={{ fontSize:22, fontWeight:900, color:k.color }}>{k.value}</p>
                </div>
              ))}
            </div>

            {/* charts */}
            <div className="reports-charts-grid">
              <div className="card">
                <h2 style={{ fontWeight:700, fontSize:15, marginBottom:14 }}>Cobrado por día</h2>
                {!rep?.porDia?.length
                  ? <p style={{ fontSize:13, color:'var(--dim)' }}>Sin datos</p>
                  : (
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={rep.porDia} barSize={22} margin={{ top:4,right:4,bottom:0,left:-20 }}>
                        <XAxis dataKey="fecha" tickFormatter={v => format(new Date(String(v).length > 10 ? v : v + 'T00:00:00'),'dd/MM',{locale:es})} tick={{ fill:'var(--muted)',fontSize:11 }} axisLine={false} tickLine={false}/>
                        <YAxis tick={{ fill:'var(--muted)',fontSize:11 }} axisLine={false} tickLine={false}/>
                        <Tooltip contentStyle={{ background:'#1a1a1a',border:'1px solid #2a2a2a',borderRadius:8,color:'#fff',fontSize:12 }} formatter={(v) => [fmt(Number(v)),'Ventas']}/>
                        <Bar dataKey="total" radius={[5,5,0,0]}>
                          {rep.porDia.map((_,i) => <Cell key={i} fill={i%2===0?'var(--yellow)':'var(--fuchsia)'}/>)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )
                }
              </div>

              <div className="card">
                <h2 style={{ fontWeight:700, fontSize:15, marginBottom:14 }}>Por método</h2>
                {!rep?.porMetodo?.length
                  ? <p style={{ fontSize:13, color:'var(--dim)' }}>Sin datos</p>
                  : (
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie data={rep.porMetodo.map(m => ({ name:m.metodo, value:m.total }))} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" paddingAngle={3}>
                          {rep.porMetodo.map((_,i) => <Cell key={i} fill={COLORS[i%COLORS.length]}/>)}
                        </Pie>
                        <Tooltip contentStyle={{ background:'#1a1a1a',border:'1px solid #2a2a2a',borderRadius:8,color:'#fff',fontSize:12 }} formatter={(v) => [fmt(Number(v))]}/>
                        <Legend wrapperStyle={{ fontSize:11, color:'var(--muted)' }}/>
                      </PieChart>
                    </ResponsiveContainer>
                  )
                }
              </div>
            </div>

            {/* top productos */}
            <div className="card" style={{ padding:0, overflow:'hidden' }}>
              <div style={{ padding:'14px 20px', borderBottom:'1px solid var(--border)' }}>
                <h2 style={{ fontWeight:700, fontSize:15 }}>Top productos del período</h2>
              </div>
              {!rep?.porProducto?.length
                ? <p style={{ padding:20, fontSize:13, color:'var(--dim)' }}>Sin datos</p>
                : (
                  <table className="tbl">
                    <thead><tr>{['#','Producto','Unidades','Total'].map(h => <th key={h}>{h}</th>)}</tr></thead>
                    <tbody>
                      {rep.porProducto.map((p,i) => (
                        <tr key={i}>
                          <td style={{ fontWeight:800, fontSize:12, color:i<3?'var(--yellow)':'var(--muted)' }}>{String(i+1).padStart(2,'0')}</td>
                          <td style={{ fontWeight:600 }}>{p.nombre}</td>
                          <td style={{ color:'var(--muted)' }}>{p.cantidad} uds.</td>
                          <td style={{ color:'var(--yellow)', fontWeight:700 }}>{fmt(p.monto)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              }
            </div>

      </QueryBoundary>
      <QueryBoundary queries={[finanzasQuery]} label="el resumen financiero">
            {/* finanzas */}
            {fin && (
              <div className="card">
                <h2 style={{ fontWeight:700, fontSize:15, marginBottom:14 }}>Resumen financiero</h2>
                <div className="reports-finance-grid">
                  {[
                    { label:'Ingresos', value:fmt(fin.ingresos), color:'var(--success)' },
                    { label:'Egresos',  value:fmt(fin.egresos),  color:'var(--error)'   },
                    { label:'Resultado',value:fmt(fin.resultado), color:(fin.resultado??0)>=0?'var(--success)':'var(--error)' },
                  ].map(k => (
                    <div key={k.label}>
                      <p style={{ fontSize:11, color:'var(--muted)', marginBottom:4 }}>{k.label}</p>
                      <p style={{ fontSize:22, fontWeight:900, color:k.color }}>{k.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
      </QueryBoundary>
    </div>
  )
}
