'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthGuard } from '@/features/auth'
import Providers from './Providers'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import { useSidebarMode } from './useSidebarMode'

export default function DashboardShell({ children }: { children: ReactNode }) {
  const [sidebarMode, setSidebarMode] = useSidebarMode()
  // En modo automático la barra se despliega sobre el contenido mientras tiene el cursor o el foco.
  const [sidebarPeek, setSidebarPeek] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [headerHidden, setHeaderHidden] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const topbarRef = useRef<HTMLElement>(null)
  const lastScrollTop = useRef(0)

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), [])
  const expandSidebar = useCallback(() => setSidebarPeek(true), [])
  const collapseSidebar = useCallback(() => setSidebarPeek(false), [])
  const pinned = sidebarMode === 'fijada'

  useEffect(() => {
    if (!mobileMenuOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeMobileMenu()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeMobileMenu, mobileMenuOpen])

  useEffect(() => {
    lastScrollTop.current = mainRef.current?.scrollTop ?? 0
  }, [mobileMenuOpen])

  const handleScroll = useCallback(() => {
    const main = mainRef.current
    if (!main) return

    const scrollTop = main.scrollTop
    const distance = scrollTop - lastScrollTop.current

    if (mobileMenuOpen || scrollTop <= 8) {
      setHeaderHidden(false)
      lastScrollTop.current = scrollTop
      return
    }

    const headerHeight = topbarRef.current?.offsetHeight ?? 0

    // The header overlaps the content, so it only hides once the content has
    // scrolled past its height. Hiding earlier would leave an empty band when
    // the header slides away.
    if (distance > 8 && headerHeight > 0 && scrollTop >= headerHeight) {
      setHeaderHidden(true)
      lastScrollTop.current = scrollTop
    } else if (distance < -8) {
      setHeaderHidden(false)
      lastScrollTop.current = scrollTop
    }
  }, [mobileMenuOpen])

  return (
    <Providers>
      <AuthGuard>
        <div className={`dashboard-app-shell${pinned ? ' sidebar-pinned' : ' sidebar-auto'}${!pinned && sidebarPeek ? ' sidebar-peek' : ''}${mobileMenuOpen ? ' sidebar-open' : ''}${headerHidden ? ' header-hidden' : ''}`}>
          <TopBar
            headerHidden={headerHidden}
            sidebarMode={sidebarMode}
            mobileMenuOpen={mobileMenuOpen}
            topbarRef={topbarRef}
            onSidebarModeChange={setSidebarMode}
            onToggleMobileMenu={() => {
              setHeaderHidden(false)
              setMobileMenuOpen(value => !value)
            }}
          />
          {mobileMenuOpen && <button className="sidebar-backdrop" type="button" aria-label="Cerrar menú de navegación" onClick={closeMobileMenu} />}
          <div className="dashboard-workspace">
            <div className="sidebar-slot">
              <Sidebar
                pinned={pinned}
                onNavigate={closeMobileMenu}
                onExpand={expandSidebar}
                onCollapse={collapseSidebar}
                onTogglePinned={() => {
                  setSidebarPeek(false)
                  setSidebarMode(pinned ? 'automatica' : 'fijada')
                }}
              />
            </div>
            <div className="dashboard-page-column">
              <main className="dashboard-main" ref={mainRef} onScroll={handleScroll}>{children}</main>
            </div>
          </div>
        </div>
      </AuthGuard>
    </Providers>
  )
}
