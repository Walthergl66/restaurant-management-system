/**
 * Zona de entrega vista desde el mapa del cliente. Lógica pura (sin React ni red) para probarla con `node --test`.
 * La app NO calcula distancias ni decide si un punto está dentro: lo pregunta al backend y solo presenta la
 * respuesta.
 */

import type { CoberturaPunto } from '@/features/pedidos';

export type { CoberturaPunto };

export interface MensajeCobertura {
  tipo: 'dentro' | 'fuera';
  texto: string;
}

/** "2,3 km": coma decimal y un decimal. */
export function formatearKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

/**
 * Texto que se muestra bajo el mapa al mover el marcador. Sin zona configurada (o sin respuesta) no se muestra
 * nada: no hay límite que comunicar.
 */
export function mensajeCobertura(cobertura: CoberturaPunto | null): MensajeCobertura | null {
  if (!cobertura || cobertura.radioKm == null) return null;
  if (cobertura.dentro) {
    return {
      tipo: 'dentro',
      texto: cobertura.distanciaKm != null ? `Entregamos aquí · ${formatearKm(cobertura.distanciaKm)}` : 'Entregamos aquí',
    };
  }
  return { tipo: 'fuera', texto: `Fuera de la zona de entrega (máximo ${formatearKm(cobertura.radioKm)})` };
}

/** Solo se impide confirmar un punto cuando el backend dijo que está fuera de la zona. */
export function puedeConfirmarPunto(cobertura: CoberturaPunto | null): boolean {
  return cobertura == null || cobertura.dentro;
}
