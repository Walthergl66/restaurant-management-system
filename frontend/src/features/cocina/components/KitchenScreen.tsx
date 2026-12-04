'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChefHat, Clock3, Filter, Maximize2, Minimize2, Printer, RefreshCw, TimerReset } from 'lucide-react'
import { useAreas } from '@/features/catalogo'
import { useComandas, useMarcarComandaEnPreparacion, useMarcarComandaLista, useReimprimir } from '@/features/comandas'
import type { ComandaResponse } from '@/features/comandas/types'
import KitchenShell from './KitchenShell'
import { ordenarFifo, tieneTimestampVerificable } from '../lib/fifo'
import { detalleOrigen, metaTipoPedido, tipoPedidoCocina, type TipoPedidoCocina } from '../lib/orderType'
import { formatDuracion, formatHora, tiempoEnPreparacion, tiempoEsperaLista, tiempoTotalCocina, urgenciaComanda } from '../lib/timers'
import type { Urgencia } from '../lib/kitchenConfig'
import { useAuthStore, hasPermiso } from '@/features/auth'

type Columna = 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO'
type FiltroTipo = 'TODAS' | TipoPedidoCocina

const COLS: Array<{ key: Columna; title: string; tone: string; bg: string; border: string }> = [
  { key: 'PENDIENTE', title: 'Pendientes', tone: '#b45309', bg: '#fff7ea', border: '#ead6b8' },
  { key: 'EN_PREPARACION', title: 'En preparación', tone: '#9a3412', bg: '#fff3eb', border: '#e8cdbb' },
  { key: 'LISTO', title: 'Listas', tone: '#1f7a4d', bg: '#f2fbf5', border: '#bfdccc' },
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
          <div>
            <h1 className="kitchen-script" style={{ margin: 0, fontSize: 60, lineHeight: 0.9, color: '#1f1a17' }}>Comandas</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <span style={{ height: 4, width: 96, background: '#f5a623', borderRadius: 999 }} />
              <span style={{ height: 7, width: 7, background: '#e83e8c', borderRadius: 999 }} />
              <p style={{ margin: 0, color: '#6f6257', fontSize: 14 }}>Tablero KDS · preparación en tiempo real</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <BadgeInfo label="Orden FIFO" value="Más antiguas primero" tone="#b45309" />
            <BadgeInfo label="Activas" value={String(activasCount)} tone="#1f1a17" />
            <BadgeInfo label="Actualización" value={lastUpdated ? lastUpdated.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Sin datos'} tone="#6f6257" />
          </div>
        </section>

        <section style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: '#fffaf2', border: '1px solid #dccdb9', borderRadius: 16, padding: 12 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#6f6257', fontSize: 13, fontWeight: 700 }}><Filter size={16} color="#b45309" /> Filtros</div>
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
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#f7f1e7', border: '1px solid #dccdb9', padding: '8px 10px', borderRadius: 10 }}>
            <span style={{ fontSize: 12, color: '#6f6257', fontWeight: 700 }}>Área</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value === 'TODAS' ? 'TODAS' : Number(e.target.value))} style={{ background: 'transparent', color: '#1f1a17', border: 'none', outline: 'none', fontWeight: 700 }}>
              <option value="TODAS">Todas</option>
              {(areasQuery.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </label>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => void comandasQuery.refetch()} disabled={comandasQuery.isFetching} style={actionBtn(false)}><RefreshCw size={15} /> {comandasQuery.isFetching ? 'Actualizando' : 'Actualizar'}</button>
            <button onClick={toggleFullscreen} style={actionBtn(false)}>{fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />} Pantalla completa</button>
          </div>
        </section>

        {comandasQuery.isError && comandas.length > 0 && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: '#fff1f1', border: '1px solid #e7b4b4', color: '#9f2d2d', fontSize: 13, fontWeight: 700 }}>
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: `1px solid ${col.border}`, background: 'rgba(255,250,242,.75)' }}>
                  <h2 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: col.tone, textTransform: 'uppercase', letterSpacing: '.05em' }}>{col.title}</h2>
                  <span style={{ minWidth: 32, textAlign: 'center', padding: '4px 10px', borderRadius: 999, background: '#fffaf2', border: `1px solid ${col.border}`, color: col.tone, fontWeight: 900 }}>{porEstado[col.key].length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 12 }}>
                  {porEstado[col.key].length === 0 ? (
                    <div style={{ padding: 18, borderRadius: 14, border: '1px dashed #d8c7b4', color: '#7a6c60', textAlign: 'center', fontSize: 13, background: '#fffaf2' }}>Sin comandas</div>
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
    ok: { border: '#bfdccc', bg: '#fffdf8', label: 'En tiempo', color: '#1f7a4d' },
    aviso: { border: '#efcf9a', bg: '#fffaf0', label: 'Próximo al límite', color: '#b45309' },
    retraso: { border: '#e7a0a0', bg: '#fff7f7', label: 'Tiempo excedido', color: '#b33a3a' },
    'sin-tiempo': { border: '#dccdb9', bg: '#fffdf8', label: 'Tiempo no disponible', color: '#6f6257' },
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
    <article style={{ background: esCancelacion ? '#fff5f5' : urgStyle.bg, border: `1px solid ${esCancelacion ? '#e7a0a0' : urgStyle.border}`, borderRadius: 16, padding: 14, boxShadow: '0 4px 14px rgba(60,40,20,.04)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 22, color: '#1f1a17', lineHeight: 1 }}>#{comanda.numeroComanda}</strong>
            {siguiente && !esCancelacion && <span style={chip('#1a1511', '#f5a623')}>SIGUIENTE</span>}
            {esCancelacion && <span style={{ ...chip('#9f2d2d', '#fde3e3'), display: 'inline-flex', gap: 4, alignItems: 'center' }}><AlertTriangle size={12} /> CANCELACIÓN</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 7 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, color: tipo.color, background: '#fff', border: `1px solid ${tipo.color}33`, padding: '4px 8px', borderRadius: 999 }}>
              <TipoIcon size={13} /> {tipo.label}
            </span>
            <span style={{ fontSize: 13, color: '#5f5349', fontWeight: 600 }}>{origen}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: '#6f6257' }}>
          <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontWeight: 700 }}><Clock3 size={13} /> {horaRecepcion}</div>
          <div style={{ marginTop: 4, color: urgStyle.color, fontWeight: 800 }}>{urgStyle.label}</div>
          {!tsVerificable && <div style={{ marginTop: 4, color: '#8a6a00', fontSize: 11 }}>Posición FIFO no verificable</div>}
          <div style={{ marginTop: 4, color: '#8a5a00', fontWeight: 700 }}>{comanda.areaNombre}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: 12 }}>
        <span style={timerPill}><TimerReset size={12} /> Total: {formatDuracion(totalMin)}</span>
        {comanda.estado === 'EN_PREPARACION' && <span style={timerPill}>Preparación: {formatDuracion(prepMin)}</span>}
        {comanda.estado === 'LISTO' && <span style={{ ...timerPill, color: '#1f7a4d', background: '#edf8f1', borderColor: '#bfdccc' }}>Espera lista: {formatDuracion(esperaMin)}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {comanda.lineas.map((l, idx) => (
          <div key={`${l.productoId}-${idx}`} style={{ padding: '9px 10px', borderRadius: 12, background: '#fffaf2', border: '1px solid #eadfce' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
              <span style={{ minWidth: 36, fontSize: 24, fontWeight: 900, color: '#b45309', lineHeight: 1 }}>{l.cantidad}x</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: '#1f1a17' }}>{l.nombreProducto}</div>
                {l.extras && <div style={{ fontSize: 12, color: '#7c4a03', marginTop: 2 }}>Extras: {l.extras}</div>}
                {l.ingredientes && <div style={{ fontSize: 12, color: '#b33a3a', marginTop: 2, fontWeight: 700 }}>Sin: {l.ingredientes}</div>}
                {l.observaciones && <div style={{ fontSize: 12, color: '#5b3a8e', marginTop: 2, fontWeight: 700 }}>Obs: {l.observaciones}</div>}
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
          <button disabled={pending} onClick={onListo} style={primaryAction(pending, '#2f8f5b', '#fffaf2')}>
            <CheckCircle2 size={16} /> {pending ? 'Procesando...' : 'Marcar lista'}
          </button>
        )}
        {esCancelacion && comanda.estado === 'PENDIENTE' && (
          <button disabled={pending} onClick={onListo} style={primaryAction(pending, '#fff', '#b33a3a', '#e7a0a0')}>
            <AlertTriangle size={16} /> {pending ? 'Procesando...' : 'Enterado'}
          </button>
        )}
        {comanda.estado === 'LISTO' && (
          <div style={{ width: '100%', textAlign: 'center', fontSize: 12, color: '#1f7a4d', fontWeight: 800, padding: '10px 0', background: '#edf8f1', borderRadius: 12, border: '1px solid #bfdccc' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle' }} /> {esCancelacion ? 'Cancelación atendida' : tipoPedidoCocina(comanda) === 'DOMICILIO' ? 'Lista para despacho' : tipoPedidoCocina(comanda) === 'RETIRO' ? 'Lista para retirar' : 'Lista para servir'}
          </div>
        )}
        {canReprint && (
          <button
            disabled={reprinting}
            onClick={onReimprimir}
            title="Reimprimir comanda"
            aria-label="Reimprimir comanda"
            style={{ marginLeft: 'auto', minHeight: 38, padding: '8px 12px', borderRadius: 10, border: '1px solid #d8c7b4', background: '#fffaf2', color: '#5f5349', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: reprinting ? 'not-allowed' : 'pointer', opacity: reprinting ? 0.65 : 1 }}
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
    <div style={{ padding: 28, borderRadius: 18, border: `1px solid ${error ? '#e7b4b4' : '#dccdb9'}`, background: error ? '#fff5f5' : '#fffaf2', textAlign: 'center' }}>
      <ChefHat size={28} color={error ? '#b33a3a' : '#c08a2a'} style={{ margin: '0 auto 8px' }} />
      <p style={{ margin: 0, fontSize: 20, fontWeight: 800, color: error ? '#9f2d2d' : '#1f1a17' }}>{mensaje}</p>
      {detalle && <p style={{ margin: '8px 0 0', color: '#6f6257' }}>{detalle}</p>}
      {onRetry && <button onClick={onRetry} style={{ ...actionBtn(false), marginTop: 14 }}><RefreshCw size={15} /> Reintentar</button>}
    </div>
  )
}

function BadgeInfo({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div style={{ padding: '8px 12px', borderRadius: 12, background: '#fffaf2', border: '1px solid #dccdb9' }}>
      <div style={{ fontSize: 11, color: '#7a6c60', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 800, color: tone }}>{value}</div>
    </div>
  )
}

function filterBtn(active: boolean): React.CSSProperties {
  return {
    padding: '8px 12px', borderRadius: 10, border: active ? '1px solid #d8890b' : '1px solid #dccdb9',
    background: active ? '#f5a623' : '#fffaf2', color: active ? '#1a1511' : '#4e433a', fontWeight: 800, fontSize: 12, cursor: 'pointer',
  }
}

function actionBtn(active: boolean): React.CSSProperties {
  return {
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 12px', borderRadius: 10,
    border: '1px solid #dccdb9', background: active ? '#f5a623' : '#fffaf2', color: '#1f1a17', fontWeight: 700, fontSize: 12, cursor: 'pointer',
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
  background: '#f7f1e7', border: '1px solid #eadfce', color: '#4e433a', fontWeight: 700,
}
