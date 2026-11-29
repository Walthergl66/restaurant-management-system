/**
 * Zona de entrega a domicilio: radio máximo en kilómetros, medido en línea recta desde el restaurante. Lógica pura
 * (sin React ni red) para probarla con `node --test`. La regla que manda es la del backend; aquí solo se interpreta
 * lo que escribe el administrador y se prepara lo que dibuja el mapa.
 */

/** Mismo tope que el backend. */
export const RADIO_MAX_KM = 500

export type RadioInterpretado = { ok: true; km: number | null } | { ok: false; error: string }

/**
 * Interpreta el texto del campo de radio. Vacío significa "sin límite" (`km: null`). Acepta coma o punto decimal y
 * redondea a dos decimales, igual que el backend.
 */
export function interpretarRadio(texto: string): RadioInterpretado {
  const limpio = texto.trim().replace(',', '.')
  if (limpio === '') return { ok: true, km: null }
  if (!/^\d+(\.\d+)?$/.test(limpio)) {
    return { ok: false, error: 'Escribe solo números, por ejemplo 5 o 7,5' }
  }
  const km = Math.round(Number(limpio) * 100) / 100
  if (km <= 0) return { ok: false, error: 'El radio debe ser mayor que cero' }
  if (km > RADIO_MAX_KM) return { ok: false, error: `El radio no puede superar ${RADIO_MAX_KM} km` }
  return { ok: true, km }
}

/** Radio en metros para dibujar el círculo en el mapa. */
export function radioEnMetros(km: number): number {
  return km * 1000
}

/** "Sin límite" o los kilómetros con coma decimal ("7,5 km"). */
export function etiquetaRadio(km: number | null | undefined): string {
  if (km == null) return 'Sin límite'
  return `${String(km).replace('.', ',')} km`
}
