import type { ComandaResponse } from '@/features/comandas/types'

export function tsRecepcion(comanda: ComandaResponse): number | null {
  if (!comanda.createdAt) return null
  const t = Date.parse(comanda.createdAt)
  return Number.isFinite(t) ? t : null
}

export function compararFifo(a: ComandaResponse, b: ComandaResponse): number {
  const ta = tsRecepcion(a)
  const tb = tsRecepcion(b)
  if (ta != null && tb != null && ta !== tb) return ta - tb
  if (ta != null && tb == null) return -1
  if (ta == null && tb != null) return 1
  // criterio secundario estable
  return a.id - b.id
}

export function ordenarFifo(comandas: ComandaResponse[]): ComandaResponse[] {
  return [...comandas].sort(compararFifo)
}

export function tieneTimestampVerificable(comanda: ComandaResponse): boolean {
  return tsRecepcion(comanda) != null
}
