'use client'
import { useState } from 'react'
import { Check, Eye, EyeOff, X } from 'lucide-react'
import { useCambiarPasswordUsuario } from '../hooks'
import type { UsuarioAdminResponse } from '../types'

/** El administrador define una contraseña nueva para una cuenta (p. ej. la de un repartidor). */
export default function CambiarPasswordModal({ usuario, onClose }: { usuario: UsuarioAdminResponse; onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const cambiar = useCambiarPasswordUsuario({ onSaved: onClose })
  const valida = password.length >= 6 && password.length <= 72

  return (
    <div className="overlay">
      <div style={{ width: '100%', maxWidth: 420, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 20, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <h2 style={{ fontWeight: 700, fontSize: 16 }}>Cambiar contraseña</h2>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              {usuario.nombre} ({usuario.username}). La persona deberá iniciar sesión de nuevo con la contraseña nueva.
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>NUEVA CONTRASEÑA</label>
        <div style={{ position: 'relative' }}>
          <input
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="input"
            style={{ paddingRight: 44 }}
            autoFocus
          />
          <button
            type="button"
            onClick={() => setVisible(v => !v)}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--muted)', cursor: 'pointer' }}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Entre 6 y 72 caracteres.</p>
        <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
          <button className="btn-yellow" style={{ flex: 1, justifyContent: 'center' }} disabled={!valida || cambiar.isPending}
            onClick={() => cambiar.mutate({ id: usuario.id, nuevaPassword: password })}>
            <Check size={14} /> {cambiar.isPending ? 'Guardando…' : 'Guardar'}
          </button>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
