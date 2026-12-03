'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Clock3, CookingPot, AlertTriangle } from 'lucide-react'
import { useComandas } from '@/features/comandas'
import KitchenShell from './KitchenShell'
import { ordenarFifo } from '../lib/fifo'
import { metaTipoPedido, detalleOrigen } from '../lib/orderType'
import { formatDuracion, tiempoTotalCocina, urgenciaComanda } from '../lib/timers'

export default function KitchenResumenScreen() {
  const comandasQuery = useComandas({ refetchInterval: 5000, refetchOnWindowFocus: true })
  const comandas = comandasQuery.data ?? []
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t) }, [])

  const pendientes = comandas.filter((c) => c.estado === 'PENDIENTE')
  const preparacion = comandas.filter((c) => c.estado === 'EN_PREPARACION')
  const listas = comandas.filter((c) => c.estado === 'LISTO')
  const atrasadas = comandas.filter((c) => c.estado !== 'LISTO' && urgenciaComanda(c, now) === 'retraso').length
  const activas = ordenarFifo(comandas.filter((c) => c.estado !== 'LISTO')).slice(0, 6)

  return (
    <KitchenShell lastUpdatedAt={comandasQuery.dataUpdatedAt} isFetching={comandasQuery.isFetching} isError={comandasQuery.isError}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 34, lineHeight: 1, color: '#fff7eb', fontWeight: 800 }}>Resumen de cocina</h1>
          <p style={{ margin: '8px 0 0', color: '#c8baa8', fontSize: 14 }}>Estación de pase · Preparación y control de comandas</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <StatCard label="Pendientes" value={pendientes.length} icon={<Clock3 size={18} />} color="#f5a623" />
          <StatCard label="En preparación" value={preparacion.length} icon={<CookingPot size={18} />} color="#ff9f43" />
          <StatCard label="Listas" value={listas.length} icon={<CheckCircle2 size={18} />} color="#2ecc71" />
          <StatCard label="Atrasadas" value={atrasadas} icon={<AlertTriangle size={18} />} color="#ef4444" />
        </div>

        <section style={{ background: '#211c17', border: '1px solid #352d25', borderRadius: 18, padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, color: '#fff7eb' }}>Comandas activas</h2>
              <p style={{ margin: '4px 0 0', color: '#b8ab9c', fontSize: 13 }}>Orden FIFO · Más antiguas primero</p>
            </div>
            <Link href="/cocina/comandas" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#171412', background: '#f5a623', textDecoration: 'none', padding: '10px 14px', borderRadius: 12, fontWeight: 800, fontSize: 13 }}>
              Ver comandas <ArrowRight size={16} />
            </Link>
          </div>

          {comandasQuery.isLoading ? (
            <div style={{ color: '#b8ab9c' }}>Cargando comandas...</div>
          ) : activas.length === 0 ? (
            <div style={{ color: '#b8ab9c', padding: '18px 0' }}>Todo al día en la cocina.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activas.map((c) => {
                const tipo = metaTipoPedido(c)
                const TipoIcon = tipo.Icon
                const urg = urgenciaComanda(c, now)
                const mins = tiempoTotalCocina(c, now)
                const urgColor = urg === 'retraso' ? '#ff8f8f' : urg === 'aviso' ? '#f5c46b' : urg === 'sin-tiempo' ? '#b8ab9c' : '#7ee2a0'
                return (
                  <div key={c.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 12, alignItems: 'center', padding: '12px 14px', borderRadius: 14, background: '#171412', border: '1px solid #332b24' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ color: '#fff7eb' }}>#{c.numeroComanda}</strong>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, color: tipo.color }}>
                          <TipoIcon size={13} /> {tipo.label}
                        </span>
                        <span style={{ fontSize: 12, color: '#b8ab9c' }}>{detalleOrigen(c)}</span>
                        <span style={{ fontSize: 12, color: '#b8ab9c' }}>{c.estado.replace('_', ' ')}</span>
                      </div>
                      <div style={{ color: '#d9ccbe', fontSize: 13, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.lineas.map((l) => `${l.cantidad}x ${l.nombreProducto}`).join(' · ')}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: urgColor }}>{formatDuracion(mins)}</div>
                      <div style={{ fontSize: 11, color: '#b8ab9c' }}>{urg === 'sin-tiempo' ? 'Tiempo no disponible' : 'Tiempo total'}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </KitchenShell>
  )
}

function StatCard({ label, value, icon, color }: { label: string; value: number; icon: React.ReactNode; color: string }) {
  return (
    <div style={{ background: '#211c17', border: '1px solid #352d25', borderRadius: 16, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#b8ab9c', fontSize: 13 }}>
        <span>{label}</span>
        <span style={{ color }}>{icon}</span>
      </div>
      <div style={{ marginTop: 10, fontSize: 32, fontWeight: 800, color: '#fff7eb' }}>{value}</div>
    </div>
  )
}
