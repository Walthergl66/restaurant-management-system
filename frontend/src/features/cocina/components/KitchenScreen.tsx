'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChefHat, Clock3, Filter, RefreshCw, TimerReset } from 'lucide-react'
import { useAreas } from '@/features/catalogo'
import { useComandas, useMarcarComandaEnPreparacion, useMarcarComandaLista } from '@/features/comandas'
import type { ComandaResponse } from '@/features/comandas/types'
import KitchenShell from './KitchenShell'
import { ordenarFifo, tieneTimestampVerificable } from '../lib/fifo'
import { metaTipoPedido, detalleOrigen, tipoPedidoCocina, type TipoPedidoCocina } from '../lib/orderType'
import { formatDuracion, formatHora, urgenciaComanda, tiempoTotalCocina, tiempoEnPreparacion, tiempoEsperaLista } from '../lib/timers'
import type { Urgencia } from '../lib/kitchenConfig'

type Columna = 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO'

const COLS: Array<{ key: Columna; title: string; color: string; bg: string }> = [
  { key: 'PENDIENTE', title: 'Pendientes', color: '#f5a623', bg: 'rgba(245,166,35,.08)' },
  { key: 'EN_PREPARACION', title: 'En preparación', color: '#ff7ab6', bg: 'rgba(232,62,140,.08)' },
  { key: 'LISTO', title: 'Listas', color: '#2ecc71', bg: 'rgba(46,204,113,.08)' },
]

type FiltroTipo = 'TODAS' | TipoPedidoCocina

