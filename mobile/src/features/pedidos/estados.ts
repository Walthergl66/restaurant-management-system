/**
 * Estados del pedido del cliente y reglas de presentación que dependen de ellos. Lógica pura (sin React ni red)
 * para probarla con `node --test`. Espejo de `EstadoPedidoCliente` del backend.
 */

export const ESTADOS_PEDIDO = [
  'BORRADOR',
  'CONFIRMADO',
  'EN_PREPARACION',
  'LISTO',
  'ENVIADO',
  'ENTREGADO',
  'ANULADO',
] as const;

export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Texto con el que se nombra cada estado en las pantallas del cliente. */
export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  BORRADOR: 'Borrador',
  CONFIRMADO: 'Confirmado',
  EN_PREPARACION: 'En preparación',
  LISTO: 'Listo',
  ENVIADO: 'Enviado para entrega',
  ENTREGADO: 'Entregado',
  ANULADO: 'Anulado',
};

/** Dígitos del PIN de entrega de un domicilio. */
export const LONGITUD_PIN_ENTREGA = 4;

/** Estados en los que el pedido aún está en curso (puede seguir cambiando). */
const ESTADOS_ACTIVOS: readonly string[] = ['BORRADOR', 'CONFIRMADO', 'EN_PREPARACION', 'LISTO', 'ENVIADO'];

/** Estados en los que un domicilio tiene un PIN de entrega vigente (el mismo criterio que el backend). */
const ESTADOS_CON_PIN: readonly string[] = ['CONFIRMADO', 'EN_PREPARACION', 'LISTO', 'ENVIADO'];

export function etiquetaEstado(estado: string): string {
  return (ETIQUETA_ESTADO as Record<string, string>)[estado] ?? estado;
}

/** Un pedido es "activo" mientras no esté cerrado (ENTREGADO o ANULADO). */
export function esEstadoActivo(estado: string): boolean {
  return ESTADOS_ACTIVOS.includes(estado);
}

/** ¿Debe la pantalla pedir y mostrar el PIN de entrega? Solo domicilios en curso. */
export function debeMostrarPin(estado: string, metodoEntrega: string | null | undefined): boolean {
  return (metodoEntrega ?? '').toUpperCase() === 'DOMICILIO' && ESTADOS_CON_PIN.includes(estado);
}

/** El PIN solo se muestra si tiene el formato esperado (4 dígitos); cualquier otra cosa se descarta. */
export function pinParaMostrar(valor: unknown): string | null {
  return typeof valor === 'string' && /^\d{4}$/.test(valor) ? valor : null;
}
