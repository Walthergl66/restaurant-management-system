'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { LogOut, Maximize2, Minimize2, Wifi, WifiOff, Clock3 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { useAuthStore } from '@/features/auth'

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
  const { user, logout } = useAuthStore()
  const [now, setNow] = useState(() => new Date())
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    } catch {
      toast.error('No se pudo cambiar pantalla completa')
    }
  }

  async function handleLogout() {
    await logout()
    toast.success('Sesión cerrada')
    router.push('/login')
  }

  const lastUpdated = lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'

  return (
    <div style={{ minHeight: '100vh', background: '#11100f', color: '#f5f0e6' }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 20, display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 16, alignItems: 'center', padding: '14px 20px', borderBottom: '1px solid rgba(245,166,35,.25)', background: 'rgba(17,16,15,.96)', backdropFilter: 'blur(8px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Image src="/login-logo-propuesta.png" alt="Estación Burger" width={120} height={72} priority style={{ width: 110, height: 'auto' }} />
          <div>
            <div style={{ fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: '#f5a623', fontWeight: 700 }}>Kitchen Display System</div>
            <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>Área de cocina</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
          <StatusPill ok={!isError} icon={isError ? <WifiOff size={14} /> : <Wifi size={14} />} text={isError ? 'Conexión con incidencias' : 'Conectado'} />
          <StatusPill ok icon={<Clock3 size={14} />} text={`Actualizado: ${lastUpdated}${isFetching ? ' · actualizando' : ''}`} />
          <div style={{ padding: '8px 12px', borderRadius: 999, background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.08)', fontWeight: 700 }}>
            {now.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end' }}>
          <div style={{ textAlign: 'right', fontSize: 12, color: 'rgba(245,240,230,.72)' }}>
            <div style={{ color: '#f5f0e6', fontWeight: 700 }}>{user?.nombre || user?.username || 'Usuario'}</div>
            <div>{user?.rol || 'COCINA'}</div>
          </div>
          <button onClick={toggleFullscreen} className="btn-ghost" style={{ padding: '10px 12px' }} aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}>
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span className="hide-mobile">{fullscreen ? 'Salir' : 'Pantalla completa'}</span>
          </button>
          <button onClick={handleLogout} className="btn-ghost" style={{ padding: '10px 12px' }}>
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </header>
      <main style={{ padding: 20 }}>{children}</main>
    </div>
  )
}

function StatusPill({ ok, icon, text }: { ok: boolean; icon: React.ReactNode; text: string }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 999, background: ok ? 'rgba(46,204,113,.12)' : 'rgba(231,76,60,.14)', color: ok ? '#9be7b3' : '#ffb4ab', border: `1px solid ${ok ? 'rgba(46,204,113,.25)' : 'rgba(231,76,60,.25)'}`, fontWeight: 600 }}>
      {icon}
      <span>{text}</span>
    </div>
  )
}
