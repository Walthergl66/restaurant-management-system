import axios from 'axios'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function fmt(n?: number | null) {
  return `$${(n ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
}

export function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export function getTurno() {
  const h = new Date().getHours()
  if (h >= 6 && h < 14) return 'Turno mañana'
  if (h >= 14 && h < 22) return 'Turno tarde'
  return 'Turno nocturno'
}

/**
 * Extrae el mensaje legible de un error del backend (ProblemDetail RFC 7807).
 * El backend responde `{ title, detail, fieldErrors? }`; los errores de
 * validación traen los detalles en `fieldErrors`.
 */
export function isNetworkError(e: unknown): boolean {
  return axios.isAxiosError(e) && !e.response && (e.code === 'ERR_NETWORK' || e.message === 'Network Error')
}

export function errMsg(e: unknown, fallback = 'Ocurrió un problema al cargar la información.'): string {
  if (axios.isAxiosError(e)) {
    const status = e.response?.status
    const data = e.response?.data as { detail?: string; title?: string; fieldErrors?: Record<string, string> } | undefined
    const fieldErrors = data?.fieldErrors
    if (fieldErrors && Object.keys(fieldErrors).length > 0) {
      return Object.values(fieldErrors).join('. ')
    }
    if (status === 401) return 'Tu sesión ha expirado. Vuelve a iniciar sesión.'
    if (status === 403) return 'No tienes permisos para realizar esta operación.'
    if (status === 404) {
      const detail = String(data?.detail || data?.title || '')
      if (/no static resource|not found/i.test(detail) || !detail) return 'Esta función no está disponible en este momento.'
      return 'No se encontró la información solicitada.'
    }
    if (status && status >= 500) return 'No pudimos completar la consulta. Intenta nuevamente en unos momentos.'
    if (isNetworkError(e)) return 'No se pudo establecer comunicación con el servidor. Comprueba la conexión e inténtalo nuevamente.'
    if (status === 400 || status === 409 || status === 422) {
      const detail = data?.detail || data?.title
      if (detail && !/exception|stacktrace|sql|org\.|java\./i.test(String(detail))) return String(detail)
      return fallback
    }
  }
  return fallback
}

export const ESTADO_PEDIDO: Record<string, { label: string; badge: string }> = {
  BORRADOR:        { label: 'Nuevo',      badge: 'badge-nuevo' },
  CONFIRMADO:      { label: 'Confirmado', badge: 'badge-confirmado' },
  EN_PREPARACION:  { label: 'Preparando', badge: 'badge-preparacion' },
  LISTO:           { label: 'Listo',      badge: 'badge-listo' },
  ENVIADO:         { label: 'Enviado',    badge: 'badge-confirmado' },
  ENTREGADO:       { label: 'Entregado',  badge: 'badge-entregado' },
  ANULADO:         { label: 'Anulado',    badge: 'badge-cancelado' },
}

export const ESTADO_MESA: Record<string, { label: string; badge: string }> = {
  LIBRE:     { label: 'Libre',     badge: 'badge-listo' },
  OCUPADA:   { label: 'Ocupada',   badge: 'badge-preparacion' },
  RESERVADA: { label: 'Reservada', badge: 'badge-confirmado' },
  INACTIVA:  { label: 'Inactiva',  badge: 'badge-cancelado' },
}

export const METODOS_PAGO: { value: string; label: string }[] = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'TARJETA', label: 'Tarjeta' },
  { value: 'TRANSFERENCIA', label: 'Transferencia' },
  { value: 'OTRO', label: 'Otro' },
]

/** True si el instante es de un día anterior al de hoy (hora local): ese cobro ya no se permite. */
export function pasoElDia(instante?: string | null): boolean {
  if (!instante) return false
  const d = new Date(instante)
  if (Number.isNaN(d.getTime())) return false
  const hoy = new Date()
  return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate() < hoy.getFullYear() * 10000 + hoy.getMonth() * 100 + hoy.getDate()
}

export const MENSAJE_PASO_EL_DIA = 'Pasó el día: ya no se puede cobrar'
