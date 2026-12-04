/**
 * Zona de entrega vista desde el mapa del cliente. Lógica pura (sin React ni red).
 * La decisión definitiva la toma el backend; aquí solo se presenta.
 */

import type { CoberturaPunto } from '@/features/pedidos';

export type { CoberturaPunto };

export interface MensajeCobertura {
  tipo: 'dentro' | 'fuera' | 'info';
  texto: string;
}

export function formatearKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function mensajeCobertura(cobertura: CoberturaPunto | null, cargando = false): MensajeCobertura | null {
  if (cargando) return { tipo: 'info', texto: 'Verificando cobertura…' };
  if (!cobertura) return null;
  if (cobertura.available) {
    const extra = cobertura.distanciaKm != null ? ` · ${formatearKm(cobertura.distanciaKm)}` : '';
    return { tipo: 'dentro', texto: `Entregamos aquí${extra}` };
  }
  if (cobertura.reason === 'OUTSIDE_COVERAGE') {
    const max = cobertura.radioKm != null ? ` (máximo ${formatearKm(cobertura.radioKm)})` : '';
    return { tipo: 'fuera', texto: `Fuera de la zona de entrega${max}` };
  }
  if (cobertura.reason === 'DELIVERY_DISABLED') {
    return { tipo: 'fuera', texto: 'Las entregas a domicilio están desactivadas por el momento.' };
  }
  if (cobertura.reason === 'COVERAGE_NOT_CONFIGURED') {
    return { tipo: 'fuera', texto: 'La cobertura a domicilio no está disponible por el momento.' };
  }
  if (cobertura.reason === 'INVALID_LOCATION') {
    return { tipo: 'info', texto: 'Selecciona una ubicación válida para verificar la cobertura.' };
  }
  return { tipo: 'fuera', texto: cobertura.message || 'No realizamos entregas a esta dirección.' };
}

export function puedeConfirmarPunto(cobertura: CoberturaPunto | null): boolean {
  return cobertura?.available === true;
}
