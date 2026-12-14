import { puedeAtenderMesas, puedeOperarCocina, puedeRepartir } from './permisos.ts';
import type { UsuarioInfo } from './types';

/**
 * Reglas de la sesión en el móvil. Lógica pura (sin React ni red) para probarla con `node --test`.
 * El backend invalida los accesos al cambiar rol/permisos y revoca la sesión al desactivar la cuenta;
 * la app lo comprueba cada `INTERVALO_VERIFICACION_MS` y al volver al primer plano.
 */

export const INTERVALO_VERIFICACION_MS = 15_000;

/** Por qué se cerró la sesión sin que el usuario lo pidiera. */
export type MotivoCierre = 'desactivada' | 'web' | 'expirada';

export const MOTIVOS_CIERRE: Record<MotivoCierre, string> = {
  desactivada: 'Tu cuenta fue desactivada. Si crees que es un error, contacta a un administrador.',
  web: 'Tu cuenta ahora se usa desde el panel web. Ingresa desde una computadora.',
  expirada: 'Tu sesión terminó. Inicia sesión de nuevo.',
};

/**
 * La app móvil es para cliente, mesero, cocina y repartidor (ver docs/producto/canales-y-roles.md).
 * Administrador, cajero y cualquier otra cuenta sin permisos de operación móvil usan la web.
 */
export function puedeUsarMovil(usuario: UsuarioInfo | null): boolean {
  if (!usuario || !usuario.activo) return false;
  if (usuario.rol === 'CLIENTE' || usuario.rol === 'DELIVERY') return true;
  if (usuario.rol === 'ADMIN' || usuario.rol === 'CAJERO') return false;
  return puedeRepartir(usuario) || puedeAtenderMesas(usuario) || puedeOperarCocina(usuario);
}

/** Si los datos de la cuenta que afectan a la app cambiaron (rol, permisos, estado o nombre). */
export function cuentaCambio(antes: UsuarioInfo | null, ahora: UsuarioInfo): boolean {
  if (!antes) return true;
  const permisos = (u: UsuarioInfo) => [...(u.permisos ?? [])].sort().join(',');
  return antes.id !== ahora.id
    || antes.rol !== ahora.rol
    || antes.activo !== ahora.activo
    || antes.nombre !== ahora.nombre
    || permisos(antes) !== permisos(ahora);
}

/** Motivo a partir del detalle con que el backend rechaza renovar la sesión. */
export function motivoDeRechazo(detalle: string | undefined): MotivoCierre {
  return /desactivad/i.test(detalle ?? '') ? 'desactivada' : 'expirada';
}
