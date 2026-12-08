'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Bike, CheckCircle2, ChefHat, Clock3, CookingPot, PackageCheck, Printer, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import { useComandas, useMarcarComandaEnPreparacion, useMarcarComandaLista, useReimprimir } from '@/features/comandas'
import type { ComandaResponse } from '@/features/comandas/types'
import PageHeader from '@/shared/ui/PageHeader'
import { pasoElDia } from '@/shared/lib/utils'
import KitchenShell from './KitchenShell'
import { ordenarFifo, tieneTimestampVerificable } from '../lib/fifo'
import { detalleOrigen, metaTipoPedido, tipoPedidoCocina } from '../lib/orderType'
import { formatDuracion, tiempoEsperaLista, tiempoTotalCocina, urgenciaComanda } from '../lib/timers'
import { useAuthStore, hasPermiso } from '@/features/auth'

export default function KitchenResumenScreen() {
  const comandasQuery = useComandas({ refetchInterval: 5000, refetchOnWindowFocus: true })
  const preparar = useMarcarComandaEnPreparacion()
  const listo = useMarcarComandaLista()
  const reimprimir = useReimprimir()
  const { user } = useAuthStore()
  const canReprint = hasPermiso(user, 'comandas:reenviar')
  const comandas = (comandasQuery.data ?? []).filter((c) => !pasoElDia(c.createdAt))
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t) }, [])

  const pendientes = ordenarFifo(comandas.filter((c) => c.estado === 'PENDIENTE'))
  const preparacion = ordenarFifo(comandas.filter((c) => c.estado === 'EN_PREPARACION'))
  const listas = ordenarFifo(comandas.filter((c) => c.estado === 'LISTO'))
  const atrasadas = comandas.filter((c) => c.estado !== 'LISTO' && urgenciaComanda(c, now) === 'retraso')
  const activas = ordenarFifo(comandas.filter((c) => c.estado !== 'LISTO')).slice(0, 6)

  const salonActivos = comandas.filter((c) => tipoPedidoCocina(c) === 'SALON' && c.estado !== 'LISTO').length
  const domiciliosActivos = comandas.filter((c) => tipoPedidoCocina(c) === 'DOMICILIO' && c.estado !== 'LISTO').length
  const retirosActivos = comandas.filter((c) => tipoPedidoCocina(c) === 'RETIRO' && c.estado !== 'LISTO').length

  const connectionBlocked = comandasQuery.isError
  const isPendingAction = (id: number) => connectionBlocked || (preparar.isPending && preparar.variables === id) || (listo.isPending && listo.variables === id)

  return (
    <KitchenShell lastUpdatedAt={comandasQuery.dataUpdatedAt} isFetching={comandasQuery.isFetching} isError={comandasQuery.isError}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <PageHeader title="Resumen de cocina" />

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16 }}>
          <section style={panelStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <p style={eyebrow}>En la cocina</p>
                <h2 style={panelTitle}>Pizarra de operación</h2>
              </div>
              <Link href="/cocina/comandas" style={primaryBtn}><span>Ver comandas</span><ArrowRight size={16} /></Link>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
              <PizarraStat icon={<Clock3 size={20} />} label="Pendientes" value={pendientes.length} tone="var(--yellow)" />
              <PizarraStat icon={<CookingPot size={20} />} label="En preparación" value={preparacion.length} tone="var(--yellow)" />
              <PizarraStat icon={<CheckCircle2 size={20} />} label="Listas" value={listas.length} tone="var(--success)" />
              <PizarraStat icon={<AlertTriangle size={20} />} label="Atrasadas" value={atrasadas.length} tone="var(--error)" />
            </div>
            <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 14, background: 'var(--surface-3)', color: 'var(--text)', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>Orden FIFO · Más antiguas primero</span>
              <span style={{ fontSize: 12, color: 'var(--border)' }}>Las nuevas comandas se ubican por hora real de recepción</span>
            </div>
          </section>

          <section style={panelStyle}>
            <p style={eyebrow}>Estado de la operación</p>
            <h2 style={panelTitle}>Canales activos</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
              <CanalRow icon={<UtensilsCrossed size={18} />} label="Pedidos de salón activos" value={salonActivos} color="var(--yellow)" />
              <CanalRow icon={<Bike size={18} />} label="Domicilios activos" value={domiciliosActivos} color="#60a5fa" />
              <CanalRow icon={<ShoppingBag size={18} />} label="Retiros activos" value={retirosActivos} color="#a78bfa" />
            </div>
            
          </section>
        </div>

        <section style={panelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <div>
              <p style={eyebrow}>Comandas activas</p>
              <h2 style={panelTitle}>Lo que debe atenderse ahora</h2>
            </div>
            <Link href="/cocina/comandas" style={{ color: 'var(--yellow)', fontWeight: 800, textDecoration: 'none', fontSize: 14 }}>Ver todas las comandas</Link>
          </div>

          {comandasQuery.isLoading ? (
            <EmptyState title="Cargando comandas" detail="Consultando el estado actual de la cocina." />
          ) : activas.length === 0 ? (
            <EmptyState title="Todo al día en la cocina" detail="No hay comandas pendientes ni en preparación." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activas.map((c) => (
                <ResumenRow key={c.id} comanda={c} now={now} pending={isPendingAction(c.id)} canReprint={canReprint} reprinting={reimprimir.isPending && reimprimir.variables === c.id} onPreparar={() => preparar.mutate(c.id)} onListo={() => listo.mutate(c.id)} onReimprimir={() => reimprimir.mutate(c.id)} />
              ))}
            </div>
          )}
        </section>

        <section style={panelStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            <div>
              <p style={eyebrow}>Pedidos listos para salir</p>
              <h2 style={panelTitle}>Preparación completada</h2>
            </div>
          </div>

          {listas.length === 0 ? (
            <EmptyState title="No hay comandas listas pendientes de salida" detail="Cuando una comanda pase a LISTO aparecerá aquí." />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
              {listas.map((c) => {
                const tipo = metaTipoPedido(c)
                const TipoIcon = tipo.Icon
                const espera = tiempoEsperaLista(c, now)
                const urg = urgenciaComanda(c, now)
                const salida = tipoPedidoCocina(c) === 'DOMICILIO' ? 'Lista para despacho' : tipoPedidoCocina(c) === 'RETIRO' ? 'Lista para retirar' : 'Lista para servir'
                return (
                  <div key={c.id} style={{ border: `1px solid ${urg === 'retraso' ? 'rgba(239,68,68,.5)' : 'var(--border)'}`, background: urg === 'retraso' ? 'rgba(239,68,68,.12)' : 'var(--surface-2)', borderRadius: 16, padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                      <div>
                        <div style={{ fontWeight: 800, color: 'var(--text)' }}>Comanda #{c.numeroComanda}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, color: tipo.color, fontSize: 12, fontWeight: 700 }}><TipoIcon size={14} /> {tipo.label}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{detalleOrigen(c)}</div>
                      </div>
                      <PackageCheck size={18} color={urg === 'retraso' ? 'var(--error)' : 'var(--success)'} />
                    </div>
                    <div style={{ marginTop: 10, fontSize: 13, color: 'var(--text)', fontWeight: 700 }}>{salida}</div>
                    <div style={{ marginTop: 4, fontSize: 12, color: urg === 'retraso' ? 'var(--error)' : 'var(--muted)' }}>
                      {espera == null ? 'Tiempo de espera no disponible' : `Esperando ${formatDuracion(espera)}`}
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

function ResumenRow({ comanda, now, pending, canReprint, reprinting, onPreparar, onListo, onReimprimir }: { comanda: ComandaResponse; now: number; pending: boolean; canReprint: boolean; reprinting: boolean; onPreparar: () => void; onListo: () => void; onReimprimir: () => void }) {
  const tipo = metaTipoPedido(comanda)
  const TipoIcon = tipo.Icon
  const urg = urgenciaComanda(comanda, now)
  const total = tiempoTotalCocina(comanda, now)
  const urgColor = urg === 'retraso' ? 'var(--error)' : urg === 'aviso' ? 'var(--yellow)' : urg === 'sin-tiempo' ? 'var(--muted)' : 'var(--success)'
  const accion = comanda.estado === 'PENDIENTE' ? { label: 'Iniciar preparación', onClick: onPreparar } : comanda.estado === 'EN_PREPARACION' ? { label: 'Marcar lista', onClick: onListo } : null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 12, alignItems: 'center', padding: '14px 16px', borderRadius: 16, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 18, color: 'var(--text)' }}>#{comanda.numeroComanda}</strong>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 800, color: tipo.color }}><TipoIcon size={14} /> {tipo.label}</span>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>{detalleOrigen(comanda)}</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--muted)', background: 'var(--surface-3)', padding: '3px 8px', borderRadius: 999 }}>{comanda.estado.replace('_', ' ')}</span>
          {!tieneTimestampVerificable(comanda) && <span style={{ fontSize: 11, color: 'var(--yellow)' }}>Posición FIFO no verificable</span>}
        </div>
        <div style={{ marginTop: 5, fontSize: 13, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {comanda.lineas.map((l) => `${l.cantidad}x ${l.nombreProducto}`).join(' · ')}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: urgColor }}>{formatDuracion(total)}</div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{urg === 'sin-tiempo' ? 'Tiempo no disponible' : 'Tiempo total'}</div>
        </div>
        {accion && (
          <button onClick={accion.onClick} disabled={pending} style={{ ...primaryBtn, opacity: pending ? 0.7 : 1, cursor: pending ? 'wait' : 'pointer' }}>
            {pending ? 'Procesando...' : accion.label}
          </button>
        )}
        {canReprint && (
          <button disabled={reprinting} onClick={onReimprimir} title="Reimprimir comanda" aria-label="Reimprimir comanda" style={{ minHeight: 38, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--muted)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: reprinting ? 'not-allowed' : 'pointer', opacity: reprinting ? 0.65 : 1 }}>
            <Printer size={15} /> {reprinting ? 'Enviando...' : 'Reimprimir'}
          </button>
        )}
      </div>
    </div>
  )
}

function PizarraStat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: string }) {
  return (
    <div style={{ borderRadius: 16, padding: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: tone }}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{label}</span>
        {icon}
      </div>
      <div style={{ marginTop: 10, fontSize: 34, fontWeight: 900, color: 'var(--text)', lineHeight: 1 }}>{value}</div>
    </div>
  )
}

function CanalRow({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: number; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', borderRadius: 14, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text)', fontSize: 14 }}><span style={{ color }}>{icon}</span>{label}</div>
      <strong style={{ fontSize: 20, color: 'var(--text)' }}>{value}</strong>
    </div>
  )
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div style={{ padding: '22px 18px', textAlign: 'center', borderRadius: 16, border: '1px dashed var(--border)', background: 'var(--surface-2)' }}>
      <ChefHat size={28} color="var(--yellow)" style={{ margin: '0 auto 8px' }} />
      <div style={{ fontWeight: 800, color: 'var(--text)' }}>{title}</div>
      <div style={{ marginTop: 4, fontSize: 13, color: 'var(--muted)' }}>{detail}</div>
    </div>
  )
}

const panelStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 20,
  padding: 18,
  boxShadow: '0 8px 24px rgba(0,0,0,.2)',
}

const panelTitle: React.CSSProperties = { margin: 0, fontSize: 24, fontWeight: 800, color: 'var(--text)', letterSpacing: '-.02em' }
const eyebrow: React.CSSProperties = { margin: '0 0 4px', fontSize: 12, fontWeight: 800, color: 'var(--yellow)', textTransform: 'uppercase', letterSpacing: '.08em' }
const primaryBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f5a623', color: '#1a1511', textDecoration: 'none',
  padding: '10px 14px', borderRadius: 12, fontWeight: 800, fontSize: 13, border: '1px solid #d8890b',
}
