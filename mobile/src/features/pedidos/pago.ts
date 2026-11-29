/**
 * Métodos de pago que ofrece el checkout. Lógica pura (sin React ni red) para probarla con `node --test`. Qué
 * métodos se aceptan lo decide el backend (`condiciones.metodosPagoHabilitados`); la app solo los presenta y marca
 * como "Próximamente" los que aún no están disponibles (hoy, la tarjeta).
 */

export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';

export interface OpcionPago {
  metodo: MetodoPago;
  label: string;
  habilitado: boolean;
  /** Aviso bajo la opción cuando no está disponible. */
  nota?: string;
}

/** Orden y nombre con los que se muestran. */
const CONOCIDOS: { metodo: MetodoPago; label: string }[] = [
  { metodo: 'EFECTIVO', label: 'Efectivo' },
  { metodo: 'TRANSFERENCIA', label: 'Transferencia' },
  { metodo: 'TARJETA', label: 'Tarjeta' },
];

/**
 * Opciones de pago a mostrar. Mientras no se conocen las condiciones del backend (`habilitados` nulo) solo se
 * ofrece el efectivo, que es el método que siempre está disponible.
 */
export function opcionesDePago(habilitados: readonly string[] | null | undefined): OpcionPago[] {
  const permitidos = new Set((habilitados ?? ['EFECTIVO']).map(m => m.trim().toUpperCase()));
  return CONOCIDOS.map(({ metodo, label }) => {
    const habilitado = permitidos.has(metodo);
    return habilitado ? { metodo, label, habilitado } : { metodo, label, habilitado, nota: 'Próximamente' };
  });
}
