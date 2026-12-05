/**
 * Estado de acceso del repartidor a su secci?n. L?gica pura (sin React ni red) para probarla con `node --test`.
 */

export type MotivoAccesoRepartidor =
  | 'perfil_inexistente'
  | 'deshabilitado'
  | 'suspendido'
  | 'permisos_insuficientes'
  | 'cuenta_inactiva'
  | 'sesion_expirada'
  | 'conexion'
  | 'servidor'
  | null;

export interface AvisoAcceso {
  titulo: string;
  texto: string;
  puedeReintentar: boolean;
}

function contiene(texto: string | null | undefined, patron: RegExp): boolean {
  return patron.test(texto ?? '');
}

/** Clasifica un fallo de API para la secci?n de reparto. */
export function motivoAccesoRepartidor(status: number, mensaje?: string | null): MotivoAccesoRepartidor {
  const msg = (mensaje ?? '').trim();

  if (status === 0) return 'conexion';
  if (status === 401) return 'sesion_expirada';
  if (status >= 500) return 'servidor';

  if (status === 403) {
    // Spring Security devuelve 403 gen?rico para falta de permisos; no confundir con "no habilitado".
    if (contiene(msg, /perfil|no es un repartidor|no est? configurado/i)) return 'perfil_inexistente';
    if (contiene(msg, /suspendid/i)) return 'suspendido';
    if (contiene(msg, /habilitad/i)) return 'deshabilitado';
    return 'permisos_insuficientes';
  }

  if (status === 422) {
    if (contiene(msg, /perfil.*no.*configur|no est? configurad|a?n no est? configurado/i)) return 'perfil_inexistente';
    if (contiene(msg, /suspendid/i)) return 'suspendido';
    if (contiene(msg, /no est? habilitado|habilitad/i)) return 'deshabilitado';
    if (contiene(msg, /permisos de reparto|no tienes permisos/i)) return 'permisos_insuficientes';
    if (contiene(msg, /cuenta.*inactiv|inactiva/i)) return 'cuenta_inactiva';
    return null;
  }

  return null;
}

/** Compatibilidad: casos donde debe mostrarse bloqueo de estado de repartidor (no error gen?rico). */
export function esRepartidorNoHabilitado(status: number, mensaje?: string | null): boolean {
  const motivo = motivoAccesoRepartidor(status, mensaje);
  return motivo === 'perfil_inexistente' || motivo === 'deshabilitado' || motivo === 'suspendido' || motivo === 'permisos_insuficientes' || motivo === 'cuenta_inactiva';
}

/** ?La cuenta est? suspendida? */
export function esRepartidorSuspendido(mensaje?: string | null): boolean {
  return /suspendid/i.test(mensaje ?? '');
}

export function avisoAccesoRepartidor(status: number, mensaje?: string | null): AvisoAcceso | null {
  const motivo = motivoAccesoRepartidor(status, mensaje);
  switch (motivo) {
    case 'perfil_inexistente':
      return {
        titulo: 'Perfil de repartidor no configurado',
        texto: 'Tu perfil de repartidor a?n no est? configurado. Contacta con un administrador.',
        puedeReintentar: true,
      };
    case 'suspendido':
      return {
        titulo: 'Tu cuenta de repartidor est? suspendida',
        texto: 'Un administrador suspendi? tu cuenta de repartidor. No podr?s tomar ni ver pedidos hasta que sea reactivada.',
        puedeReintentar: true,
      };
    case 'deshabilitado':
      return {
        titulo: 'A?n no est?s habilitado para repartir',
        texto: 'Un administrador debe habilitarte para que puedas tomar y ver pedidos.',
        puedeReintentar: true,
      };
    case 'permisos_insuficientes':
      return {
        titulo: 'Sin permisos para esta funci?n',
        texto: 'No tienes permisos para acceder a esta funci?n.',
        puedeReintentar: false,
      };
    case 'cuenta_inactiva':
      return {
        titulo: 'Cuenta inactiva',
        texto: 'Tu cuenta de usuario est? inactiva. Contacta con un administrador.',
        puedeReintentar: false,
      };
    case 'sesion_expirada':
      return {
        titulo: 'Sesi?n expirada',
        texto: 'Tu sesi?n expir?. Vuelve a iniciar sesi?n.',
        puedeReintentar: false,
      };
    case 'conexion':
      return {
        titulo: 'Error de conexi?n',
        texto: 'No pudimos consultar tu estado. Intenta nuevamente.',
        puedeReintentar: true,
      };
    case 'servidor':
      return {
        titulo: 'Error del servidor',
        texto: 'No pudimos consultar tu estado. Intenta nuevamente.',
        puedeReintentar: true,
      };
    default:
      return null;
  }
}

/** Compatibilidad con pantallas existentes. */
export function avisoNoHabilitado(suspendido: boolean): { titulo: string; texto: string } {
  const aviso = avisoAccesoRepartidor(422, suspendido ? 'suspendida' : 'no est? habilitado');
  return { titulo: aviso?.titulo ?? '', texto: aviso?.texto ?? '' };
}
