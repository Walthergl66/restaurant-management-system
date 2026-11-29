/** Efectivo que el repartidor cobra contra entrega. Lógica pura; el importe y la rendición los calcula el backend. */

import type { EfectivoPorRendir } from './types';

/** Importe con dos decimales: "$14.00". */
export function dinero(monto: number): string {
  return `$${monto.toFixed(2)}`;
}

/** Aviso para el repartidor: lo que debe cobrar al cliente al entregar (nada si ya está pagado o no hay importe). */
export function textoACobrar(montoACobrar: number | null | undefined): string | null {
  return montoACobrar != null && montoACobrar > 0 ? `Cobra ${dinero(montoACobrar)} en efectivo` : null;
}

/** Lo que el repartidor debe aún al cajero. */
export function totalPorRendir(efectivo: EfectivoPorRendir | null | undefined): number {
  return efectivo?.total ?? 0;
}
