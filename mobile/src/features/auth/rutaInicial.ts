import { puedeAtenderMesas, puedeOperarCocina, puedeRepartir } from './permisos.ts';
import type { UsuarioInfo } from './types';

/** Grupos de rutas de la app: uno por tipo de usuario. */
export type GrupoInicio = '/(delivery)' | '/(kitchen)' | '/(waiter)' | '/(tabs)';

/**
 * Pantalla inicial para cada usuario. DELIVERY siempre entra a su sección para
 * que la app pueda mostrar su estado operativo; los permisos siguen controlando
 * las operaciones en el backend. Para los demás roles, el destino se resuelve
 * por permiso. Prioridad: repartidor > mesero > cocina > cliente.
 */
export function grupoInicio(usuario: UsuarioInfo | null): GrupoInicio {
  if (usuario?.rol === 'DELIVERY' || puedeRepartir(usuario)) return '/(delivery)';
  if (puedeAtenderMesas(usuario)) return '/(waiter)';
  if (puedeOperarCocina(usuario)) return '/(kitchen)';
  return '/(tabs)';
}
