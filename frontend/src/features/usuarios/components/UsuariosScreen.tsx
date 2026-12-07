'use client'
import { useState } from 'react'
import { Plus, Pencil, Trash2, Shield, UserCheck, UserX, KeyRound } from 'lucide-react'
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

      {/* tabs */}
      <div className="filter-row">
        <div style={{ display: 'flex', gap: 4, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 4, width: 'fit-content' }}>
          {(['usuarios', 'roles'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '8px 20px', borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: 'none', textTransform: 'capitalize',
              background: tab === t ? 'var(--yellow)' : 'none',
              color: tab === t ? '#000' : 'var(--muted)',
            }}>{t}</button>
          ))}
        </div>
        {tab === 'usuarios' && (
          <>
            <select className="input filter-select" value={filtroRol} onChange={e => setFiltroRol(e.target.value)} aria-label="Filtrar por rol">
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
            {filtroRol !== 'TODOS' && (
              <span className="section-hint">{usuariosVisibles.length} usuario(s) con rol {filtroRol}</span>
            )}
          </>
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
              <table className="tbl">
                <thead>
                  <tr>{['Usuario', 'Nombre', 'Rol', 'Celular', 'Estado', 'Acciones'].map(h => <th key={h}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {usuariosVisibles.map(u => (
                    <tr key={u.id}>
                      <td style={{ fontWeight: 700, color: 'var(--yellow)' }}>{u.username}</td>
                      <td style={{ textTransform: 'uppercase' }}>{u.nombre}</td>
                      <td>
                        <span style={{ fontSize: 11, background: 'rgba(245,166,35,.15)', color: 'var(--yellow)', borderRadius: 20, padding: '2px 8px', fontWeight: 600 }}>
                          {u.rol}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--muted)' }}>{u.celular ?? '—'}</td>
                      <td><span className={`badge ${u.activo ? 'badge-abierta' : 'badge-cerrada'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn-ghost" style={{ padding: '6px 8px' }} title="Editar" onClick={() => { setEditing(u); setShowForm(true) }}><Pencil size={13} /></button>
                          <button className="btn-ghost" style={{ padding: '6px 8px' }} title="Cambiar contraseña" onClick={() => setCambiandoPassword(u)}><KeyRound size={13} /></button>
                          <button
                            className="btn-ghost"
                            style={{ padding: '6px 8px' }}
                            title={u.activo ? 'Desactivar' : 'Activar'}
                            disabled={cambiarEstado.isPending}
                            onClick={() => setConfirma({ u, tipo: 'estado' })}
                          >
                            {u.activo ? <UserX size={13} /> : <UserCheck size={13} />}
                          </button>
                          <button
                            className="btn-ghost"
                            style={{ padding: '6px 8px', color: 'var(--error)' }}
                            title="Eliminar definitivamente"
                            disabled={eliminar.isPending}
                            onClick={() => setConfirma({ u, tipo: 'eliminar' })}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          }
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          {taxonomia?.categorias.map(categoria => {
            const rolesHumanos = categoria.roles.filter(r => !esRolTecnico(r.codigo))
            const rolesTecnicos = categoria.roles.filter(r => esRolTecnico(r.codigo))
            return (
              <section key={categoria.codigo} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                  <h2 style={{ fontWeight: 800, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase' }}>{categoria.descripcion}</h2>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>{categoria.codigo}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))', gap: 14 }}>
                  {rolesHumanos.map(r => {
                    const consulta = r.permisos.filter(p => /(ver|consultar|listar|historial)/.test(p.split(':')[1] ?? '')).length
                    const operacion = r.permisos.length - consulta
                    return (
                      <div key={r.id} className="card">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                          <Shield size={16} color="var(--yellow)" />
                          <div style={{ minWidth: 0 }}>
                            <h3 style={{ fontWeight: 700, fontSize: 14 }}>{etiquetaRol(r.codigo)}</h3>
                            <p style={{ fontSize: 11, color: 'var(--muted)' }}>{descripcionRol(r.codigo) || r.descripcion || 'Sin descripción'}</p>
                          </div>
                          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)', flexShrink: 0 }}>{r.permisos.length} permisos</span>
                        </div>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                          <span style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>{consulta} consulta</span>
                          <span style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>{operacion} operación</span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                          {r.permisos.slice(0, 10).map(p => (
                            <span key={p} style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>{p}</span>
                          ))}
                          {r.permisos.length > 10 && (
                            <span style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>+{r.permisos.length - 10} más</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <span style={{ fontSize: 10, borderRadius: 20, padding: '2px 8px', background: r.asignablePorAdmin ? 'rgba(245,166,35,.15)' : 'var(--surface-2)', color: r.asignablePorAdmin ? 'var(--yellow)' : 'var(--muted)' }}>
                            {r.asignablePorAdmin ? 'Asignable desde el panel' : 'No asignable'}
                          </span>
                          <span style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>
                            {r.configurable ? 'Funcionalidades ajustables' : 'Funcionalidades fijas'}
                          </span>
                          <span style={{ fontSize: 10, background: 'var(--surface-2)', color: 'var(--muted)', borderRadius: 20, padding: '2px 8px' }}>
                            {r.origen === 'AUTO_REGISTRO' ? 'Nace por auto-registro' : 'Nace desde el panel'}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {rolesTecnicos.length > 0 && (
                  <div style={{ marginTop: 6, padding: 12, border: '1px dashed var(--border)', borderRadius: 12, background: 'var(--surface-2)' }}>
                    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>Identidades técnicas (no asignables como personal)</p>
                    {rolesTecnicos.map(r => (
                      <div key={r.id} style={{ fontSize: 12, color: 'var(--muted)' }}>
                        <strong style={{ color: 'var(--text)' }}>{etiquetaRol(r.codigo)}</strong>: {descripcionRol(r.codigo) || r.descripcion}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      </QueryBoundary>
      {!hasQueryIssue(queries) && showForm && <UsuarioModal editing={editing} roles={roles} onClose={() => setShowForm(false)} />}
      {cambiandoPassword && <CambiarPasswordModal usuario={cambiandoPassword} onClose={() => setCambiandoPassword(null)} />}

      {confirma?.tipo === 'estado' && (
        <ConfirmDialog
          title={`${confirma.u.activo ? 'Desactivar' : 'Activar'} usuario`}
          message={`¿${confirma.u.activo ? 'Desactivar' : 'Activar'} a "${confirma.u.username}"? Se cerrarán todas sus sesiones activas.`}
          confirmText={confirma.u.activo ? 'Desactivar' : 'Activar'}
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