export default function KitchenScreen() {
  const [areaId, setAreaId] = useState<number | 'TODAS'>('TODAS')
  const [tipoFiltro, setTipoFiltro] = useState<FiltroTipo>('TODAS')
  const areasQuery = useAreas()
  const comandasQuery = useComandas({ refetchInterval: 5000, refetchOnWindowFocus: true })
  const preparar = useMarcarComandaEnPreparacion()
  const listo = useMarcarComandaLista()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(t)
  }, [])

  const comandas = useMemo(() => {
    const all = comandasQuery.data ?? []
    return all.filter(c => {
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

  const isPendingAction = (id: number) => (preparar.isPending && preparar.variables === id) || (listo.isPending && listo.variables === id)

  return (
    <KitchenShell lastUpdatedAt={comandasQuery.dataUpdatedAt} isFetching={comandasQuery.isFetching} isError={comandasQuery.isError}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Tablero de comandas</h1>
          <p style={{ margin: '4px 0 0', color: 'rgba(245,240,230,.72)' }}>Vista operativa en tiempo real para cocina. No muestra información administrativa o financiera.</p>
          <p style={{ margin: '6px 0 0', color: '#f5a623', fontSize: 12, fontWeight: 800, letterSpacing: '.03em' }}>Orden FIFO · Más antiguas primero</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.1)', padding: '10px 12px', borderRadius: 12 }}>
            <Filter size={16} color="#f5a623" />
            <span style={{ fontSize: 13, color: 'rgba(245,240,230,.75)' }}>Área</span>
            <select value={areaId} onChange={e => setAreaId(e.target.value === 'TODAS' ? 'TODAS' : Number(e.target.value))} style={{ background: 'transparent', color: '#f5f0e6', border: 'none', outline: 'none', fontWeight: 700 }}>
              <option value="TODAS" style={{ color: '#111' }}>Todas</option>
              {(areasQuery.data ?? []).map(a => <option key={a.id} value={a.id} style={{ color: '#111' }}>{a.nombre}</option>)}
            </select>
          </label>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.1)', padding: 4, borderRadius: 12, flexWrap: 'wrap' }}>
            {([
              ['TODAS', 'Todas'],
              ['SALON', 'Salón'],
              ['DOMICILIO', 'Domicilio'],
              ['RETIRO', 'Retiro'],
            ] as Array<[FiltroTipo, string]>).map(([val, label]) => {
              const active = tipoFiltro === val
              return (
                <button key={val} onClick={() => setTipoFiltro(val)} style={{ padding: '8px 10px', borderRadius: 9, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 12, background: active ? '#f5a623' : 'transparent', color: active ? '#171412' : '#efe3d2' }}>
                  {label}
                </button>
              )
            })}
          </div>
          <button className="btn-ghost" onClick={() => void comandasQuery.refetch()} disabled={comandasQuery.isFetching} style={{ padding: '10px 12px' }}>
            <RefreshCw size={16} /> Actualizar
          </button>
        </div>
      </div>

      {comandasQuery.isError && comandas.length > 0 && (
        <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 12, background: 'rgba(231,76,60,.12)', border: '1px solid rgba(231,76,60,.3)', color: '#ffb4ab', fontSize: 13 }}>
          Conexión inestable: mostrando últimos datos disponibles. Se reintentará automáticamente.
        </div>
      )}
      {comandasQuery.isLoading ? (
        <PanelEstado mensaje="Cargando comandas..." />
      ) : comandasQuery.isError && comandas.length === 0 ? (
        <PanelEstado error mensaje="No se pudieron cargar las comandas. Se reintentará automáticamente." detalle="Si la conexión vuelve, se mostrarán los datos actualizados." onRetry={() => void comandasQuery.refetch()} />
      ) : comandas.length === 0 ? (
        <PanelEstado mensaje="No hay comandas activas en este momento." detalle="Cuando llegue una nueva comanda, aparecerá aquí automáticamente." />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(280px, 1fr))', gap: 16, alignItems: 'start' }}>
          {COLS.map(col => (
            <section key={col.key} aria-label={col.title} style={{ background: col.bg, border: `1px solid ${col.color}33`, borderRadius: 18, minHeight: 240, overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: `1px solid ${col.color}33` }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: col.color, textTransform: 'uppercase', letterSpacing: 1 }}>{col.title}</h2>
                <span style={{ minWidth: 30, textAlign: 'center', padding: '4px 10px', borderRadius: 999, background: `${col.color}22`, color: col.color, fontWeight: 800 }}>{porEstado[col.key].length}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 12 }}>
                {porEstado[col.key].length === 0 ? (
                  <div style={{ padding: 18, borderRadius: 12, border: '1px dashed rgba(255,255,255,.12)', color: 'rgba(245,240,230,.55)', textAlign: 'center', fontSize: 13 }}>Sin comandas</div>
                ) : porEstado[col.key].map((c, idx) => (
                  <ComandaCard key={c.id} comanda={c} now={now} pending={isPendingAction(c.id)} siguiente={col.key === 'PENDIENTE' && idx === 0} onPreparar={() => preparar.mutate(c.id)} onListo={() => listo.mutate(c.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </KitchenShell>
  )
}

function ComandaCard({ comanda, now, pending, siguiente, onPreparar, onListo }: { comanda: ComandaResponse; now: number; pending: boolean; siguiente?: boolean; onPreparar: () => void; onListo: () => void }) {
  const esCancelacion = comanda.tipo === 'CANCELACION'
  const urgencia: Urgencia = esCancelacion ? 'retraso' : urgenciaComanda(comanda, now)
  const urgStyle = {
    ok: { border: 'rgba(46,204,113,.35)', bg: 'rgba(27,25,23,.95)', label: 'En tiempo', color: '#7ee2a0' },
    aviso: { border: 'rgba(245,166,35,.55)', bg: 'rgba(45,36,20,.95)', label: 'Próximo al límite', color: '#f5c46b' },
    retraso: { border: 'rgba(239,68,68,.6)', bg: 'rgba(55,28,28,.95)', label: 'Tiempo excedido', color: '#ff9b9b' },
    'sin-tiempo': { border: 'rgba(255,255,255,.12)', bg: 'rgba(27,25,23,.95)', label: 'Tiempo no disponible', color: '#cfc2b2' },
  }[urgencia]
  const borde = esCancelacion ? 'rgba(231,76,60,.55)' : urgStyle.border
  const fondo = esCancelacion ? 'rgba(60,20,20,.55)' : urgStyle.bg
  const tipo = metaTipoPedido(comanda)
  const TipoIcon = tipo.Icon
  const origen = detalleOrigen(comanda)
  const tsVerificable = tieneTimestampVerificable(comanda)
  const horaRecepcion = formatHora(comanda.createdAt)
  const totalMin = tiempoTotalCocina(comanda, now)
  const prepMin = tiempoEnPreparacion(comanda, now)
  const esperaMin = tiempoEsperaLista(comanda, now)

  return (
    <article style={{ background: fondo, border: `1px solid ${borde}`, borderRadius: 16, padding: 14, boxShadow: '0 8px 24px rgba(0,0,0,.18)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 20, color: '#f5f0e6' }}>Comanda #{comanda.numeroComanda}</strong>
            {siguiente && !esCancelacion && <span style={{ fontSize: 11, fontWeight: 800, color: '#171412', background: '#f5a623', padding: '3px 8px', borderRadius: 999 }}>SIGUIENTE</span>}
            {esCancelacion && <span style={{ fontSize: 11, fontWeight: 800, color: '#ffb4ab', background: 'rgba(231,76,60,.18)', padding: '3px 8px', borderRadius: 999, display: 'inline-flex', gap: 4, alignItems: 'center' }}><AlertTriangle size={12} /> CANCELACIÓN</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 800, color: tipo.color, background: tipo.bg, padding: '4px 8px', borderRadius: 999 }}>
              <TipoIcon size={13} /> {tipo.label}
            </span>
            <span style={{ fontSize: 13, color: 'rgba(245,240,230,.72)' }}>{origen}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 12, color: 'rgba(245,240,230,.65)' }}>
          <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Clock3 size={13} /> {horaRecepcion}</div>
          <div style={{ marginTop: 4, color: urgStyle.color, fontWeight: 800 }}>{urgStyle.label}</div>
          {!tsVerificable && <div style={{ marginTop: 4, color: '#ffcf7a', fontSize: 11 }}>Posición FIFO no verificable</div>}
          <div style={{ marginTop: 4, color: '#f5a623', fontWeight: 700 }}>{comanda.areaNombre}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10, fontSize: 12 }}>
        <span style={{ padding: '4px 8px', borderRadius: 999, background: 'rgba(255,255,255,.05)', color: '#efe3d2' }}><TimerReset size={12} style={{ verticalAlign: 'middle' }} /> Total: {formatDuracion(totalMin)}</span>
        {comanda.estado === 'EN_PREPARACION' && <span style={{ padding: '4px 8px', borderRadius: 999, background: 'rgba(255,255,255,.05)', color: '#efe3d2' }}>Preparación: {formatDuracion(prepMin)}</span>}
        {comanda.estado === 'LISTO' && <span style={{ padding: '4px 8px', borderRadius: 999, background: 'rgba(46,204,113,.12)', color: '#9be7b3' }}>Espera lista: {formatDuracion(esperaMin)}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {comanda.lineas.map((l, idx) => (
          <div key={`${l.productoId}-${idx}`} style={{ padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.05)' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
              <span style={{ minWidth: 34, fontSize: 22, fontWeight: 900, color: '#f5a623', lineHeight: 1 }}>{l.cantidad}x</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: '#f5f0e6' }}>{l.nombreProducto}</div>
                {l.extras && <div style={{ fontSize: 12, color: '#ffd27d' }}>Extras: {l.extras}</div>}
                {l.ingredientes && <div style={{ fontSize: 12, color: '#ffb4ab' }}>Sin: {l.ingredientes}</div>}
                {l.observaciones && <div style={{ fontSize: 12, color: '#d8b4fe' }}>Obs: {l.observaciones}</div>}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {comanda.estado === 'PENDIENTE' && !esCancelacion && (
          <button className="btn-yellow" disabled={pending} onClick={onPreparar} style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}>
            <ChefHat size={16} /> {pending ? 'Procesando...' : 'Iniciar preparación'}
          </button>
        )}
        {comanda.estado === 'EN_PREPARACION' && !esCancelacion && (
          <button className="btn-yellow" disabled={pending} onClick={onListo} style={{ flex: 1, justifyContent: 'center', minHeight: 44, background: '#2ecc71', color: '#102016' }}>
            <CheckCircle2 size={16} /> {pending ? 'Procesando...' : 'Marcar lista'}
          </button>
        )}
        {esCancelacion && comanda.estado === 'PENDIENTE' && (
          <button className="btn-ghost" disabled={pending} onClick={onListo} style={{ flex: 1, justifyContent: 'center', minHeight: 44, borderColor: 'rgba(231,76,60,.45)', color: '#ffb4ab' }}>
            <AlertTriangle size={16} /> {pending ? 'Procesando...' : 'Enterado'}
          </button>
        )}
        {comanda.estado === 'LISTO' && (
          <div style={{ width: '100%', textAlign: 'center', fontSize: 12, color: '#9be7b3', fontWeight: 700, padding: '8px 0' }}>
            <CheckCircle2 size={14} style={{ verticalAlign: 'middle' }} /> {esCancelacion ? 'Cancelación atendida' : tipoPedidoCocina(comanda) === 'DOMICILIO' ? 'Lista para despacho' : tipoPedidoCocina(comanda) === 'RETIRO' ? 'Lista para retirar' : 'Lista para servir'}
          </div>
        )}
      </div>
    </article>
  )
}

function PanelEstado({ mensaje, detalle, error, onRetry }: { mensaje: string; detalle?: string; error?: boolean; onRetry?: () => void }) {
  return (
    <div style={{ padding: 28, borderRadius: 18, border: `1px solid ${error ? 'rgba(231,76,60,.35)' : 'rgba(255,255,255,.1)'}`, background: error ? 'rgba(231,76,60,.08)' : 'rgba(255,255,255,.03)', textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 18, fontWeight: 700, color: error ? '#ffb4ab' : '#f5f0e6' }}>{mensaje}</p>
      {detalle && <p style={{ margin: '8px 0 0', color: 'rgba(245,240,230,.7)' }}>{detalle}</p>}
      {onRetry && <button className="btn-yellow" onClick={onRetry} style={{ marginTop: 14 }}><RefreshCw size={15} /> Reintentar</button>}
    </div>
  )
}
