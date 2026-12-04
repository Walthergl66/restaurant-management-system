/**
 * Código de pedido para mostrar en pantalla. El código completo (p. ej. MOB-MX8NVKVWVGV85G) es la clave
 * que usa el backend y no cambia; aquí solo se abrevia a los últimos 6 caracteres, que son aleatorios.
 */
export function codigoCorto(codigo: string | null | undefined): string {
  if (!codigo) return '';
  return codigo.length <= 8 ? codigo : codigo.slice(-6);
}
