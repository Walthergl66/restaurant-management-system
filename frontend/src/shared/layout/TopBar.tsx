'use client'
import type { Ref } from 'react'
import { ChevronDown, LogOut, Menu, Settings, UserRound, X } from 'lucide-react'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from '@/features/auth'
import toast from 'react-hot-toast'
import type { SidebarMode } from './useSidebarMode'

const HEADER_SUBTITLES: Record<string, string> = {
  '/dashboard': 'Resumen operativo',
  '/pedidos': 'Pedidos',
  '/comandas': 'Monitor de comandas',
  '/mesas': 'Mesas y zonas',
  '/cuentas': 'Cuentas',
  '/cobros': 'Cobros de la app',
  '/caja': 'Caja del turno',
  '/entregas': 'Entregas',
  '/productos': 'Productos y catálogo',
  '/usuarios': 'Usuarios y roles',
  '/reportes': 'Reportes',
  '/anulaciones': 'Anulaciones',
  '/auditoria': 'Auditoría',
  '/cocina': 'Entorno de cocina',
}

type TopBarProps = {
  headerHidden: boolean
  sidebarMode: SidebarMode
  mobileMenuOpen: boolean
  topbarRef?: Ref<HTMLElement>
  onSidebarModeChange: (mode: SidebarMode) => void
  onToggleMobileMenu: () => void
}

export default function TopBar({ headerHidden, sidebarMode, mobileMenuOpen, topbarRef, onSidebarModeChange, onToggleMobileMenu }: TopBarProps) {
  const { user, logout } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
  const headerSubtitle = pathname.startsWith('/pedidos/')
    ? 'Detalle del pedido'
    : HEADER_SUBTITLES[pathname] ?? 'Administración'
  const name = user?.nombre || user?.username || 'Equipo'

  async function handleLogout() {
    await logout()
    toast.success('Sesión cerrada')
    router.push('/login')
  }

  return (
    <header className="topbar" ref={topbarRef} inert={headerHidden || undefined}>
      <div className="topbar-brand topbar-card">
        <Image src="/estacion-burger-icono.png" alt="" width={372} height={197} priority />
      </div>
      <div className="topbar-main topbar-card">
        <button
          className="sidebar-toggle sidebar-toggle-mobile"
          type="button"
          aria-label={mobileMenuOpen ? 'Cerrar navegación' : 'Abrir navegación'}
          aria-controls="primary-sidebar"
          aria-expanded={mobileMenuOpen}
          onClick={onToggleMobileMenu}
        >
          {mobileMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
        <div className="topbar-greeting">
          <div className="topbar-dashboard-title"><h1>Estación Burger</h1><span>{headerSubtitle}</span></div>
        </div>
        <details className="account-menu" onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.currentTarget.open = false
            event.currentTarget.querySelector('summary')?.focus()
          }
        }}>
          <summary className="account-trigger" aria-label="Menú de cuenta">
            <span className="account-avatar" aria-hidden="true"><UserRound size={21} /></span>
            <span className="account-trigger-text"><strong>{name}</strong><small>{user?.rol || 'Equipo'}</small></span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="account-panel">
            <div className="account-panel-heading"><strong>{name}</strong><span>{user?.username}</span></div>
            <details className="account-section">
              <summary><UserRound size={17} aria-hidden="true" /> Mi perfil</summary>
              <div className="account-section-content"><span>Nombre: {name}</span><span>Usuario: {user?.username}</span><span>Rol: {user?.rol}</span></div>
            </details>
            <details className="account-section">
              <summary><Settings size={17} aria-hidden="true" /> Configuración</summary>
              <fieldset className="account-section-content account-preference">
                <legend>Barra lateral (escritorio)</legend>
                <label>
                  <input type="radio" name="sidebar-mode" value="fijada" checked={sidebarMode === 'fijada'} onChange={() => onSidebarModeChange('fijada')} />
                  <span><strong>Fijada</strong><small>Siempre abierta junto al contenido.</small></span>
                </label>
                <label>
                  <input type="radio" name="sidebar-mode" value="automatica" checked={sidebarMode === 'automatica'} onChange={() => onSidebarModeChange('automatica')} />
                  <span><strong>Automática</strong><small>Solo iconos; se abre al pasar el cursor.</small></span>
                </label>
              </fieldset>
            </details>
            <button className="account-logout" onClick={handleLogout}><LogOut size={17} aria-hidden="true" /> Cerrar sesión</button>
          </div>
        </details>
      </div>
    </header>
  )
}
