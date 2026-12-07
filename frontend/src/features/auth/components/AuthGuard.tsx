'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { useAuthStore } from '../store'
import { subscribeSession } from '@/shared/api/session'
import { MENSAJE_SOLO_MOVIL, puedeAccederRuta, puedeUsarWeb, resolverRutaInicial } from '@/shared/lib/rbac'

const emptySubscribe = () => () => {}

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, status, sessionError, initializeSession, syncSession, sessionUnavailable, fetchMe, logout } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  useEffect(() => {
    const unsubscribe = subscribeSession(() => { void syncSession() }, sessionUnavailable)
    void initializeSession()
    return unsubscribe
  }, [initializeSession, syncSession, sessionUnavailable])

  useEffect(() => {
    if (!mounted) return
    if (status === 'anonymous') {
      const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`
      router.replace(`/login?next=${encodeURIComponent(returnTo)}`)
      return
    }
    if (status === 'authenticated' && user) {
      if (!puedeUsarWeb(user.rol)) {
        toast.error(MENSAJE_SOLO_MOVIL)
        void logout().finally(() => router.replace('/login'))
        return
      }
      if (pathname && !puedeAccederRuta(user, pathname)) {
        const destino = resolverRutaInicial(user)
        if (destino !== pathname) router.replace(destino)
      }
    }
  }, [mounted, status, user, pathname, router, logout])

  if (!mounted || status === 'unknown' || status === 'checking') {
    return <div role="status" style={{ padding: 32, color: 'var(--muted)' }}>Comprobando sesión…</div>
  }
  if (status === 'error') {
    return <div style={{ padding: 32, maxWidth: 520, margin: 'auto' }}>
      <p role="alert">{sessionError}</p>
      <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
        <button className="btn-yellow" onClick={() => { void fetchMe() }}>Reintentar</button>
        <button className="btn-ghost" onClick={() => { void logout() }}>Volver a iniciar sesión</button>
      </div>
    </div>
  }
  if (status !== 'authenticated' || !user) return null
  if (pathname && !puedeAccederRuta(user, pathname)) {
    return <div role="status" style={{ padding: 32, color: 'var(--muted)' }}>Redirigiendo…</div>
  }
  return <>{children}</>
}
