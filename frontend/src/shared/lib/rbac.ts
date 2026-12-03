export type RolCodigo = 'ADMIN' | 'CAJERO' | 'COCINA' | 'MESERO' | 'DELIVERY' | 'CLIENTE'

export type Canal = 'web' | 'mobile'

export interface RolDef {
  codigo: RolCodigo
  label: string
  descripcion: string
  categoria: 'ADMIN' | 'EMPLEADO' | 'CLIENTE' | 'DELIVERY'
  canales: Canal[]
  /** Si un administrador puede asignarlo a cuentas humanas desde el panel. */
  asignablePorAdmin: boolean
  /** Si puede administrar sus funcionalidades/permisos por usuario. */
  configurable: boolean
  rutaInicialWeb: string | null
}

export const ROLES: Record<RolCodigo, RolDef> = {
  ADMIN: {
    codigo: 'ADMIN',
    label: 'Administrador',
    descripcion: 'Administra el sistema, usuarios, catálogo, reportes y supervisión general.',
    categoria: 'ADMIN',
    canales: ['web'],
    asignablePorAdmin: false,
    configurable: false,
    rutaInicialWeb: '/dashboard',
  },
  CAJERO: {
    codigo: 'CAJERO',
    label: 'Cajero',
    descripcion: 'Opera caja, cobros, cuentas, comprobantes y reportes autorizados.',
    categoria: 'EMPLEADO',
    canales: ['web'],
    asignablePorAdmin: true,
    configurable: true,
    rutaInicialWeb: '/dashboard',
  },
  COCINA: {
    codigo: 'COCINA',
    label: 'Cocina',
    descripcion: 'Prepara comandas y gestiona el estado operativo de cocina.',
    categoria: 'EMPLEADO',
    // Phase 4 habilita web; mientras tanto conserva el comportamiento actual.
    canales: ['mobile'],
    asignablePorAdmin: true,
    configurable: true,
    rutaInicialWeb: '/cocina',
  },
  MESERO: {
    codigo: 'MESERO',
    label: 'Mesero',
    descripcion: 'Toma pedidos y atiende mesas desde la aplicación móvil.',
    categoria: 'EMPLEADO',
    canales: ['mobile'],
    asignablePorAdmin: true,
    configurable: true,
    rutaInicialWeb: null,
  },
  DELIVERY: {
    codigo: 'DELIVERY',
    label: 'Repartidor',
    descripcion: 'Entrega pedidos a domicilio desde la aplicación móvil.',
    categoria: 'DELIVERY',
    canales: ['mobile'],
    asignablePorAdmin: false,
    configurable: false,
    rutaInicialWeb: null,
  },
  CLIENTE: {
    codigo: 'CLIENTE',
    label: 'Cliente',
    descripcion: 'Realiza pedidos y consulta su historial desde la aplicación móvil.',
    categoria: 'CLIENTE',
    canales: ['mobile'],
    asignablePorAdmin: false,
    configurable: false,
    rutaInicialWeb: null,
  },
}

export const ROLES_HUMANOS: RolCodigo[] = ['ADMIN', 'CAJERO', 'COCINA', 'MESERO', 'DELIVERY', 'CLIENTE']
export const ROLES_WEB: RolCodigo[] = ROLES_HUMANOS.filter((r) => ROLES[r].canales.includes('web'))
export const ROLES_ACCESO_TOTAL: RolCodigo[] = ['ADMIN']

/** Identidades técnicas/servicio no asignables como personal humano. */
export const ROLES_TECNICOS = ['IMPRESION'] as const

export function esRolConocido(rol?: string | null): rol is RolCodigo {
  return !!rol && rol in ROLES
}

export function esRolTecnico(rol?: string | null): boolean {
  return !!rol && (ROLES_TECNICOS as readonly string[]).includes(rol)
}

export function puedeUsarWeb(rol?: string | null): boolean {
  return esRolConocido(rol) && ROLES[rol].canales.includes('web')
}

