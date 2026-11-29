/**
 * Rendición del efectivo que cobran los repartidores. Lógica pura (sin React ni red) para probarla con `node --test`. Las
 * reglas que mandan son las del backend; aquí solo se interpreta lo que escribe el cajero.
 */

export type RecepcionInterpretada =
  | { ok: true; montoRecibido: number; difiere: boolean; motivo?: string }
  | { ok: false; error: string }

const mismoMonto = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100)

/**
 * Interpreta el monto que el cajero recibió del repartidor. Vacío significa "recibí lo cobrado". Si el monto difiere
 * de lo cobrado hay que indicar el motivo (el backend también lo exige).
 */
export function interpretarRecepcion(montoTexto: string, motivoTexto: string, cobrado: number): RecepcionInterpretada {
  const limpio = montoTexto.trim().replace(',', '.')
  if (limpio === '') return { ok: true, montoRecibido: cobrado, difiere: false }
  if (!/^\d+(\.\d+)?$/.test(limpio)) return { ok: false, error: 'Escribe solo números, por ejemplo 14 o 13,50' }
  const monto = Math.round(Number(limpio) * 100) / 100
  if (mismoMonto(monto, cobrado)) return { ok: true, montoRecibido: cobrado, difiere: false }
  const motivo = motivoTexto.trim()
  if (motivo === '') return { ok: false, error: 'El monto difiere de lo cobrado: indica el motivo' }
  return { ok: true, montoRecibido: monto, difiere: true, motivo }
}

/** Suma de lo que deben todos los repartidores. */
export function totalDeRendiciones(grupos: { total: number }[]): number {
  return Math.round(grupos.reduce((suma, g) => suma + g.total, 0) * 100) / 100
}

/** Cómo se entrega el pedido, en palabras para el cajero. */
export function etiquetaEntrega(entrega: string): string {
  return entrega === 'DOMICILIO' ? 'Domicilio' : 'Retiro en el local'
}

/** Métodos con los que el cajero puede cobrar en caja: los habilitados, menos el efectivo de un domicilio (lo cobra el repartidor). */
export function metodosParaCobrar(entrega: string, habilitados: string[]): string[] {
  return ['EFECTIVO', 'TRANSFERENCIA'].filter(m => habilitados.includes(m) && !(entrega === 'DOMICILIO' && m === 'EFECTIVO'))
}

/** Método que se propone al cobrar: el que eligió el cliente si se puede usar; si no, el primero disponible ('' si no hay). */
export function metodoInicial(elegidoPorCliente: string, disponibles: string[]): string {
  return disponibles.includes(elegidoPorCliente) ? elegidoPorCliente : (disponibles[0] ?? '')
}
