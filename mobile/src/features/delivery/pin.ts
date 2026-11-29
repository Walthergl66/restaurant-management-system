/**
 * PIN de entrega: 4 dígitos que el cliente le dice al repartidor al recibir su pedido. Lógica pura (sin React
 * ni red) para probarla con `node --test`. La verificación real la hace el backend.
 */

export const LONGITUD_PIN = 4;

/** Deja solo los dígitos que se tecleen o peguen y recorta a 4. */
export function limpiarPin(texto: string | null | undefined): string {
  return (texto ?? '').replace(/\D/g, '').slice(0, LONGITUD_PIN);
}

/** ¿Ya se puede enviar? Exactamente 4 dígitos. */
export function esPinValido(pin: string | null | undefined): boolean {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}
