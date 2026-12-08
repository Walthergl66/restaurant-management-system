'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChefHat, Clock3, Filter, Maximize2, Minimize2, Printer, RefreshCw, TimerReset } from 'lucide-react'
import { useAreas } from '@/features/catalogo'
import { useComandas, useMarcarComandaEnPreparacion, useMarcarComandaLista, useReimprimir } from '@/features/comandas'
import type { ComandaResponse } from '@/features/comandas/types'
import FiltroLista from '@/shared/ui/FiltroLista'
import PageHeader from '@/shared/ui/PageHeader'
import KitchenShell from './KitchenShell'
import { ordenarFifo, tieneTimestampVerificable } from '../lib/fifo'
import { detalleOrigen, metaTipoPedido, tipoPedidoCocina, type TipoPedidoCocina } from '../lib/orderType'
import { formatDuracion, formatHora, tiempoEnPreparacion, tiempoEsperaLista, tiempoTotalCocina, urgenciaComanda } from '../lib/timers'
import type { Urgencia } from '../lib/kitchenConfig'
import { useAuthStore, hasPermiso } from '@/features/auth'

type Columna = 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO'
type FiltroTipo = 'TODAS' | TipoPedidoCocina

const COLS: Array<{ key: Columna; title: string; tone: string; bg: string; border: string }> = [
  { key: 'PENDIENTE', title: 'Pendientes', tone: 'var(--yellow)', bg: 'rgba(245,166,35,.12)', border: 'var(--border)' },
  { key: 'EN_PREPARACION', title: 'En preparación', tone: 'var(--yellow)', bg: 'rgba(245,166,35,.12)', border: 'var(--border)' },
  { key: 'LISTO', title: 'Listas', tone: 'var(--success)', bg: 'rgba(34,197,94,.12)', border: 'rgba(34,197,94,.35)' },
]

