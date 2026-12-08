'use client'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { useAuditoria } from '../hooks'
import { format, subDays } from 'date-fns'
import { es } from 'date-fns/locale'
import FiltroLista from '@/shared/ui/FiltroLista'
import QueryBoundary from '@/shared/ui/QueryBoundary'

const TIPO_COLOR: Record<string, string> = {
  CREAR: '#22c55e', ACTUALIZAR: '#F5A623', ELIMINAR: '#ef4444',
  LOGIN: '#3b82f6', LOGOUT: '#8b5cf6', APROBAR: '#22c55e', RECHAZAR: '#ef4444',
}

export default function AuditoriaScreen() {
  const today = new Date()
  const [desde,   setDesde]   = useState(format(subDays(today, 6), 'yyyy-MM-dd'))
  const [hasta,   setHasta]   = useState(format(today, 'yyyy-MM-dd'))
  const [entidad, setEntidad] = useState('')
  const [search,  setSearch]  = useState('')

  const auditoriaQuery = useAuditoria({ desde, hasta })
  const { data: eventos = [], isLoading } = auditoriaQuery

  const entidades = [...new Set(eventos.map(e => e.entidad).filter(Boolean))].sort()
  const filtered = eventos.filter(e =>
    (!entidad || e.entidad === entidad) && (
    !search ||
    e.usuario?.toLowerCase().includes(search.toLowerCase()) ||
    e.tipo?.toLowerCase().includes(search.toLowerCase()) ||
    e.entidad?.toLowerCase().includes(search.toLowerCase())
  ))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800 }}>Auditoría</h1>

      {/* filtros */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '8px 14px', flex: 1, minWidth: 200 }}>
          <Search size={15} color="var(--muted)" />
          <input
            className="input"
            style={{ border: 'none', background: 'none', padding: 0, flex: 1 }}
            placeholder="Buscar usuario, tipo, entidad…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="input" style={{ width: 148, fontSize: 13 }} />
        <span className="section-hint" style={{ alignSelf: 'center' }}>a</span>
        <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="input" style={{ width: 148, fontSize: 13 }} />
        <FiltroLista valor={entidad || 'TODOS'} onChange={v => setEntidad(v === 'TODOS' ? '' : v)} etiquetaTodos="Todas las entidades" ariaLabel="Filtrar por entidad" grupos={[{ titulo: '', opciones: entidades.map(e => ({ valor: e, etiqueta: e })) }]} />
      </div>

      <QueryBoundary queries={[auditoriaQuery]} label="los eventos de auditoría">

      {/* tabla */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {isLoading
          ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</p>
          : filtered.length === 0
            ? <p style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Sin eventos para el período</p>
            : (
              <div style={{ overflowX: 'auto' }}>
                <table className="tbl">
                  <thead>
                    <tr>{['Fecha', 'Usuario', 'Tipo', 'Entidad', 'ID', 'Detalle'].map(h => <th key={h}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, 200).map(ev => (
                      <tr key={ev.id}>
                        <td style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                          {ev.fecha ? format(new Date(ev.fecha), 'dd/MM/yy HH:mm:ss', { locale: es }) : '—'}
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--yellow)', fontSize: 12 }}>{ev.usuario}</td>
                        <td>
                          <span style={{
                            fontSize: 11, fontWeight: 700, borderRadius: 20, padding: '2px 8px',
                            background: `${TIPO_COLOR[ev.tipo] ?? '#888'}22`,
                            color: TIPO_COLOR[ev.tipo] ?? 'var(--muted)',
                          }}>{ev.tipo}</span>
                        </td>
                        <td style={{ fontSize: 12 }}>{ev.entidad}</td>
                        <td style={{ fontSize: 11, color: 'var(--muted)' }}>{ev.entidadId ?? '—'}</td>
                        <td style={{ fontSize: 11, color: 'var(--muted)', maxWidth: 200 }}>
                          {ev.detalle
                            ? <span title={ev.detalle}>{ev.detalle.length > 60 ? ev.detalle.slice(0, 60) + '…' : ev.detalle}</span>
                            : '—'
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      </div>
      </QueryBoundary>
    </div>
  )
}
