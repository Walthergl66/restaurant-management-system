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
