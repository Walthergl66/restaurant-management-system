'use client'
import { useState } from 'react'
import { Plus, Pencil, Trash2, Shield, UserCheck, UserX, KeyRound, Filter } from 'lucide-react'
import { useUsuarios, useRoles, useTaxonomiaRoles, useEliminarUsuario, useCambiarEstadoUsuario } from '../hooks'
import type { UsuarioAdminResponse } from '../types'
import UsuarioModal from './UsuarioModal'
import CambiarPasswordModal from './CambiarPasswordModal'
import ConfirmDialog from '@/shared/ui/ConfirmDialog'
import QueryBoundary, { hasQueryIssue } from '@/shared/ui/QueryBoundary'
import { descripcionRol, esRolTecnico, etiquetaRol } from '@/shared/lib/rbac'

type Confirmacion = { u: UsuarioAdminResponse; tipo: 'estado' | 'eliminar' }

export default function UsuariosScreen() {
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing]   = useState<UsuarioAdminResponse | null>(null)
  const [tab, setTab]           = useState<'usuarios' | 'roles'>('usuarios')
  const [filtroRol, setFiltroRol] = useState('TODOS')
  const [confirma, setConfirma] = useState<Confirmacion | null>(null)
  const [cambiandoPassword, setCambiandoPassword] = useState<UsuarioAdminResponse | null>(null)

  const usuariosQuery = useUsuarios()
  const rolesQuery = useRoles()
  const taxonomiaQuery = useTaxonomiaRoles()
  const { data: usuarios = [], isLoading } = usuariosQuery
  const { data: roles = [] } = rolesQuery
  const { data: taxonomia } = taxonomiaQuery
  const eliminar = useEliminarUsuario()
  const cambiarEstado = useCambiarEstadoUsuario()

  const queries = tab === 'usuarios' ? [usuariosQuery, taxonomiaQuery] : [taxonomiaQuery]

  const usuariosVisibles = usuarios.filter(u => filtroRol === 'TODOS' || u.rol === filtroRol)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800 }}>Usuarios y Roles</h1>
        <button className="btn-fuchsia" disabled={hasQueryIssue(queries)} onClick={() => { setEditing(null); setShowForm(true) }}>
          <Plus size={15} /> Nuevo usuario
        </button>
      </div>

      {/* tabs + filtro */}
      <div className="usuarios-barra">
        <div className="usuarios-tabs">
          {(['usuarios', 'roles'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={tab === t ? 'active' : undefined}>{t === 'usuarios' ? 'Usuarios' : 'Roles'}</button>
          ))}
        </div>
        {tab === 'usuarios' && (
          <label className="usuarios-filtro">
            <Filter size={15} aria-hidden="true" />
            <select value={filtroRol} onChange={e => setFiltroRol(e.target.value)} aria-label="Filtrar por rol">
              <option value="TODOS">Todos los roles</option>
              {taxonomia?.categorias.length
                ? taxonomia.categorias.map(categoria => {
                    const visibles = categoria.roles.filter(r => !esRolTecnico(r.codigo))
                    if (!visibles.length) return null
                    return (
                      <optgroup key={categoria.codigo} label={categoria.descripcion}>
                        {visibles.map(r => <option key={r.id} value={r.codigo}>{etiquetaRol(r.codigo)}</option>)}
                      </optgroup>
                    )
                  })
                : roles.filter(r => !esRolTecnico(r.codigo)).map(r => <option key={r.id} value={r.codigo}>{etiquetaRol(r.codigo)}</option>)}
            </select>
          </label>
        )}
      </div>

      <QueryBoundary queries={queries} label={tab === 'usuarios' ? 'los usuarios y sus roles' : 'los roles'}>
      {tab === 'usuarios' ? (
        <>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {isLoading
            ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</p>
            : usuariosVisibles.length === 0
              ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>No hay usuarios con ese rol.</p>
              : (
              <div className="table-scroll"><table className="tbl">
                <thead>
                  <tr>{['Usuario', 'Rol', 'Celular', 'Estado', 'Acciones'].map(h => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {usuariosVisibles.map(u => {
                    const esCliente = u.rol === 'CLIENTE'
                    return (
                    <tr key={u.id} style={u.activo ? undefined : { opacity: .7 }}>
                      <td>
                        <div className="usuario-celda">
                          <span className="usuario-avatar" aria-hidden="true">{(u.nombre || u.username).trim().charAt(0).toUpperCase()}</span>
                          <div>
                            <strong>{u.nombre}</strong>
                            <small>{u.username}</small>
                          </div>
                        </div>
                      </td>
                      <td><span className="usuario-rol">{etiquetaRol(u.rol)}</span></td>
                      <td style={{ color: 'var(--muted)' }}>{u.celular ?? '—'}</td>
                      <td><span className={`badge ${u.activo ? 'badge-abierta' : 'badge-cerrada'}`}>{u.activo ? 'Activo' : esCliente ? 'Bloqueado' : 'Inactivo'}</span></td>
                      <td>
                        <div className="usuario-acciones">
                          {!esCliente && <button className="btn-ghost" title="Editar" onClick={() => { setEditing(u); setShowForm(true) }}><Pencil size={14} /> Editar</button>}
                          {!esCliente && <button className="btn-ghost" title="Cambiar contraseña" onClick={() => setCambiandoPassword(u)}><KeyRound size={14} /> Contraseña</button>}
                          <button
                            className="btn-ghost"
                            disabled={cambiarEstado.isPending}
                            onClick={() => setConfirma({ u, tipo: 'estado' })}
                          >
                            {u.activo ? <UserX size={14} /> : <UserCheck size={14} />} {u.activo ? (esCliente ? 'Bloquear' : 'Desactivar') : (esCliente ? 'Desbloquear' : 'Activar')}
                          </button>
                          <button
                            className="btn-ghost"
                            style={{ color: 'var(--error)' }}
                            title="Eliminar definitivamente"
                            disabled={eliminar.isPending}
                            onClick={() => setConfirma({ u, tipo: 'eliminar' })}
                          >
                            <Trash2 size={14} /> Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table></div>
            )
          }
          </div>
        </>
      ) : (
        <div className="roles-lista">
          {taxonomia?.categorias.map(categoria => (
            <section key={categoria.codigo}>
              <h2 className="roles-categoria">{categoria.descripcion}</h2>
              <div className="roles-grid">
                {categoria.roles.map(r => (
                  <article key={r.id} className="card rol-card">
                    <span className="rol-icono" aria-hidden="true"><Shield size={18} /></span>
                    <div>
                      <h3>{etiquetaRol(r.codigo)}</h3>
                      <p>{descripcionRol(r.codigo) || r.descripcion || 'Sin descripción'}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      </QueryBoundary>
      {!hasQueryIssue(queries) && showForm && <UsuarioModal editing={editing} roles={roles} onClose={() => setShowForm(false)} />}
      {cambiandoPassword && <CambiarPasswordModal usuario={cambiandoPassword} onClose={() => setCambiandoPassword(null)} />}

      {confirma?.tipo === 'estado' && (
        <ConfirmDialog
          title={`${confirma.u.activo ? (confirma.u.rol === 'CLIENTE' ? 'Bloquear' : 'Desactivar') : (confirma.u.rol === 'CLIENTE' ? 'Desbloquear' : 'Activar')} usuario`}
          message={`¿${confirma.u.activo ? (confirma.u.rol === 'CLIENTE' ? 'Bloquear' : 'Desactivar') : (confirma.u.rol === 'CLIENTE' ? 'Desbloquear' : 'Activar')} a "${confirma.u.username}"? Se cerrarán todas sus sesiones activas.`}
          confirmText={confirma.u.activo ? (confirma.u.rol === 'CLIENTE' ? 'Bloquear' : 'Desactivar') : (confirma.u.rol === 'CLIENTE' ? 'Desbloquear' : 'Activar')}
          variant={confirma.u.activo ? 'danger' : 'primary'}
          pending={cambiarEstado.isPending}
          onConfirm={() => cambiarEstado.mutate(
            { id: confirma.u.id, activo: !confirma.u.activo },
            { onSuccess: () => setConfirma(null) },
          )}
          onClose={() => setConfirma(null)}
        />
      )}

      {confirma?.tipo === 'eliminar' && (
        <ConfirmDialog
          title="Eliminar usuario"
          message={`¿Eliminar definitivamente a "${confirma.u.username}"? Esta acción no se puede deshacer.`}
          confirmText="Eliminar"
          pending={eliminar.isPending}
          onConfirm={() => eliminar.mutate(confirma.u.id, { onSuccess: () => setConfirma(null) })}
          onClose={() => setConfirma(null)}
        />
      )}
    </div>
  )
}
