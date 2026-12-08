'use client'
import { useEffect, useState, FormEvent } from 'react'
import axios from 'axios'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { useAuthStore } from '../store'
import { SoloMovilError } from '../acceso'
import { puedeAccederRuta, resolverRutaInicial } from '@/shared/lib/rbac'
import toast from 'react-hot-toast'
import { Eye, EyeOff, UserRound, LockKeyhole } from 'lucide-react'
import type { UserInfo } from '../types'
import SessionLoading from './SessionLoading'

function destinoTrasLogin(user: UserInfo | null) {
  const destinoInicial = resolverRutaInicial(user)
  if (typeof window === 'undefined') return destinoInicial

  const solicitado = new URLSearchParams(window.location.search).get('next')
  if (!solicitado || !solicitado.startsWith('/') || solicitado.startsWith('//') || solicitado.includes('\\')) {
    return destinoInicial
  }

  const destino = new URL(solicitado, window.location.origin)
  if (destino.origin !== window.location.origin || !puedeAccederRuta(user, destino.pathname)) return destinoInicial
  return `${destino.pathname}${destino.search}${destino.hash}`
}

type ProblemaLogin = { type?: string; detail?: string; fieldErrors?: Record<string, string> }

const PROBLEMA = 'urn:problem:restaurante:'

/**
 * Traduce el fallo del login a un mensaje que dice qué falló realmente. Se apoya en el
 * `type` del ProblemDetail del backend; una respuesta sin ese `type` no viene del backend
 * (p. ej. el proxy de Next cuando la API está caída). En el login un 401 nunca es una
 * sesión expirada.
 */
function mensajeErrorLogin(err: unknown) {
  if (!axios.isAxiosError(err)) return 'No se pudo iniciar sesión por un error inesperado. Intenta nuevamente.'
  if (!err.response) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') return 'El servidor tardó demasiado en responder. Intenta nuevamente.'
    return 'No hay conexión con el servidor. Revisa tu conexión a internet e intenta nuevamente.'
  }
  const status = err.response.status
  const data = (typeof err.response.data === 'object' ? err.response.data : undefined) as ProblemaLogin | undefined
  const tipo = data?.type?.startsWith(PROBLEMA) ? data.type.slice(PROBLEMA.length) : undefined

  if (!tipo && status >= 500) return 'El servidor no está disponible en este momento. Intenta nuevamente en unos minutos.'
  if (status === 502 || status === 503 || status === 504) return 'El servidor no está disponible en este momento. Intenta nuevamente en unos minutos.'
  if (status >= 500) return 'Ocurrió un error en el servidor al iniciar sesión. Intenta nuevamente o avisa al administrador.'

  switch (tipo) {
    case 'no-autenticado': return 'Usuario o contraseña incorrectos'
    case 'cuenta-inactiva': return data?.detail || 'Tu cuenta está desactivada. Contacta a un administrador.'
    case 'correo-no-verificado': return data?.detail || 'Debes verificar tu correo antes de iniciar sesión.'
    case 'rate-limit': return 'Demasiados intentos. Espera un minuto antes de reintentar.'
    case 'validacion': {
      const campos = data?.fieldErrors ? Object.values(data.fieldErrors) : []
      return campos.length > 0 ? campos.join('. ') : 'Revisa el usuario y la contraseña ingresados.'
    }
  }
  if (status === 401) return 'Usuario o contraseña incorrectos'
  if (status === 403) return data?.detail || 'Tu cuenta no puede iniciar sesión todavía.'
  if (status === 429) return 'Demasiados intentos. Espera un minuto antes de reintentar.'
  return `No se pudo iniciar sesión (error ${status}). Intenta nuevamente.`
}

