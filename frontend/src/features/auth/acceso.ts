/**
 * Control de acceso por canal web. La autorización fina por operación se
 * mantiene en backend; este módulo centraliza la política de canal/ruta inicial.
 */
import {
  MENSAJE_SOLO_MOVIL,
  puedeUsarWeb as puedeUsarWebPorRol,
  ROLES_WEB as ROLES_WEB_CENTRAL,
  rutaInicialPorRol,
  SoloMovilError,
} from '@/shared/lib/rbac'

export const ROLES_WEB: string[] = [...ROLES_WEB_CENTRAL]

export { MENSAJE_SOLO_MOVIL, SoloMovilError, rutaInicialPorRol }

/** Compatibilidad: recibe el usuario autenticado o su rol. */
export function puedeUsarWeb(user: { rol?: string | null } | string | null | undefined): boolean {
  if (typeof user === 'string' || user == null) return puedeUsarWebPorRol(user as string | null | undefined)
  return puedeUsarWebPorRol(user.rol)
}