export function rutaInicialPorRol(rol?: string | null): string {
  if (esRolConocido(rol)) return ROLES[rol].rutaInicialWeb ?? '/login'
  return '/login'
}

export const RUTAS_INICIALES_CANDIDATAS: Record<RolCodigo, string[]> = {
  ADMIN: ['/dashboard', '/pedidos', '/usuarios'],
  CAJERO: ['/caja', '/cuentas', '/cobros', '/dashboard'],
  COCINA: ['/cocina'],
  MESERO: [],
  DELIVERY: [],
  CLIENTE: [],
}

export const PERMISOS_POR_RUTA: Array<{ prefix: string; permisos: string[] }> = [
  { prefix: '/dashboard', permisos: [] }, // acceso autenticado web; contenido interno ya se filtra
  { prefix: '/pedidos', permisos: ['pedidos:ver'] },
  { prefix: '/comandas', permisos: ['comandas:ver'] },
  { prefix: '/mesas', permisos: ['mesas:gestionar'] },
  { prefix: '/cuentas', permisos: ['cuentas:ver'] },
  { prefix: '/cobros', permisos: ['pagos:cobrar', 'pagos:rendiciones-ver'] },
  { prefix: '/caja', permisos: ['caja:movimientos'] },
  { prefix: '/productos', permisos: ['catalogo:ver'] },
  { prefix: '/usuarios', permisos: ['usuarios:ver'] },
  { prefix: '/anulaciones', permisos: ['anulaciones:solicitar', 'anulaciones:aprobar'] },
  { prefix: '/reportes', permisos: ['reportes:ver'] },
  { prefix: '/entregas', permisos: ['delivery:asignaciones-gestionar'] },
  { prefix: '/auditoria', permisos: ['auditoria:ver'] },
  { prefix: '/cocina', permisos: ['comandas:ver'] },
]

export function permisosRequeridosParaRuta(pathname: string): string[] | null {
  const match = PERMISOS_POR_RUTA
    .filter((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0]
  return match ? match.permisos : null
}

export function puedeAccederRuta(user: { rol?: string | null; permisos?: string[] | null } | null | undefined, pathname: string): boolean {
  if (!user) return false
  if (!puedeUsarWeb(user.rol)) return pathname.startsWith('/login')
  const requeridos = permisosRequeridosParaRuta(pathname)
  if (requeridos === null) return false
  if (requeridos.length === 0) return true
  if (user.rol && ROLES_ACCESO_TOTAL.includes(user.rol as RolCodigo)) return true
  return requeridos.some((p) => user.permisos?.includes(p))
}

export function resolverRutaInicial(user: { rol?: string | null; permisos?: string[] | null } | null | undefined): string {
  if (!user?.rol || !esRolConocido(user.rol)) return '/login'
  const candidatas = RUTAS_INICIALES_CANDIDATAS[user.rol]
  for (const ruta of candidatas) {
    if (puedeAccederRuta(user, ruta)) return ruta
  }
  return '/login'
}

export function etiquetaRol(rol?: string | null): string {
  if (!rol) return 'Sin rol'
  if (esRolConocido(rol)) return ROLES[rol].label
  if (esRolTecnico(rol)) return 'Impresión (técnico)'
  return rol.charAt(0) + rol.slice(1).toLowerCase()
}

export function descripcionRol(rol?: string | null): string {
  if (!rol) return ''
  if (esRolConocido(rol)) return ROLES[rol].descripcion
  if (esRolTecnico(rol)) return 'Identidad técnica de servicio para impresión automática. No es un rol de personal.'
  return ''
}

export const MENSAJE_SOLO_MOVIL = 'Esta cuenta usa la aplicación móvil. Ingresa desde la app.'

export class SoloMovilError extends Error {
  constructor() {
    super(MENSAJE_SOLO_MOVIL)
    this.name = 'SoloMovilError'
  }
}
