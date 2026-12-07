'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Banknote, ClipboardList, Clock3, CreditCard, HandCoins, History, LayoutDashboard, LogOut, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, Receipt, ShoppingBag, Wallet, Wifi, WifiOff } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/features/auth'

const NAV = [
  { href: '/cajero', label: 'Resumen', Icon: LayoutDashboard, exact: true },
  { href: '/cajero/pedidos', label: 'Pedidos', Icon: ShoppingBag, exact: false },
  { href: '/cajero/cuentas', label: 'Cuentas y cobros', Icon: Receipt, exact: false },
  { href: '/cajero/cobros-app', label: 'Cobros app', Icon: HandCoins, exact: false },
  { href: '/cajero/comandas', label: 'Comandas', Icon: ClipboardList, exact: false },
  { href: '/cajero/turno', label: 'Caja del turno', Icon: Wallet, exact: false },
  { href: '/cajero/historial', label: 'Historial', Icon: History, exact: false },
]

export default function CashierShell({
  children,
  lastUpdatedAt,
  isFetching,
  isError,
  isOffline,
  connectionLabel,
}: {
  children: React.ReactNode
  lastUpdatedAt?: number
  isFetching?: boolean
  isError?: boolean
  isOffline?: boolean
  connectionLabel?: string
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
  const connectionState: 'offline' | 'partial' | 'updating' | 'ok' | 'connecting' =
    isOffline ? 'offline' : isError ? 'partial' : isFetching ? 'updating' : lastUpdatedAt ? 'ok' : 'connecting'
  const connectionUi = {
    offline: { label: 'Sin conexión', title: 'No se pudo establecer comunicación con el servidor', bg: 'rgba(217,75,75,.12)', color: '#b33a3a', border: 'rgba(217,75,75,.25)', Icon: WifiOff },
    partial: { label: 'Servicio parcial', title: 'Algunas consultas no están disponibles', bg: 'rgba(245,167,25,.14)', color: '#92400E', border: 'rgba(245,167,25,.28)', Icon: Wifi },
    updating: { label: 'Actualizando', title: 'Actualizando información', bg: 'rgba(41,112,75,.12)', color: '#17633d', border: 'rgba(41,112,75,.25)', Icon: Wifi },
    ok: { label: 'Conectado', title: 'Conexión activa', bg: 'rgba(41,112,75,.12)', color: '#17633d', border: 'rgba(41,112,75,.25)', Icon: Wifi },
    connecting: { label: 'Conectando', title: 'Comprobando conexión', bg: 'rgba(102,88,75,.12)', color: '#66584B', border: 'rgba(102,88,75,.25)', Icon: Wifi },
  }[connectionState]

  return (
    <div className="cashier-root" data-collapsed={collapsed} style={{ minHeight: '100dvh', display: 'flex' }}>
      <aside
        style={{
          width: collapsed ? 78 : 248,
          flexShrink: 0,
          background: 'linear-gradient(180deg, #191715 0%, #12100e 100%)',
          borderRight: '1px solid #2f2923',
          display: 'flex',
          flexDirection: 'column',
          padding: collapsed ? '14px 8px' : '18px 12px',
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
              className="c-btn"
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
              style={{ width: 'auto', height: collapsed ? 44 : 92, maxWidth: '100%', objectFit: 'contain' }}
            />
          </div>
          {collapsed && (
            <button className="c-btn" onClick={() => setCollapsed(false)} title="Expandir menú" aria-label="Expandir menú" style={{ minWidth: 34, minHeight: 34 }}>
              <PanelLeftOpen size={18} />
            </button>
          )}
        </div>

        <div style={{ height: 1, background: 'linear-gradient(90deg, rgba(255,176,32,.75), rgba(213,0,89,.35), transparent)' }} />

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {NAV.map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link key={href} href={href} title={label} className={`c-sidebar-link${active ? ' active' : ''}`} style={{ justifyContent: collapsed ? 'center' : 'flex-start' }}>
                <Icon size={18} />
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: collapsed ? 'none' : 'flex', flexDirection: 'column', gap: 10, color: '#b8ab9c', fontSize: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f0dfc9' }}>
            <Banknote size={16} color="#FFB020" />
            <span>Estación de caja</span>
          </div>
          <div style={{ border: '1px dashed rgba(255,176,32,.35)', borderRadius: 14, padding: 12, background: 'rgba(255,255,255,.02)' }}>
            <div style={{ fontSize: 11, color: '#d8c7b4', lineHeight: 1.4 }}>Atención clara, cobros seguros y caja al día.</div>
          </div>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          className="cashier-header"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 22px',
            borderBottom: '1px solid #dccdb9', background: 'linear-gradient(180deg, #fbf5ec 0%, #f3e8d8 100%)',
            position: 'sticky', top: 0, zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <div style={{ minWidth: 0 }}>
              <div className="cashier-header-brand">
                <span className="cashier-brand-title">Kitchen Pass</span>
                <span className="cashier-brand-sep" aria-hidden="true" />
                <span className="cashier-brand-icon" aria-hidden="true"><CreditCard size={18} /></span>
                <span className="cashier-brand-role">Caja</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <span style={{ height: 3, width: 72, background: '#FFB020', borderRadius: 999 }} />
                <span style={{ height: 6, width: 6, background: '#D50059', borderRadius: 999 }} />
                <span style={{ fontSize: 12, color: '#6f6257' }}>{connectionLabel ?? 'Atención, pedidos y cobros del restaurante'}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <div className="c-pill" title={connectionUi.title} style={{ background: connectionUi.bg, color: connectionUi.color, border: `1px solid ${connectionUi.border}` }}>
              <connectionUi.Icon size={14} />
              {connectionUi.label}
            </div>
            <div className="c-pill" style={{ background: '#fffaf2', color: '#3d332b', border: '1px solid #d8c7b4' }}>
              <Clock3 size={14} />
              {now.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={{ fontSize: 12, color: '#6f6257', minWidth: 140, textAlign: 'right' }}>
              {lastUpdated ? `Actualizado ${lastUpdated.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Sin actualizar'}
            </div>
            <div className="c-pill" style={{ background: '#fffaf2', color: '#191715', border: '1px solid #d8c7b4' }}>
              {user?.username ?? 'Usuario'}
            </div>
            <button className="c-btn" onClick={toggleFullscreen} title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} style={{ background: '#fffaf2', color: '#191715', borderColor: '#d8c7b4' }}>
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button className="c-btn" onClick={handleLogout} title="Cerrar sesión" aria-label="Cerrar sesión" style={{ background: '#fffaf2', color: '#b33a3a', borderColor: '#d8c7b4' }}>
              <LogOut size={16} />
            </button>
          </div>
        </header>

        <main className="cashier-main" style={{ flex: 1, minWidth: 0, padding: 22, background: 'radial-gradient(circle at top right, rgba(255,176,32,.08), transparent 28%), linear-gradient(180deg, #f7f1e7 0%, #f2e8da 100%)' }}>{children}</main>
      </div>
    </div>
  )
}
