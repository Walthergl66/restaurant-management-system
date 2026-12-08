'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard, ShoppingBag, Package, Table2, DollarSign,
  Users, XCircle, ClipboardList, BarChart3, ChefHat, Receipt, Truck, HandCoins, Pin, PinOff, Bike, MapPinned,
} from 'lucide-react'
import { useAuthStore } from '@/features/auth'
import { hasPermiso } from '@/shared/lib/permissions'

type NavGroup = 'Cocina' | 'Entregas' | 'Operación' | 'Caja y cobros' | 'Administración' | 'Control'

const NAV: { href: string; label: string; icon: typeof LayoutDashboard; group: NavGroup; permisos?: string[] }[] = [
  { href: '/cocina', group: 'Cocina',           label: 'Resumen',            icon: LayoutDashboard, permisos: ['comandas:ver'] },
  { href: '/cocina/comandas', group: 'Cocina', label: 'Comandas',           icon: ChefHat,       permisos: ['comandas:ver'] },
  { href: '/dashboard', group: 'Operación',       label: 'Resumen',            icon: LayoutDashboard },
  { href: '/pedidos', group: 'Operación',         label: 'Pedidos',            icon: ShoppingBag,   permisos: ['pedidos:ver'] },
  { href: '/comandas', group: 'Operación',        label: 'Comandas',           icon: ChefHat,       permisos: ['comandas:ver'] },
  { href: '/mesas', group: 'Operación',           label: 'Mesas',              icon: Table2,        permisos: ['mesas:gestionar'] },
  { href: '/entregas', group: 'Entregas',         label: 'Asignaciones',       icon: Truck,         permisos: ['delivery:asignaciones-gestionar'] },
  { href: '/entregas/repartidores', group: 'Entregas', label: 'Repartidores', icon: Bike,         permisos: ['delivery:asignaciones-gestionar'] },
  { href: '/entregas/cobertura', group: 'Entregas', label: 'Cobertura',       icon: MapPinned,     permisos: ['delivery:config-gestionar'] },
  { href: '/cuentas', group: 'Caja y cobros',     label: 'Cuentas',            icon: Receipt,       permisos: ['cuentas:ver'] },
  { href: '/cobros', group: 'Caja y cobros',      label: 'Cobros app',         icon: HandCoins,     permisos: ['pagos:cobrar', 'pagos:rendiciones-ver'] },
  { href: '/caja', group: 'Caja y cobros',        label: 'Caja',               icon: DollarSign,    permisos: ['caja:movimientos'] },
  { href: '/productos', group: 'Administración',  label: 'Productos y catálogo', icon: Package,     permisos: ['catalogo:ver'] },
  { href: '/usuarios', group: 'Administración',   label: 'Usuarios y roles',   icon: Users,         permisos: ['usuarios:ver'] },
  { href: '/anulaciones', group: 'Control',       label: 'Anulaciones',        icon: XCircle,       permisos: ['anulaciones:solicitar', 'anulaciones:aprobar'] },
  { href: '/reportes', group: 'Control',          label: 'Reportes',           icon: BarChart3,     permisos: ['reportes:ver'] },
  { href: '/auditoria', group: 'Control',         label: 'Auditoría',          icon: ClipboardList, permisos: ['auditoria:ver'] },
]

type SidebarProps = {
  pinned: boolean
  onTogglePinned: () => void
  onNavigate?: () => void
  onExpand?: () => void
  onCollapse?: () => void
}

const DESKTOP = '(min-width: 901px)'

export default function Sidebar({ pinned, onTogglePinned, onNavigate, onExpand, onCollapse }: SidebarProps) {
  const pathname = usePathname()
  const { user } = useAuthStore()

  const esCocina = user?.rol === 'COCINA'
  const nav = NAV.filter((item) => {
    if (esCocina) return item.group === 'Cocina'
    if (item.group === 'Cocina' && user?.rol !== 'ADMIN') return false
    // El administrador usa el tablero de cocina como única pantalla de comandas.
    if (item.href === '/comandas' && user?.rol === 'ADMIN') return false
    return !item.permisos || hasPermiso(user, ...item.permisos)
  })

  return (
    <aside
      className="sidebar"
      id="primary-sidebar"
      aria-label="Navegación principal"
      onPointerEnter={event => {
        if (!pinned && event.pointerType === 'mouse' && window.matchMedia(DESKTOP).matches) onExpand?.()
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse') onCollapse?.()
      }}
      onFocusCapture={() => {
        if (!pinned && window.matchMedia(DESKTOP).matches) onExpand?.()
      }}
      onBlurCapture={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onCollapse?.()
      }}
    >
      <nav className="sidebar-nav" aria-label="Navegación principal">
        {(['Operación', 'Cocina', 'Entregas', 'Caja y cobros', 'Administración', 'Control'] as const).map((group) => {
          const items = nav.filter((item) => item.group === group)
          if (!items.length) return null
          return <div className="sidebar-group" key={group}>
            <p className="sidebar-group-label">{group}</p>
            {items.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || (!['/dashboard', '/cocina', '/entregas'].includes(href) && pathname.startsWith(`${href}/`))
              return <Link key={href} href={href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined} aria-label={label} title={label} onClick={onNavigate}>
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span className="sidebar-item-label">{label}</span>
              </Link>
            })}
          </div>
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className="sidebar-pin"
          aria-pressed={pinned}
          aria-label="Fijar barra lateral"
          title={pinned ? 'Cambiar a automática: se abre al pasar el cursor' : 'Fijar la barra abierta'}
          onClick={onTogglePinned}
        >
          {pinned ? <PinOff size={18} strokeWidth={1.8} aria-hidden="true" /> : <Pin size={18} strokeWidth={1.8} aria-hidden="true" />}
          <span className="sidebar-item-label">{pinned ? 'Soltar barra' : 'Fijar barra'}</span>
        </button>
      </div>
    </aside>
  )
}
