'use client'
import { useEffect, useRef, useState, type Ref } from 'react'
import { ChevronDown, LogOut, Menu, Settings, UserRound, X } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/features/auth'
import toast from 'react-hot-toast'
import PerfilModal from './PerfilModal'
import type { SidebarMode } from './useSidebarMode'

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
  const [perfilAbierto, setPerfilAbierto] = useState(false)
  const menuRef = useRef<HTMLDetailsElement>(null)

  // El menú de cuenta se cierra al hacer clic o tocar fuera de él.
  useEffect(() => {
    function cerrarSiFuera(event: PointerEvent) {
      const menu = menuRef.current
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false
    }
    document.addEventListener('pointerdown', cerrarSiFuera)
    return () => document.removeEventListener('pointerdown', cerrarSiFuera)
  }, [])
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
          <div className="topbar-dashboard-title"><h1>Estación Burger</h1></div>
        </div>
        <details className="account-menu" ref={menuRef} onKeyDown={(event) => {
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
            <button type="button" className="account-profile" onClick={(event) => {
              event.currentTarget.closest('details')?.removeAttribute('open')
              setPerfilAbierto(true)
            }}><UserRound size={17} aria-hidden="true" /> Mi perfil</button>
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
      {perfilAbierto && <PerfilModal onClose={() => setPerfilAbierto(false)} />}
    </header>
  )
}
