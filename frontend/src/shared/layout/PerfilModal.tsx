'use client'
import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, KeyRound, UserRound, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { cambiarPassword, useAuthStore } from '@/features/auth'
import { errMsg } from '@/shared/lib/utils'

const POLITICA = 'Mínimo 8 caracteres con minúscula, mayúscula, número y símbolo.'

/** Mismo criterio que el backend (@PasswordSegura). */
function passwordSegura(p: string) {
  return p.length >= 8 && p.length <= 72 && /\p{Ll}/u.test(p) && /\p{Lu}/u.test(p) && /\d/.test(p) && /[^\p{L}\d\s]/u.test(p)
}

function CampoPassword({ id, label, value, onChange, autoComplete }: {
  id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="perfil-campo">
      <label htmlFor={id}>{label}</label>
      <div className="perfil-input">
        <input id={id} className="input" type={visible ? 'text' : 'password'} value={value} autoComplete={autoComplete}
          onChange={e => onChange(e.target.value)} />
        <button type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
    </div>
  )
}

/** Ventana "Mi perfil": datos de la cuenta y cambio de contraseña (cualquier rol). */
export default function PerfilModal({ onClose }: { onClose: () => void }) {
  const { user, logout } = useAuthStore()
  const router = useRouter()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [guardando, setGuardando] = useState(false)

  const coincide = nueva === confirmar
  const valida = actual !== '' && passwordSegura(nueva) && coincide && nueva !== actual

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!valida || guardando) return
    setGuardando(true)
    try {
      await cambiarPassword(actual, nueva)
    } catch (error) {
      toast.error(errMsg(error, 'No se pudo cambiar la contraseña'))
      setGuardando(false)
      return
    }
    // El servidor cerró todas las sesiones: se vuelve a iniciar con la contraseña nueva.
    await logout()
    toast.success('Contraseña actualizada. Inicia sesión con la nueva.')
    router.push('/login')
  }

  return createPortal(
    <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <div className="perfil-modal" role="dialog" aria-modal="true" aria-labelledby="perfil-titulo">
        <div className="perfil-head">
          <h2 id="perfil-titulo"><UserRound size={18} aria-hidden="true" /> Mi perfil</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <dl className="perfil-datos">
          <div><dt>Nombre</dt><dd>{user?.nombre || '—'}</dd></div>
          <div><dt>Usuario</dt><dd>{user?.username}</dd></div>
          <div><dt>Rol</dt><dd>{user?.rol}</dd></div>
        </dl>
        <form className="perfil-form" onSubmit={guardar}>
          <h3><KeyRound size={16} aria-hidden="true" /> Cambiar contraseña</h3>
          <CampoPassword id="perfil-actual" label="Contraseña actual" value={actual} onChange={setActual} autoComplete="current-password" />
          <CampoPassword id="perfil-nueva" label="Nueva contraseña" value={nueva} onChange={setNueva} autoComplete="new-password" />
          <p className={`perfil-ayuda${nueva && !passwordSegura(nueva) ? ' perfil-error' : ''}`}>{POLITICA}</p>
          <CampoPassword id="perfil-confirmar" label="Confirmar nueva contraseña" value={confirmar} onChange={setConfirmar} autoComplete="new-password" />
          {confirmar && !coincide && <p className="perfil-ayuda perfil-error">Las contraseñas no coinciden.</p>}
          <p className="perfil-ayuda">Al guardar se cerrarán tus sesiones abiertas, también en otros dispositivos.</p>
          <div className="perfil-acciones">
            <button type="submit" className="btn-yellow" disabled={!valida || guardando}>{guardando ? 'Guardando…' : 'Guardar contraseña'}</button>
            <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
