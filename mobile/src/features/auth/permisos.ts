import type { UsuarioInfo } from './types';

/**
 * Política única de acceso a la atención de mesas; el backend valida cada
 * operación. Se resuelve por PERMISO (no por nombre de rol): cualquier
 * empleado con `pedidos:crear` puede atender, sea cual sea su rol.
 */
export function puedeAtenderMesas(usuario: UsuarioInfo | null): boolean {
  return !!usuario && !!usuario.permisos?.includes('pedidos:crear');
}

/**
 * Política de permisos para operar en reparto. El rol DELIVERY puede abrir la
 * sección para ver su estado; este permiso habilita las operaciones y el
 * backend comprueba además si el repartidor está habilitado.
 */
export function puedeRepartir(usuario: UsuarioInfo | null): boolean {
  return !!usuario && !!usuario.permisos?.includes('delivery:mis-entregas');
}

/**
 * Política para enviar un domicilio listo a entrega (cocina o mesero, desde el mostrador). Se resuelve por
 * PERMISO; el backend valida igualmente cada operación.
 */
export function puedeDespachar(usuario: UsuarioInfo | null): boolean {
  return !!usuario && !!usuario.permisos?.includes('pedidos:despachar');
}

/**
 * Política para consultar el efectivo que los repartidores deben al cajero (solo lectura). Se resuelve por PERMISO; el
 * backend valida igualmente la consulta.
 */
export function puedeVerEfectivoRepartidores(usuario: UsuarioInfo | null): boolean {
  return !!usuario && !!usuario.permisos?.includes('pagos:rendiciones-ver');
}

/**
 * Política de acceso a la pantalla de cocina (marcar comandas en preparación/listas).
 * La cocina no es un rol propio: se identifica por el permiso `pedidos:estado-preparacion`.
 */
export function puedeOperarCocina(usuario: UsuarioInfo | null): boolean {
  return !!usuario && !!usuario.permisos?.includes('pedidos:estado-preparacion');
}