export default function KitchenScreen() {
  const [areaId, setAreaId] = useState<number | 'TODAS'>('TODAS')
  const [tipoFiltro, setTipoFiltro] = useState<FiltroTipo>('TODAS')
  const [fullscreen, setFullscreen] = useState(false)
  const areasQuery = useAreas()
  const comandasQuery = useComandas({ refetchInterval: 5000, refetchOnWindowFocus: true })
  const preparar = useMarcarComandaEnPreparacion()
  const listo = useMarcarComandaLista()
  const reimprimir = useReimprimir()
  const { user } = useAuthStore()
  const canReprint = hasPermiso(user, 'comandas:reenviar')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const comandas = useMemo(() => {
    const all = comandasQuery.data ?? []
    return all.filter((c) => {
      if (areaId !== 'TODAS' && c.areaId !== areaId) return false
      if (tipoFiltro !== 'TODAS' && tipoPedidoCocina(c) !== tipoFiltro) return false
      return true
    })
  }, [comandasQuery.data, areaId, tipoFiltro])

  const porEstado = useMemo(() => {
    const base: Record<Columna, ComandaResponse[]> = { PENDIENTE: [], EN_PREPARACION: [], LISTO: [] }
    for (const c of comandas) {
      if (c.estado === 'PENDIENTE' || c.estado === 'EN_PREPARACION' || c.estado === 'LISTO') base[c.estado].push(c)
    }
    return {
      PENDIENTE: ordenarFifo(base.PENDIENTE),
      EN_PREPARACION: ordenarFifo(base.EN_PREPARACION),
      LISTO: ordenarFifo(base.LISTO),
    }
  }, [comandas])

  const connectionBlocked = comandasQuery.isError
  const isPendingAction = (id: number) => connectionBlocked || (preparar.isPending && preparar.variables === id) || (listo.isPending && listo.variables === id)
  const activasCount = comandas.filter((c) => c.estado === 'PENDIENTE' || c.estado === 'EN_PREPARACION' || c.estado === 'LISTO').length
  const lastUpdated = comandasQuery.dataUpdatedAt ? new Date(comandasQuery.dataUpdatedAt) : null

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    } catch {
      // no-op: el shell ya maneja pantalla completa; aquí solo atajo local
    }
  }

  return (
    <KitchenShell lastUpdatedAt={comandasQuery.dataUpdatedAt} isFetching={comandasQuery.isFetching} isError={comandasQuery.isError}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <section style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <PageHeader title="Comandas" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <BadgeInfo label="Orden FIFO" value="Más antiguas primero" tone="var(--yellow)" />
            <BadgeInfo label="Activas" value={String(activasCount)} tone="var(--text)" />
            <BadgeInfo label="Actualización" value={lastUpdated ? lastUpdated.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Sin datos'} tone="var(--muted)" />
          </div>
        </section>

        <section style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 16, padding: 12 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--muted)', fontSize: 13, fontWeight: 700 }}><Filter size={16} color="var(--yellow)" /> Filtros</div>
          <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            {([
              ['TODAS', 'Todas'],
              ['SALON', 'Salón'],
              ['DOMICILIO', 'Domicilio'],
              ['RETIRO', 'Retiro'],
            ] as Array<[FiltroTipo, string]>).map(([val, label]) => {
              const active = tipoFiltro === val
              return (
                <button key={val} onClick={() => setTipoFiltro(val)} style={filterBtn(active)}>{label}</button>
              )
            })}
          </div>
          <FiltroLista
            valor={areaId === 'TODAS' ? 'TODOS' : String(areaId)}
            onChange={v => setAreaId(v === 'TODOS' ? 'TODAS' : Number(v))}
            etiquetaTodos="Todas las áreas"
            ariaLabel="Filtrar por área"
            grupos={[{ titulo: '', opciones: (areasQuery.data ?? []).map(a => ({ valor: String(a.id), etiqueta: a.nombre })) }]}
          />
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => void comandasQuery.refetch()} disabled={comandasQuery.isFetching} style={actionBtn(false)}><RefreshCw size={15} /> {comandasQuery.isFetching ? 'Actualizando' : 'Actualizar'}</button>
            <button onClick={toggleFullscreen} style={actionBtn(false)}>{fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />} Pantalla completa</button>
          </div>
        </section>

        {comandasQuery.isError && comandas.length > 0 && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(239,68,68,.12)', border: '1px solid rgba(239,68,68,.5)', color: 'var(--error)', fontSize: 13, fontWeight: 700 }}>
            Conexión inestable: mostrando últimos datos disponibles. Se reintentará automáticamente.
          </div>
        )}

        {comandasQuery.isLoading ? (
          <PanelEstado mensaje="Cargando comandas..." detalle="Consultando el tablero de cocina." />
        ) : comandasQuery.isError && comandas.length === 0 ? (
          <PanelEstado error mensaje="No se pudieron cargar las comandas" detalle="Verifica la conexión e inténtalo de nuevo." onRetry={() => void comandasQuery.refetch()} />
        ) : comandas.length === 0 ? (
          <PanelEstado mensaje="No hay comandas activas" detalle="Las nuevas comandas aparecerán aquí automáticamente." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(290px, 1fr))', gap: 16, alignItems: 'start' }}>
            {COLS.map((col) => (
              <section key={col.key} aria-label={col.title} style={{ background: col.bg, border: `1px solid ${col.border}`, borderRadius: 18, minHeight: 260, overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: `1px solid ${col.border}`, background: 'rgba(17,17,17,.75)' }}>
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: col.tone, textTransform: 'uppercase', letterSpacing: '.05em' }}>{col.title}</h2>
                  <span style={{ minWidth: 32, textAlign: 'center', padding: '4px 10px', borderRadius: 999, background: 'var(--surface-2)', border: `1px solid ${col.border}`, color: col.tone, fontWeight: 900 }}>{porEstado[col.key].length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 12 }}>
                  {porEstado[col.key].length === 0 ? (
                    <div style={{ padding: 18, borderRadius: 14, border: '1px dashed var(--border)', color: 'var(--muted)', textAlign: 'center', fontSize: 13, background: 'var(--surface-2)' }}>Sin comandas</div>
                  ) : porEstado[col.key].map((c, idx) => (
                    <ComandaCard
                      key={c.id}
                      comanda={c}
                      now={now}
                      pending={isPendingAction(c.id)}
                      siguiente={col.key === 'PENDIENTE' && idx === 0}
                      canReprint={canReprint}
                      reprinting={reimprimir.isPending && reimprimir.variables === c.id}
                      onPreparar={() => preparar.mutate(c.id)}
                      onListo={() => listo.mutate(c.id)}
                      onReimprimir={() => reimprimir.mutate(c.id)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </KitchenShell>
  )
}

function ComandaCard({ comanda, now, pending, siguiente, canReprint, reprinting, onPreparar, onListo, onReimprimir }: { comanda: ComandaResponse; now: number; pending: boolean; siguiente?: boolean; canReprint: boolean; reprinting: boolean; onPreparar: () => void; onListo: () => void; onReimprimir: () => void }) {
  const esCancelacion = comanda.tipo === 'CANCELACION'
  const urgencia: Urgencia = esCancelacion ? 'retraso' : urgenciaComanda(comanda, now)
  const urgStyle = {
    ok: { border: 'rgba(34,197,94,.35)', bg: 'var(--surface-2)', label: 'En tiempo', color: 'var(--success)' },
    aviso: { border: 'var(--border)', bg: 'var(--surface-2)', label: 'Próximo al límite', color: 'var(--yellow)' },
    retraso: { border: 'rgba(239,68,68,.5)', bg: 'rgba(239,68,68,.12)', label: 'Tiempo excedido', color: 'var(--error)' },
    'sin-tiempo': { border: 'var(--border)', bg: 'var(--surface-2)', label: 'Tiempo no disponible', color: 'var(--muted)' },
  }[urgencia]

  const tipo = metaTipoPedido(comanda)
  const TipoIcon = tipo.Icon
  const origen = detalleOrigen(comanda)
  const tsVerificable = tieneTimestampVerificable(comanda)
  const horaRecepcion = formatHora(comanda.createdAt)
  const totalMin = tiempoTotalCocina(comanda, now)
  const prepMin = tiempoEnPreparacion(comanda, now)
  const esperaMin = tiempoEsperaLista(comanda, now)

  return (
    <article style={{ background: esCancelacion ? 'rgba(239,68,68,.12)' : urgStyle.bg, border: `1px solid ${esCancelacion ? 'rgba(239,68,68,.5)' : urgStyle.border}`, borderRadius: 16, padding: 14, boxShadow: '0 4px 14px rgba(0,0,0,.2)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 22, color: 'var(--text)', lineHeight: 1 }}>#{comanda.numeroComanda}</strong>
            {siguiente && !esCancelacion && <span style={chip('#1a1511', '#f5a623')}>SIGUIENTE</span>}
            {esCancelacion && <span style={{ ...chip('var(--error)', 'rgba(239,68,68,.18)'), display: 'inline-flex', gap: 4, alignItems: 'center' }}><AlertTriangle size={12} /> CANCELACIÓN</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 7 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, color: tipo.color, background: 'var(--surface-3)', border: `1px solid ${tipo.color}33`, padding: '4px 8px', borderRadius: 999 }}>
              <TipoIcon size={13} /> {tipo.label}
            </span>
            <span style={{ fontSize: 13, color: 'var(--muted)', fontWeight: 600 }}>{origen}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--muted)' }}>
          <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontWeight: 700 }}><Clock3 size={13} /> {horaRecepcion}</div>
          <div style={{ marginTop: 4, color: urgStyle.color, fontWeight: 800 }}>{urgStyle.label}</div>
          {!tsVerificable && <div style={{ marginTop: 4, color: 'var(--yellow)', fontSize: 11 }}>Posición FIFO no verificable</div>}
          <div style={{ marginTop: 4, color: 'var(--yellow)', fontWeight: 700 }}>{comanda.areaNombre}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: 12 }}>
        <span style={timerPill}><TimerReset size={12} /> Total: {formatDuracion(totalMin)}</span>
        {comanda.estado === 'EN_PREPARACION' && <span style={timerPill}>Preparación: {formatDuracion(prepMin)}</span>}
        {comanda.estado === 'LISTO' && <span style={{ ...timerPill, color: 'var(--success)', background: 'rgba(34,197,94,.12)', borderColor: 'rgba(34,197,94,.35)' }}>Espera lista: {formatDuracion(esperaMin)}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {comanda.lineas.map((l, idx) => (
          <div key={`${l.productoId}-${idx}`} style={{ padding: '9px 10px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
              <span style={{ minWidth: 36, fontSize: 24, fontWeight: 900, color: 'var(--yellow)', lineHeight: 1 }}>{l.cantidad}x</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>{l.nombreProducto}</div>
                {l.extras && <div style={{ fontSize: 12, color: 'var(--yellow)', marginTop: 2 }}>Extras: {l.extras}</div>}
                {l.ingredientes && <div style={{ fontSize: 12, color: 'var(--error)', marginTop: 2, fontWeight: 700 }}>Sin: {l.ingredientes}</div>}
                {l.observaciones && <div style={{ fontSize: 12, color: '#a78bfa', marginTop: 2, fontWeight: 700 }}>Obs: {l.observaciones}</div>}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {comanda.estado === 'PENDIENTE' && !esCancelacion && (
          <button disabled={pending} onClick={onPreparar} style={primaryAction(pending, '#f5a623', '#1a1511')}>
            <ChefHat size={16} /> {pending ? 'Procesando...' : 'Iniciar preparación'}
          </button>
        )}
        {comanda.estado === 'EN_PREPARACION' && !esCancelacion && (
          <button disabled={pending} onClick={onListo} style={primaryAction(pending, '#2f8f5b', '#fff')}>
            <CheckCircle2 size={16} /> {pending ? 'Procesando...' : 'Marcar lista'}
          </button>
        )}
        {esCancelacion && comanda.estado === 'PENDIENTE' && (
          <button disabled={pending} onClick={onListo} style={primaryAction(pending, 'rgba(239,68,68,.15)', 'var(--error)', 'rgba(239,68,68,.5)')}>
            <AlertTriangle size={16} /> {pending ? 'Procesando...' : 'Enterado'}
          </button>
        )}
        {comanda.estado === 'LISTO' && (
          <div style={{ width: '100%', textAlign: 'center', fontSize: 12, color: 'var(--success)', fontWeight: 800, padding: '10px 0', background: 'rgba(34,197,94,.12)', borderRadius: 12, border: '1px solid rgba(34,197,94,.35)' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle' }} /> {esCancelacion ? 'Cancelación atendida' : tipoPedidoCocina(comanda) === 'DOMICILIO' ? 'Lista para despacho' : tipoPedidoCocina(comanda) === 'RETIRO' ? 'Lista para retirar' : 'Lista para servir'}
          </div>
        )}
        {canReprint && (
          <button
            disabled={reprinting}
            onClick={onReimprimir}
            title="Reimprimir comanda"
            aria-label="Reimprimir comanda"
            style={{ marginLeft: 'auto', minHeight: 38, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--muted)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: reprinting ? 'not-allowed' : 'pointer', opacity: reprinting ? 0.65 : 1 }}
          >
            <Printer size={15} /> {reprinting ? 'Enviando...' : 'Reimprimir'}
          </button>
        )}
      </div>
    </article>
  )
}

function PanelEstado({ mensaje, detalle, error, onRetry }: { mensaje: string; detalle?: string; error?: boolean; onRetry?: () => void }) {
  return (
    <div style={{ padding: 28, borderRadius: 18, border: `1px solid ${error ? 'rgba(239,68,68,.5)' : 'var(--border)'}`, background: error ? 'rgba(239,68,68,.12)' : 'var(--surface-2)', textAlign: 'center' }}>
      <ChefHat size={28} color={error ? 'var(--error)' : 'var(--yellow)'} style={{ margin: '0 auto 8px' }} />
      <p style={{ margin: 0, fontSize: 20, fontWeight: 800, color: error ? 'var(--error)' : 'var(--text)' }}>{mensaje}</p>
      {detalle && <p style={{ margin: '8px 0 0', color: 'var(--muted)' }}>{detalle}</p>}
      {onRetry && <button onClick={onRetry} style={{ ...actionBtn(false), marginTop: 14 }}><RefreshCw size={15} /> Reintentar</button>}
    </div>
  )
}

function BadgeInfo({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div style={{ padding: '8px 12px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 800, color: tone }}>{value}</div>
    </div>
  )
}

function filterBtn(active: boolean): React.CSSProperties {
  return {
    padding: '8px 12px', borderRadius: 10, border: active ? '1px solid #d8890b' : '1px solid var(--border)',
    background: active ? '#f5a623' : 'var(--surface-2)', color: active ? '#1a1511' : 'var(--muted)', fontWeight: 800, fontSize: 12, cursor: 'pointer',
  }
}

function actionBtn(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10,
    border: '1px solid var(--border)', background: active ? '#f5a623' : 'var(--surface-2)', color: 'var(--text)', fontWeight: 700, fontSize: 12, cursor: 'pointer',
  }
}

function primaryAction(pending: boolean, bg: string, color: string, border = 'transparent'): React.CSSProperties {
  return {
    flex: 1, justifyContent: 'center', minHeight: 46, display: 'inline-flex', alignItems: 'center', gap: 8,
    borderRadius: 12, border: `1px solid ${border}`, background: bg, color, fontWeight: 800, fontSize: 14,
    cursor: pending ? 'wait' : 'pointer', opacity: pending ? 0.7 : 1,
  }
}

function chip(color: string, bg: string): React.CSSProperties {
  return { fontSize: 11, fontWeight: 800, color, background: bg, padding: '3px 8px', borderRadius: 999 }
}

const timerPill: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 999,
  background: 'var(--surface-3)', border: '1px solid var(--border)', color: 'var(--muted)', fontWeight: 700,
}