export default function LoginForm() {
  const router = useRouter()
  const { login, status, user, initializeSession } = useAuthStore()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState('')

  useEffect(() => { void initializeSession() }, [initializeSession])

  useEffect(() => {
    if (status === 'authenticated' && user) {
      router.replace(destinoTrasLogin(user))
    }
  }, [status, user, router])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!username || !password) { setError('Completa todos los campos'); return }
    setLoading(true)
    try {
      await login(username, password)
      toast.success('Bienvenido')
      router.replace(destinoTrasLogin(useAuthStore.getState().user))
    } catch (err: unknown) {
      if (err instanceof SoloMovilError) {
        setError(err.message)
      } else if (!axios.isCancel(err)) {
        setError(mensajeErrorLogin(err))
      }
    } finally {
      setLoading(false)
    }
  }

  if (status === 'unknown' || status === 'checking' || (status === 'authenticated' && user)) {
    return <SessionLoading />
  }

  return (
    /* ── outer wrapper: split layout en desktop, centrado en mobile ── */
    <div className="login-shell" style={{
      display: 'flex',
      width: '100%',
      maxWidth: 900,
      minHeight: 560,
      borderRadius: 0,
      overflow: 'hidden',
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      boxShadow: '0 32px 80px rgba(0,0,0,.6)',
    }}>

      {/* ── left panel: marca protagonista (oculto en mobile) ── */}
      <div
        className="login-brand-panel"
        style={{
          background: 'linear-gradient(180deg, rgba(10,10,10,.1), rgba(10,10,10,.24)), url("/login-counter.png") center / cover',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '48px 40px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div className="login-brand-lockup" style={{ width:400, maxWidth:'100%', position:'relative' }}>
          <Image
            src="/estacion-burger-identidad.png"
            alt="Estación Burger"
            width={512}
            height={512}
            className="login-logo"
            style={{ width:'100%', height:'auto', display:'block' }}
            priority
          />
        </div>


      </div>

      {/* ── right panel: formulario minimalista ── */}
      <div
        className="login-form-panel"
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: '#171412',
        }}
      >
        <div className="login-form-body" style={{ padding: '48px 40px' }}>

        <div className="login-mobile-reveal-top">
        <div>
        <h1 className="login-title">Bienvenido</h1>
        </div>
        </div>

        {/* logo pequeño solo en mobile (cuando el panel izq está oculto) */}
        <div style={{ display:'flex', justifyContent:'center', margin:'0 0 12px' }} className="login-mobile-logo">
          <div style={{ width:320, maxWidth:'100%' }}>
            <Image
              src="/estacion-burger-identidad.png"
              alt="Estación Burger"
              width={512}
              height={512}
              style={{ width:'100%', height:'auto', display:'block' }}
              priority
            />
          </div>
        </div>

        <div className="login-mobile-reveal-bottom">
        <div>

        <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:18 }}>

          {/* username */}
          <div>
            <label htmlFor="username" style={{ fontSize:12, fontWeight:700, color:'var(--text)', letterSpacing:.5, display:'block', marginBottom:8 }}>
              Correo o nombre de usuario
            </label>
            <div className="login-field"><UserRound className="login-field-icon" aria-hidden="true" /><input
              id="username"
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Tu correo o nombre de usuario"
              className="input"
              style={{ fontSize:14, padding:'13px 16px', borderColor: username ? 'var(--yellow)' : 'var(--border)' }}
              autoComplete="username"
              autoFocus
            /></div>
          </div>

          {/* password */}
          <div>
            <label htmlFor="password" style={{ fontSize:12, fontWeight:700, color:'var(--text)', letterSpacing:.5, display:'block', marginBottom:8 }}>
              Contraseña
            </label>
            <div style={{ position:'relative' }}>
              <LockKeyhole className="login-field-icon" aria-hidden="true" />
              <input
                id="password"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input"
                style={{ fontSize:14, padding:'13px 48px 13px 16px', borderColor: password ? 'var(--yellow)' : 'var(--border)' }}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPass}
                style={{ position:'absolute', right:8, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'var(--text)', display:'flex', alignItems:'center', justifyContent:'center', width:40, height:40, borderRadius:8 }}
              >
                {showPass ? <EyeOff size={17}/> : <Eye size={17}/>}
              </button>
            </div>
          </div>

          {/* error inline */}
          {error && (
            <p role="alert" style={{ fontSize:12, color:'var(--error)', margin:0, textAlign:'center' }}>
              {error}
            </p>
          )}

          {/* forgot password */}
          <div style={{ textAlign:'right', marginTop:-12, marginBottom:-8 }}>
            <button
              type="button"
              onClick={() => toast('Contacta a un administrador para restablecer tu contraseña')}
              className="login-recovery-link"
              style={{ background:'none', border:'none', cursor:'pointer', color:'var(--fuchsia)', fontSize:13, fontWeight:700, minHeight:44, padding:'8px 4px' }}
            >
              ¿Olvidaste la contraseña?
            </button>
          </div>

          {/* submit */}
          <button
            type="submit"
            disabled={loading}
            className="btn-yellow"
            style={{ width:'100%', justifyContent:'center', padding:'14px', fontSize:14, letterSpacing:2, marginTop:4, borderRadius:14 }}
          >
            {loading
              ? <><span style={{ width:16, height:16, border:'2px solid #00000040', borderTop:'2px solid #000', borderRadius:'50%', display:'inline-block', animation:'spin .7s linear infinite' }}/> Iniciando...</>
              : 'Iniciar sesión'
            }
          </button>
        </form>

        </div>
        </div>
        </div>
      </div>
    </div>
  )
}
