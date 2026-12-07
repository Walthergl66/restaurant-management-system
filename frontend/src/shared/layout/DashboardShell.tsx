'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthGuard } from '@/features/auth'
import Providers from './Providers'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function DashboardShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [headerHidden, setHeaderHidden] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const lastScrollTop = useRef(0)
  const lastViewportHeight = useRef(0)

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), [])
  const expandSidebar = useCallback(() => setSidebarCollapsed(false), [])
  const collapseSidebar = useCallback(() => setSidebarCollapsed(true), [])

  useEffect(() => {
    if (!mobileMenuOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeMobileMenu()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeMobileMenu, mobileMenuOpen])

  useEffect(() => {
    const main = mainRef.current
    if (!main) return
    const scrollContainer = main

    lastScrollTop.current = scrollContainer.scrollTop
    lastViewportHeight.current = scrollContainer.clientHeight

    function handleScroll() {
      const scrollTop = scrollContainer.scrollTop
      const viewportHeight = scrollContainer.clientHeight
      const viewportChanged = viewportHeight !== lastViewportHeight.current
      lastViewportHeight.current = viewportHeight

      // The header transition resizes the scroll viewport. Ignore the resulting
      // scroll correction so it cannot immediately reverse the header state.
      if (viewportChanged) {
        lastScrollTop.current = scrollTop
        return
      }

      const distance = scrollTop - lastScrollTop.current

      if (mobileMenuOpen || scrollTop < 24) {
        setHeaderHidden(false)
        lastScrollTop.current = scrollTop
      } else if (distance > 12) {
        setHeaderHidden(true)
        lastScrollTop.current = scrollTop
      } else if (distance < -12) {
        setHeaderHidden(false)
        lastScrollTop.current = scrollTop
      }
    }

    scrollContainer.addEventListener('scroll', handleScroll, { passive: true })
    return () => scrollContainer.removeEventListener('scroll', handleScroll)
  }, [mobileMenuOpen])

  return (
    <Providers>
      <AuthGuard>
        <div className={`dashboard-app-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}${mobileMenuOpen ? ' sidebar-open' : ''}${headerHidden ? ' header-hidden' : ''}`}>
          <TopBar
            headerHidden={headerHidden}
            sidebarCollapsed={sidebarCollapsed}
            mobileMenuOpen={mobileMenuOpen}
            onToggleSidebar={() => setSidebarCollapsed(value => !value)}
            onToggleMobileMenu={() => {
              setHeaderHidden(false)
              setMobileMenuOpen(value => !value)
            }}
          />
          {mobileMenuOpen && <button className="sidebar-backdrop" type="button" aria-label="Cerrar menú de navegación" onClick={closeMobileMenu} />}
          <div className="dashboard-workspace">
            <Sidebar onNavigate={closeMobileMenu} onExpand={expandSidebar} onCollapse={collapseSidebar} />
            <div className="dashboard-page-column">
              <main className="dashboard-main" ref={mainRef}>{children}</main>
            </div>
          </div>
        </div>
      </AuthGuard>
    </Providers>
  )
}
