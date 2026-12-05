'use client'
import { useMemo, useState } from 'react'
import { X, Check, Eye, EyeOff } from 'lucide-react'
import { useCrearUsuario, useActualizarUsuario, usePermisos, useTaxonomiaRoles } from '../hooks'
import { useHabilitarRepartidor, useRepartidores, useSuspenderRepartidor } from '@/features/entregas/hooks'
import type { RolDto, UsuarioAdminResponse } from '../types'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'
import { descripcionRol, etiquetaRol, esRolTecnico } from '@/shared/lib/rbac'

export default function UsuarioModal({ editing, roles, onClose }: { editing: UsuarioAdminResponse | null; roles: RolDto[]; onClose: () => void }) {
  const taxonomiaQuery = useTaxonomiaRoles()
  const { data: taxonomia } = taxonomiaQuery

  /* Solo roles humanos asignables por administración. */
  const rolesAsignables = roles.filter(r => r.asignablePorAdmin && !esRolTecnico(r.codigo))

  /* Al editar, el rol actual del usuario se muestra aunque no sea asignable. */
  const rolEnEdicion = editing ? roles.find(r => r.codigo === editing.rol) : undefined
  const rolBloqueado = rolEnEdicion && (!rolEnEdicion.asignablePorAdmin || esRolTecnico(rolEnEdicion.codigo)) ? rolEnEdicion : undefined

  const categoriaAsignables = taxonomia?.categorias.find(c =>
    c.roles.some(r => rolesAsignables.some(a => a.codigo === r.codigo)))

  const [username, setUsername] = useState(editing?.username ?? '')
  const [nombre,   setNombre]   = useState(editing?.nombre ?? '')
  const [password, setPassword] = useState('')
  const [celular,  setCelular]  = useState(editing?.celular ?? '')
  const [showPassword, setShowPassword] = useState(false)
  const [activo,   setActivo]   = useState(editing?.activo ?? true)
  const [rolCodigo, setRolCodigo] = useState(editing?.rol ?? '')

  const permisosQuery = usePermisos()
  const { data: permisosCatalogo = [] } = permisosQuery

  const rolActual = roles.find(r => r.codigo === rolCodigo)
  const esConfigurable = rolActual?.configurable ?? false
  /* El repartidor necesita un celular de contacto (obligatorio). */
  const esRepartidor = rolCodigo === 'DELIVERY'
  const celularFalta = esRepartidor && !celular.trim()

  const defaultsDeRol = (codigo: string) => roles.find(r => r.codigo === codigo)?.permisos ?? []
  const [permisos, setPermisos] = useState<string[]>(
    editing?.permisos?.length ? editing.permisos : defaultsDeRol(editing?.rol ?? rolCodigo),
  )

  const tienePermisoReparto = esRepartidor || (editing?.permisos ?? []).includes('delivery:mis-entregas') || permisos.includes('delivery:mis-entregas')
  const mostrarConfigRepartidor = !!editing && (tienePermisoReparto || rolCodigo === 'DELIVERY')
  const repartidoresQuery = useRepartidores()
  const habilitarRepartidor = useHabilitarRepartidor()
  const suspenderRepartidor = useSuspenderRepartidor()
  const repartidor = repartidoresQuery.data?.find(r => r.usuarioId === editing?.id)

  const cambiarRol = (nuevoRol: string) => {
    const actuales = new Set(permisos)
    const esSetDe = (codigo: string) => {
      const delRol = defaultsDeRol(codigo)
      return delRol.length === permisos.length && delRol.every(p => actuales.has(p))
    }
    if (esSetDe(rolCodigo) || esSetDe(editing?.rol ?? '')) {
      setPermisos(defaultsDeRol(nuevoRol))
    }
    setRolCodigo(nuevoRol)
  }

  const togglePermiso = (codigo: string) =>
    setPermisos(lista => lista.includes(codigo) ? lista.filter(p => p !== codigo) : [...lista, codigo])

  const porModulo = useMemo(() => {
    const grupos = new Map<string, { codigo: string; descripcion: string }[]>()
    for (const p of permisosCatalogo) {
      const lista = grupos.get(p.modulo) ?? []
      lista.push({ codigo: p.codigo, descripcion: p.descripcion })
      grupos.set(p.modulo, lista)
    }
    return [...grupos.entries()]
  }, [permisosCatalogo])

  const crear = useCrearUsuario({ onSaved: onClose })
  const actualizar = useActualizarUsuario({ onSaved: onClose })
  const isPending = crear.isPending || actualizar.isPending

  const guardar = () => {
    if (editing) {
      actualizar.mutate({
        id: editing.id,
        payload: {
          nombre, rolCodigo, activo,
          ...(esRepartidor ? { celular: celular.trim() } : {}),
          ...(esConfigurable ? { permisos } : {}),
        },
      })
    } else {
      crear.mutate({
        username, nombre, password, rolCodigo,
        ...(esRepartidor ? { celular: celular.trim() } : {}),
        ...(esConfigurable ? { permisos } : {}),
      })
    }
  }

  const fields = editing
    ? [{ label: 'NOMBRE', value: nombre, set: setNombre, type: 'text' }]
    : [{ label: 'USUARIO', value: username, set: setUsername, type: 'text' }, { label: 'NOMBRE', value: nombre, set: setNombre, type: 'text' }, { label: 'CONTRASEÑA', value: password, set: setPassword, type: 'password' }]

  const muestraChecklist = esConfigurable && permisosCatalogo.length > 0
  const queries = esConfigurable ? [taxonomiaQuery, permisosQuery] : [taxonomiaQuery]
  const datosDisponibles = !hasQueryIssue(queries)

  return (
    <div className="overlay">
      <div style={{ width: '100%', maxWidth: 560, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 20, padding: 24, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <h2 style={{ fontWeight: 700, fontSize: 16 }}>{editing ? 'Editar usuario' : 'Nuevo usuario'}</h2>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              Asigna solo roles humanos autorizados. Las identidades técnicas no se gestionan como personal.
            </p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }} aria-label="Cerrar"><X size={18} /></button>
        </div>
        <QueryBoundary queries={queries} label="los roles y las funcionalidades del usuario">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {fields.map(({ label, value, set, type }) => (
            <div key={label}>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>{label}</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={type === 'password' && showPassword ? 'text' : type}
                  value={value}
                  onChange={e => set(label === 'USUARIO' ? e.target.value.trim().toLowerCase() : e.target.value)}
                  className="input"
                  style={type === 'password' ? { paddingRight: 44 } : undefined}
                />
                {type === 'password' && (
                  <button
                    type="button"
                    onClick={() => setShowPassword(visible => !visible)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    style={{
                      position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: 2, border: 'none', background: 'transparent',
                      color: 'var(--muted)', cursor: 'pointer',
                    }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                )}
              </div>
            </div>
          ))}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>
              ROL DEL USUARIO
            </label>
            <div role="radiogroup" aria-label="Rol del usuario" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {categoriaAsignables && (
                <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: 'var(--yellow)' }}>
                  {categoriaAsignables.descripcion}
                </p>
              )}
              {rolBloqueado && (
                <TarjetaRol
                  rol={rolBloqueado}
                  seleccionado={rolCodigo === rolBloqueado.codigo}
                  bloqueado
                  nota="Rol actual no asignable desde el panel. No puede reasignarse a roles técnicos o restringidos."
                  onSelect={() => cambiarRol(rolBloqueado.codigo)}
                />
              )}
              {rolesAsignables.map(r => (
                <TarjetaRol
                  key={r.id}
                  rol={r}
                  seleccionado={rolCodigo === r.codigo}
                  onSelect={() => cambiarRol(r.codigo)}
                />
              ))}
            </div>
            {!rolCodigo && (
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Elige el rol del usuario para poder guardarlo.</p>
            )}
            {rolActual && (
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                Rol seleccionado: <strong style={{ color: 'var(--text)' }}>{etiquetaRol(rolActual.codigo)}</strong>. {rolActual.configurable ? 'Sus funcionalidades pueden ajustarse por usuario.' : 'Sus funcionalidades son fijas por política del rol.'}
              </p>
            )}
          </div>
          {esRepartidor && (
            <div>
              <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 5 }}>CELULAR DE CONTACTO</label>
              <input type="tel" value={celular} onChange={e => setCelular(e.target.value)} className="input" maxLength={20} />
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                Obligatorio. La cuenta nace habilitada: entrégale el usuario y la contraseña al repartidor. Tú controlas su contraseña, su habilitación y su acceso.
              </p>
            </div>
          )}
          {editing && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
              <input type="checkbox" checked={activo} onChange={e => setActivo(e.target.checked)} />
              Activo
            </label>
          )}

          {mostrarConfigRepartidor && (
            <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase' }}>CONFIGURACIÓN DE REPARTIDOR</p>
                  <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                    Estado: <strong style={{ color: 'var(--text)' }}>{repartidor?.estado ?? 'PENDIENTE / sin perfil'}</strong>
                    {repartidor?.habilitadoAt ? ` · Habilitado: ${new Date(repartidor.habilitadoAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {repartidor?.estado !== 'HABILITADO' && (
                    <button type="button" className="btn-ghost" disabled={habilitarRepartidor.isPending || !editing} onClick={() => editing && habilitarRepartidor.mutate(editing.id)}>
                      Habilitar para realizar entregas
                    </button>
                  )}
                  {repartidor?.estado === 'HABILITADO' && (
                    <button type="button" className="btn-ghost" disabled={suspenderRepartidor.isPending || !editing} onClick={() => editing && suspenderRepartidor.mutate(editing.id)} style={{ color: 'var(--error)' }}>
                      Deshabilitar repartidor
                    </button>
                  )}
                </div>
              </div>
              <p style={{ fontSize: 11, color: 'var(--muted)' }}>
                La habilitación es operativa y distinta de la cobertura delivery del restaurante. Si no hay perfil, se creará al habilitar.
              </p>
            </div>
          )}

          {muestraChecklist && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase' }}>FUNCIONALIDADES</label>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{permisos.length} seleccionadas</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {porModulo.map(([modulo, items]) => (
                  <div key={modulo} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--yellow)', marginBottom: 6 }}>{modulo}</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {items.map(p => (
                        <label key={p.codigo} style={{ display: 'grid', gridTemplateColumns: '18px 1fr auto', alignItems: 'start', gap: 8, fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={permisos.includes(p.codigo)}
                            onChange={() => togglePermiso(p.codigo)}
                            style={{ marginTop: 2 }}
                          />
                          <span>{p.descripcion}</span>
                          <span style={{ fontSize: 10, color: 'var(--dim)', whiteSpace: 'nowrap' }}>{tipoPermiso(p.codigo)}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        </QueryBoundary>
        <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
          <button className="btn-yellow" style={{ flex: 1, justifyContent: 'center' }} onClick={guardar} disabled={!datosDisponibles || isPending || !nombre || !rolCodigo || celularFalta || (!editing && !username) || (muestraChecklist && permisos.length === 0)}>
            <Check size={14} /> {isPending ? 'Guardando…' : 'Guardar'}
          </button>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

function TarjetaRol({ rol, seleccionado, bloqueado = false, nota, onSelect }: {
  rol: RolDto
  seleccionado: boolean
  bloqueado?: boolean
  nota?: string
  onSelect: () => void
}) {
  const label = etiquetaRol(rol.codigo)
  const descripcion = descripcionRol(rol.codigo) || rol.descripcion
  return (
    <button
      type="button"
      role="radio"
      aria-checked={seleccionado}
      disabled={bloqueado}
      onClick={onSelect}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
        padding: '10px 12px', borderRadius: 12, cursor: bloqueado ? 'default' : 'pointer',
        border: `1px solid ${seleccionado ? 'var(--yellow)' : 'var(--border)'}`,
        background: seleccionado ? 'rgba(245,166,35,.10)' : 'var(--surface-2)',
        color: 'var(--text)', opacity: bloqueado ? .75 : 1,
      }}
    >
      <span style={{
        width: 14, height: 14, borderRadius: '50%', flexShrink: 0,
        border: `2px solid ${seleccionado ? 'var(--yellow)' : 'var(--border)'}`,
        background: seleccionado ? 'var(--yellow)' : 'transparent',
      }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>{label}</span>
        <span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{descripcion}</span>
        {nota && <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>{nota}</span>}
      </span>
      <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0 }}>{rol.permisos.length} func.</span>
    </button>
  )
}

function tipoPermiso(codigo: string) {
  const accion = codigo.split(':')[1] ?? ''
  if (/(ver|consultar|listar|historial)/.test(accion)) return 'Consulta'
  return 'Operación'
}
