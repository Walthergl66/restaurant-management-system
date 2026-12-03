export type EstadoImpresion = 'PENDIENTE' | 'ENVIADO' | 'FALLIDO'

/** Aviso de impresión de una comanda: crítico si falló, informativo si sigue en cola, nada si ya salió o no hay orden. */
export function avisoImpresion(comanda: { impresion?: EstadoImpresion | null }): { texto: string; critico: boolean } | null {
  if (comanda.impresion === 'FALLIDO') return { texto: 'No se imprimió', critico: true }
  if (comanda.impresion === 'PENDIENTE') return { texto: 'Imprimiendo…', critico: false }
  return null
}
