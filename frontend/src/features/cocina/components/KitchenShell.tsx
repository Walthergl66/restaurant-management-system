'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChefHat, ClipboardList, Clock3, LogOut, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, UtensilsCrossed, Wifi, WifiOff, LayoutDashboard } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/features/auth'

const NAV = [
  { href: '/cocina', label: 'Resumen', Icon: LayoutDashboard, exact: true },
  { href: '/cocina/comandas', label: 'Comandas', Icon: ClipboardList, exact: false },
]

export default function KitchenShell({
  children,
  lastUpdatedAt,
  isFetching,
  isError,
}: {
  children: React.ReactNode
  lastUpdatedAt?: number
  isFetching?: boolean
  isError?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { user, logout } = useAuthStore()
  const [now, setNow] = useState(() => new Date())
  const [fullscreen, setFullscreen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    } catch {
      toast.error('No se pudo cambiar pantalla completa')
    }
  }

  const handleLogout = () => {
    logout()
    router.replace('/login')
  }

  const lastUpdated = lastUpdatedAt ? new Date(lastUpdatedAt) : null
  const connectionOk = !isError

  return (
    <div className="kitchen-root" style={{ minHeight: '100dvh', display: 'flex' }}>
      <aside
        style={{
          width: collapsed ? 78 : 248,
          flexShrink: 0,
          background: 'var(--surface)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          padding: collapsed ? '16px 10px' : '20px 14px',
          gap: 18,
          transition: 'width .2s ease',
          position: 'sticky',
          top: 0,
          height: '100dvh',
        }}
      >
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: collapsed ? 8 : 10 }}>
          {!collapsed && (
            <button
              className="k-btn"
              onClick={() => setCollapsed(true)}
              title="Contraer menú"
              aria-label="Contraer menú"
              style={{ position: 'absolute', top: 0, right: 0, minWidth: 34, minHeight: 34, zIndex: 2 }}
            >
              <PanelLeftClose size={18} />
            </button>
          )}
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center', padding: collapsed ? '4px 0' : '6px 38px 0 8px' }}>
            <Image
              src="/estacion-burger-identidad.png"
              alt="Estación Burger"
              width={512}
              height={512}
              priority
              style={{
                width: 'auto',
                height: collapsed ? 44 : 92,
                maxWidth: '100%',
                objectFit: 'contain',
              }}
            />
          </div>
          {collapsed && (
            <button
              className="k-btn"
              onClick={() => setCollapsed(false)}
              title="Expandir menú"
              aria-label="Expandir menú"
              style={{ minWidth: 34, minHeight: 34 }}
            >
              <PanelLeftOpen size={18} />
            </button>
          )}
        </div>

        <div style={{ height: 1, background: 'linear-gradient(90deg, rgba(245,166,35,.7), rgba(232,62,140,.35), transparent)' }} />

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {NAV.map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link key={href} href={href} title={label} className={`k-sidebar-link${active ? ' active' : ''}`} style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}>
                <Icon size={18} />
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: collapsed ? 'none' : 'flex', flexDirection: 'column', gap: 10, color: 'var(--muted)', fontSize: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text)' }}>
            <UtensilsCrossed size={16} color="#f5a623" />
            <span>Estación de pase</span>
          </div>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          className="kitchen-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '14px 22px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--surface)',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <span style={{ display: 'inline-grid', placeItems: 'center', width: 34, height: 34, borderRadius: 999, background: 'rgba(245,166,35,.16)', color: 'var(--yellow)' }}><ChefHat size={18} /></span>
            <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--text)' }}>Cocina</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <div className="k-pill" title={connectionOk ? 'Conexión activa' : 'Error de conexión'} style={{ background: connectionOk ? 'rgba(47,143,91,.12)' : 'rgba(217,75,75,.12)', color: connectionOk ? 'var(--success)' : 'var(--error)', border: `1px solid ${connectionOk ? 'rgba(47,143,91,.25)' : 'rgba(217,75,75,.25)'}` }}>
              {connectionOk ? <Wifi size={14} /> : <WifiOff size={14} />}
              {connectionOk ? (isFetching ? 'Actualizando' : 'Conectado') : 'Sin conexión'}
            </div>
            <div className="k-pill" style={{ background: 'var(--surface-2)', color: '#d4d4d4', border: '1px solid var(--border)' }}>
              <Clock3 size={14} />
              {now.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', minWidth: 140, textAlign: 'right' }}>
              {lastUpdated ? `Actualizado ${lastUpdated.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Sin actualizar'}
            </div>
            <div className="k-pill" style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
              {user?.username ?? 'Usuario'}
            </div>
            <button className="k-btn" onClick={toggleFullscreen} title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} style={{ background: 'var(--surface-2)', color: 'var(--text)', borderColor: 'var(--border)' }}>
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button className="k-btn" onClick={handleLogout} title="Cerrar sesión" aria-label="Cerrar sesión" style={{ background: 'var(--surface-2)', color: 'var(--error)', borderColor: 'var(--border)' }}>
              <LogOut size={16} />
            </button>
          </div>
        </header>

        <main className="kitchen-main" style={{ flex: 1, minWidth: 0, padding: 22, background: 'var(--bg)' }}>{children}</main>
      </div>
    </div>
  )
}
