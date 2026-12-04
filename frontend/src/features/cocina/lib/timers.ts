import type { ComandaResponse } from '@/features/comandas/types'
import { KITCHEN_THRESHOLDS_MIN, type Urgencia } from './kitchenConfig'
import { tsRecepcion } from './fifo'

export function minutosDesde(ts: number | null, now: number): number | null {
  if (ts == null) return null
  return Math.max(0, Math.floor((now - ts) / 60000))
}

export function formatDuracion(minutos: number | null): string {
  if (minutos == null) return 'Tiempo no disponible'
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

export function formatHora(tsIso?: string | null): string {
  if (!tsIso) return 'Hora no disponible'
  const d = new Date(tsIso)
  if (Number.isNaN(d.getTime())) return 'Hora no disponible'
  return d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })
}

export function urgenciaComanda(comanda: ComandaResponse, now: number): Urgencia {
  const recibida = tsRecepcion(comanda)
  if (recibida == null) return 'sin-tiempo'

  if (comanda.estado === 'LISTO') {
    const listoTs = comanda.listoAt ? Date.parse(comanda.listoAt) : null
    const base = Number.isFinite(listoTs as number) ? (listoTs as number) : null
    const mins = minutosDesde(base, now)
    if (mins == null) return 'sin-tiempo'
    if (mins >= KITCHEN_THRESHOLDS_MIN.esperaListaRetraso) return 'retraso'
    if (mins >= KITCHEN_THRESHOLDS_MIN.esperaListaAviso) return 'aviso'
    return 'ok'
  }

  const mins = minutosDesde(recibida, now)
  if (mins == null) return 'sin-tiempo'
  if (mins >= KITCHEN_THRESHOLDS_MIN.preparacionRetraso) return 'retraso'
  if (mins >= KITCHEN_THRESHOLDS_MIN.preparacionAviso) return 'aviso'
  return 'ok'
}

export function tiempoTotalCocina(comanda: ComandaResponse, now: number): number | null {
  return minutosDesde(tsRecepcion(comanda), now)
}

export function tiempoEnPreparacion(comanda: ComandaResponse, now: number): number | null {
  const inicio = comanda.iniciadoPreparacionAt ? Date.parse(comanda.iniciadoPreparacionAt) : null
  if (!Number.isFinite(inicio as number)) return null
  const fin = comanda.estado === 'LISTO' && comanda.listoAt ? Date.parse(comanda.listoAt) : now
  if (!Number.isFinite(fin as number)) return null
  return Math.max(0, Math.floor(((fin as number) - (inicio as number)) / 60000))
}

export function tiempoEsperaLista(comanda: ComandaResponse, now: number): number | null {
  if (comanda.estado !== 'LISTO') return null
  const listoTs = comanda.listoAt ? Date.parse(comanda.listoAt) : null
  if (!Number.isFinite(listoTs as number)) return null
  return minutosDesde(listoTs as number, now)
}
