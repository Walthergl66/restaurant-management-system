/**
 * Umbrales provisionales de cocina (pendientes de confirmación por el restaurante).
 * Centralizados para evitar valores dispersos en componentes.
 */
export const KITCHEN_THRESHOLDS_MIN = {
  preparacionAviso: 10,
  preparacionRetraso: 15,
  esperaListaAviso: 5,
  esperaListaRetraso: 10,
} as const

export type Urgencia = 'ok' | 'aviso' | 'retraso' | 'sin-tiempo'
