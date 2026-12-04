/**
 * Estado de acceso del repartidor a su sección. Es lógica pura (sin React ni red) para probarla con `node --test`.
 */

/**
 * ¿La respuesta del backend significa "este repartidor aún no puede operar"?
 *  - 403: el usuario no figura como repartidor.
 *  - 422 con "habilitado": figura, pero está PENDIENTE de habilitar o SUSPENDIDO.
 * En ambos casos la pantalla muestra el aviso dedicado en lugar de un mensaje de error genérico.
 */
export function esRepartidorNoHabilitado(status: number, mensaje?: string | null): boolean {
  if (status === 403) return true;
  return status === 422 && /habilitad/i.test(mensaje ?? '');
}

/** ¿El backend dice que la cuenta del repartidor está suspendida (y no solo pendiente de habilitar)? */
export function esRepartidorSuspendido(mensaje?: string | null): boolean {
  return /suspendid/i.test(mensaje ?? '');
}

/** Aviso que ve el repartidor cuando no puede operar. */
export function avisoNoHabilitado(suspendido: boolean): { titulo: string; texto: string } {
  return suspendido
    ? {
        titulo: 'Tu cuenta está suspendida',
        texto: 'Un administrador suspendió tu acceso para repartir. Contáctalo si crees que es un error.',
      }
    : {
        titulo: 'Aún no estás habilitado para repartir',
        texto: 'Un administrador debe habilitarte para que puedas tomar y ver pedidos.',
      };
}
