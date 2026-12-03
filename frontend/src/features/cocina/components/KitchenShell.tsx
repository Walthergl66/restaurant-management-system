'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChefHat, ClipboardList, LayoutDashboard, LogOut, Maximize2, Minimize2, PanelLeftClose, PanelLeftOpen, Wifi, WifiOff, Clock3 } from 'lucide-react'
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
    <div style={{ minHeight: '100dvh', display: 'flex', background: '#171412', color: '#f7f1e7' }}>
      <aside
        style={{
          width: collapsed ? 76 : 240,
          flexShrink: 0,
          background: '#12100e',
          borderRight: '1px solid #332b24',
          display: 'flex',
          flexDirection: 'column',
          padding: collapsed ? '16px 10px' : '20px 14px',
          gap: 18,
          transition: 'width .2s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between', gap: 8 }}>
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <Image src="/brand-logo.png" alt="Estación Burger" width={44} height={44} style={{ borderRadius: 8 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#f5a623', letterSpacing: '.04em', textTransform: 'uppercase' }}>Kitchen Pass</div>
                <div style={{ fontSize: 11, color: '#b8ab9c' }}>Estación Burger</div>
              </div>
            </div>
          )}
          {collapsed && <Image src="/brand-logo.png" alt="Estación Burger" width={38} height={38} style={{ borderRadius: 8 }} />}
          <button
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Expandir menú' : 'Contraer menú'}
            style={{ background: 'transparent', border: '1px solid #3a3129', color: '#d4c7b7', borderRadius: 10, width: 36, height: 36, display: 'grid', placeItems: 'center', cursor: 'pointer', flexShrink: 0 }}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {NAV.map(({ href, label, Icon, exact }) => {
            const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link
                key={href}
                href={href}
                title={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  padding: '11px 12px',
                  borderRadius: 12,
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: 14,
                  color: active ? '#171412' : '#efe3d2',
                  background: active ? '#f5a623' : 'transparent',
                  border: active ? '1px solid #f5a623' : '1px solid transparent',
                }}
              >
                <Icon size={18} />
                {!collapsed && <span>{label}</span>}
              </Link>
            )
          })}
        </nav>

        <div style={{ marginTop: 'auto', display: collapsed ? 'none' : 'flex', flexDirection: 'column', gap: 8, color: '#b8ab9c', fontSize: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ChefHat size={16} color="#f5a623" />
            <span>Estación de cocina</span>
          </div>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '14px 20px',
            borderBottom: '1px solid #332b24',
            background: '#1c1815',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div style={{ width: 38, height: 38, borderRadius: 12, background: 'rgba(245,166,35,.14)', display: 'grid', placeItems: 'center', color: '#f5a623', flexShrink: 0 }}>
              <ChefHat size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: '#f5a623', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.08em' }}>Kitchen Pass</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#fff7eb', lineHeight: 1.1 }}>Cocina</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <div title={connectionOk ? 'Conexión activa' : 'Error de conexión'} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', borderRadius: 999, background: connectionOk ? 'rgba(46,204,113,.12)' : 'rgba(239,68,68,.12)', color: connectionOk ? '#7ee2a0' : '#ff9b9b', fontSize: 12, fontWeight: 700 }}>
              {connectionOk ? <Wifi size={14} /> : <WifiOff size={14} />}
              {connectionOk ? (isFetching ? 'Actualizando' : 'Conectado') : 'Sin conexión'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', borderRadius: 999, background: '#25201b', color: '#d9ccbe', fontSize: 12, fontWeight: 700 }}>
              <Clock3 size={14} />
              {now.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={{ fontSize: 12, color: '#b8ab9c', minWidth: 140, textAlign: 'right' }}>
              {lastUpdated ? `Actualizado ${lastUpdated.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Sin actualizar'}
            </div>
            <div style={{ padding: '7px 10px', borderRadius: 10, background: '#25201b', color: '#efe3d2', fontSize: 12, fontWeight: 700 }}>
              {user?.username ?? 'Usuario'}
            </div>
            <button onClick={toggleFullscreen} title={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} style={{ background: '#25201b', border: '1px solid #3a3129', color: '#efe3d2', borderRadius: 10, width: 38, height: 38, display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button onClick={handleLogout} title="Cerrar sesión" style={{ background: '#25201b', border: '1px solid #3a3129', color: '#ffb4b4', borderRadius: 10, width: 38, height: 38, display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              <LogOut size={16} />
            </button>
          </div>
        </header>

        <main style={{ flex: 1, minWidth: 0, padding: 20 }}>{children}</main>
      </div>
    </div>
  )
}
