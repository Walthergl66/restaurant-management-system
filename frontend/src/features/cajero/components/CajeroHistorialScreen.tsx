'use client'

import { useMemo, useState } from 'react'
import { format, isWithinInterval, startOfDay, endOfDay, subDays, startOfMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import { CalendarDays, Eye, Printer, RefreshCw, Search } from 'lucide-react'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { useCuentas } from '@/features/cuentas/hooks'
import { useHistorialCajas, useMovimientos } from '@/features/caja/hooks'
import { usePedidos } from '@/features/pedidos/hooks'
import { listarComandasPor, reimprimirComanda } from '@/features/comandas/api'
import type { ComandaResponse } from '@/features/comandas/types'
import { useQuery, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { fmt, isNetworkError } from '@/shared/lib/utils'
import { mesaCode, etiquetaMesa } from '@/shared/lib/mesaCode'
import { useMesas } from '@/features/mesas'
import { etiquetaOrigen } from '@/features/comandas/origen'
import { hasPermiso, useAuthStore } from '@/features/auth'
import { codigoCorto } from '@/shared/lib/codigoPedido'

type Tab = 'pedidos' | 'comandas' | 'cuentas' | 'cajas'
type Range = 'hoy' | 'ayer' | '7d' | '30d' | 'mes' | 'custom'

const TABS: { id: Tab; label: string }[] = [
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'comandas', label: 'Comandas' },
  { id: 'cuentas', label: 'Cuentas y pagos' },
  { id: 'cajas', label: 'Turnos de caja' },
]

function rangeToDates(range: Range, from: string, to: string) {
  const now = new Date()
  if (range === 'hoy') return { start: startOfDay(now), end: endOfDay(now) }
  if (range === 'ayer') { const d = subDays(now, 1); return { start: startOfDay(d), end: endOfDay(d) } }
  if (range === '7d') return { start: startOfDay(subDays(now, 6)), end: endOfDay(now) }
  if (range === '30d') return { start: startOfDay(subDays(now, 29)), end: endOfDay(now) }
  if (range === 'mes') return { start: startOfMonth(now), end: endOfDay(now) }
  const s = from ? startOfDay(new Date(from)) : startOfDay(subDays(now, 30))
  const e = to ? endOfDay(new Date(to)) : endOfDay(now)
  return { start: s, end: e }
}

function inRange(dateStr?: string | null, range?: { start: Date; end: Date }) {
  if (!range || !dateStr) return true
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return false
  return isWithinInterval(d, range)
}

export default function CajeroHistorialScreen() {
  const { user } = useAuthStore()
  const puedeReimprimir = hasPermiso(user, 'comandas:reenviar')
  const [tab, setTab] = useState<Tab>('pedidos')
  const [range, setRange] = useState<Range>('hoy')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [q, setQ] = useState('')
  const dates = useMemo(() => rangeToDates(range, from, to), [range, from, to])

  const pedidosQuery = usePedidos()
  const cuentasQuery = useCuentas()
  const cajasQuery = useHistorialCajas()
  const comandasQuery = useQuery<ComandaResponse[]>({
    queryKey: ['comandas', 'historial'],
    queryFn: () => listarComandasPor({}),
    staleTime: 30_000,
  })
  const reimprimir = useMutation({
    mutationFn: (id: number) => reimprimirComanda(id),
    onSuccess: () => toast.success('Reimpresión enviada'),
    onError: () => toast.error('No se pudo enviar la reimpresión'),
  })

  const filteredPedidos = useMemo(() => {
    const query = q.trim().toLowerCase()
    return (pedidosQuery.data ?? []).filter((p) => {
      if (!inRange(p.createdAt, dates)) return false
      if (!query) return true
      return p.codigo.toLowerCase().includes(query) || String(p.mesaId ?? '').includes(query)
    })
  }, [pedidosQuery.data, dates, q])

  const filteredComandas = useMemo(() => {
    const query = q.trim().toLowerCase()
    return (comandasQuery.data ?? []).filter((c) => {
      if (!inRange(c.createdAt, dates)) return false
      if (!query) return true
      return String(c.numeroComanda).includes(query) || c.pedidoCodigo.toLowerCase().includes(query)
    })
  }, [comandasQuery.data, dates, q])

  const filteredCuentas = useMemo(() => {
    const query = q.trim().toLowerCase()
    return (cuentasQuery.data ?? []).filter((c) => {
      const date = c.updatedAt || c.createdAt
      if (!inRange(date, dates)) return false
      if (!query) return true
      return String(c.id).includes(query) || String(c.numeroMesa).includes(query)
    })
  }, [cuentasQuery.data, dates, q])

  const filteredCajas = useMemo(() => {
    return (cajasQuery.data ?? []).filter((c) => inRange(c.abiertaAt, dates))
  }, [cajasQuery.data, dates])

  const active = tab === 'pedidos' ? pedidosQuery : tab === 'comandas' ? comandasQuery : tab === 'cuentas' ? cuentasQuery : cajasQuery
  const isFetching = active.isFetching
  const isError = active.isError
  const isOffline = isNetworkError(active.error)
  const lastUpdatedAt = active.dataUpdatedAt || undefined

  const refetch = () => { pedidosQuery.refetch(); cuentasQuery.refetch(); cajasQuery.refetch(); comandasQuery.refetch() }

  return (
    <CashierShell isFetching={isFetching} isError={isError} isOffline={isOffline} lastUpdatedAt={lastUpdatedAt}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader title="Historial de operaciones" action={<button className="c-action-secondary" onClick={refetch}><RefreshCw size={16} /> Actualizar</button>} />

        <CashierCard style={{ padding: 16 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {TABS.map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)} style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: tab === t.id ? '1px solid #E09A10' : '1px solid #DDCDB9', background: tab === t.id ? '#F5A719' : '#FFF9F0', color: tab === t.id ? '#191715' : '#66584B' }}>{t.label}</button>
              ))}
            </div>
            <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 180 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A7B6E' }} />
              <input className="c-input" style={{ paddingLeft: 36 }} placeholder="Buscar por número, pedido o mesa" aria-label="Buscar por número, pedido o mesa" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {([['hoy','Hoy'],['ayer','Ayer'],['7d','7 días'],['30d','30 días'],['mes','Este mes'],['custom','Rango']] as [Range,string][]).map(([id,label]) => (
                <button key={id} onClick={() => setRange(id)} style={{ padding: '7px 10px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: range === id ? '1px solid #E09A10' : '1px solid #DDCDB9', background: range === id ? '#FFF4DC' : '#FFF9F0', color: '#211A14' }}>{label}</button>
              ))}
            </div>
            {range === 'custom' && (
              <>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#66584B' }}><CalendarDays size={15} /> Desde <input className="c-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 160 }} /></label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#66584B' }}>Hasta <input className="c-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 160 }} /></label>
              </>
            )}
          </div>
        </CashierCard>

        <CashierCard style={{ overflow: 'hidden' }}>
          {tab === 'pedidos' && <PedidosTab q={pedidosQuery} rows={filteredPedidos} />}
          {tab === 'comandas' && <ComandasTab q={comandasQuery} rows={filteredComandas} puedeReimprimir={puedeReimprimir} onReimprimir={(id) => reimprimir.mutate(id)} reimprimiendoId={reimprimir.isPending ? (reimprimir.variables as number) : null} />}
          {tab === 'cuentas' && <CuentasTab q={cuentasQuery} rows={filteredCuentas} />}
          {tab === 'cajas' && <CajasTab q={cajasQuery} rows={filteredCajas} />}
        </CashierCard>
      </div>
    </CashierShell>
  )
}

function PedidosTab({ q, rows }: { q: { isLoading: boolean; isError: boolean; refetch: () => void }; rows: Array<{ codigo: string; createdAt?: string; mesaId?: number | null; estado: string; total: number }> }) {
  const { data: mesas = [] } = useMesas()
  if (q.isLoading) return <CashierLoadingState label="Cargando pedidos..." />
  if (q.isError) return <CashierErrorState title="No pudimos cargar el historial de pedidos" message="Intenta actualizar nuevamente." onRetry={() => q.refetch()} retryLabel="Volver a intentar" />
  if (rows.length === 0) return <CashierEmptyState title="No hay pedidos en el período seleccionado" description="Ajusta los filtros para consultar otro período." />
  return (
    <div className="table-scroll"><table className="c-table"><thead><tr><th>Código</th><th>Fecha</th><th>Mesa</th><th>Estado</th><th>Total</th></tr></thead><tbody>
      {rows.map((p) => <tr key={p.codigo}><td style={{ fontWeight: 800, color: '#B0064F' }}>#{codigoCorto(p.codigo)}</td><td style={{ color: '#66584B' }}>{p.createdAt ? format(new Date(p.createdAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</td><td>{p.mesaId != null ? etiquetaMesa(p.mesaId, mesas) : '—'}</td><td>{p.estado}</td><td style={{ fontWeight: 800 }}>{fmt(p.total)}</td></tr>)}
    </tbody></table></div>
  )
}

function ComandasTab({ q, rows, puedeReimprimir, onReimprimir, reimprimiendoId }: { q: { isLoading: boolean; isError: boolean; refetch: () => void }; rows: ComandaResponse[]; puedeReimprimir: boolean; onReimprimir: (id: number) => void; reimprimiendoId: number | null }) {
  if (q.isLoading) return <CashierLoadingState label="Cargando comandas..." />
  if (q.isError) return <CashierErrorState title="No pudimos cargar el historial de comandas" message="Intenta actualizar nuevamente." onRetry={() => q.refetch()} retryLabel="Volver a intentar" />
  if (rows.length === 0) return <CashierEmptyState title="No hay comandas en el período seleccionado" description="Ajusta los filtros para consultar otro período." />
  return (
    <div className="table-scroll"><table className="c-table"><thead><tr><th>Comanda</th><th>Pedido</th><th>Origen</th><th>Estado</th><th>Impresión</th><th>Fecha</th><th></th></tr></thead><tbody>
      {rows.map((c) => (
        <tr key={c.id}>
          <td style={{ fontWeight: 800 }}>#{c.numeroComanda}</td>
          <td style={{ color: '#B0064F', fontWeight: 700 }}>{c.pedidoCodigo}</td>
          <td style={{ color: '#66584B' }}>{etiquetaOrigen(c)}</td>
          <td>{c.estado}</td>
          <td style={{ color: c.impresion === 'FALLIDO' ? '#B83232' : c.impresion === 'PENDIENTE' ? '#92400E' : '#66584B' }}>{c.impresion ?? '—'}</td>
          <td style={{ color: '#66584B', fontSize: 13 }}>{c.createdAt ? format(new Date(c.createdAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</td>
          <td>{puedeReimprimir && <button className="c-action-secondary" style={{ minHeight: 34, padding: '6px 10px' }} disabled={reimprimiendoId === c.id} onClick={() => onReimprimir(c.id)}><Printer size={14} /> {reimprimiendoId === c.id ? 'Enviando...' : 'Reimprimir'}</button>}</td>
        </tr>
      ))}
    </tbody></table></div>
  )
}

function CuentasTab({ q, rows }: { q: { isLoading: boolean; isError: boolean; refetch: () => void }; rows: Array<{ id: number; numeroMesa: number; estado: string; total: number; createdAt?: string; updatedAt?: string }> }) {
  if (q.isLoading) return <CashierLoadingState label="Cargando cuentas..." />
  if (q.isError) return <CashierErrorState title="No pudimos cargar el historial de cuentas" message="Intenta actualizar nuevamente." onRetry={() => q.refetch()} retryLabel="Volver a intentar" />
  if (rows.length === 0) return <CashierEmptyState title="No hay cuentas en el período seleccionado" description="Ajusta los filtros para consultar otro período." />
  return (
    <div className="table-scroll"><table className="c-table"><thead><tr><th>Cuenta</th><th>Mesa</th><th>Estado</th><th>Total</th><th>Apertura</th><th>Cierre/Actualización</th></tr></thead><tbody>
      {rows.map((c) => <tr key={c.id}><td style={{ fontWeight: 700 }}>#{c.id}</td><td>Mesa {mesaCode(c.numeroMesa)}</td><td>{c.estado}</td><td style={{ fontWeight: 800 }}>{fmt(c.total)}</td><td style={{ color: '#66584B', fontSize: 13 }}>{c.createdAt ? format(new Date(c.createdAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</td><td style={{ color: '#66584B', fontSize: 13 }}>{c.updatedAt ? format(new Date(c.updatedAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</td></tr>)}
    </tbody></table></div>
  )
}

function CajasTab({ q, rows }: { q: { isLoading: boolean; isError: boolean; refetch: () => void }; rows: Array<{ id: number; estado: string; abiertaPor?: string | null; abiertaAt?: string | null; cierreEsperado?: number | null; cierreReal?: number | null; diferencia?: number | null }> }) {
  const [selected, setSelected] = useState<number | null>(null)
  if (q.isLoading) return <CashierLoadingState label="Cargando turnos de caja..." />
  if (q.isError) return <CashierErrorState title="No pudimos cargar el historial de caja" message="Intenta actualizar nuevamente." onRetry={() => q.refetch()} retryLabel="Volver a intentar" />
  if (rows.length === 0) return <CashierEmptyState title="No hay turnos de caja en el per?odo seleccionado" description="Ajusta los filtros para consultar otro per?odo." />
  return (
    <div style={{ display: 'grid', gap: 14, padding: 14 }}>
      <div className="table-scroll"><table className="c-table"><thead><tr><th>#</th><th>Estado</th><th>Responsable</th><th>Apertura</th><th>Esperado</th><th>Contado</th><th>Diferencia</th><th></th></tr></thead><tbody>
        {rows.map((c) => (
          <tr key={c.id}>
            <td style={{ fontWeight: 700 }}>#{c.id}</td><td>{c.estado}</td><td style={{ color: '#66584B' }}>{c.abiertaPor ?? '?'}</td>
            <td style={{ color: '#66584B', fontSize: 13 }}>{c.abiertaAt ? format(new Date(c.abiertaAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '?'}</td>
            <td>{fmt(c.cierreEsperado)}</td><td>{fmt(c.cierreReal)}</td>
            <td style={{ fontWeight: 800, color: c.diferencia == null ? '#66584B' : c.diferencia === 0 ? '#1F7A4D' : '#B83232' }}>{c.diferencia != null ? fmt(c.diferencia) : '?'}</td>
            <td><button className="c-action-secondary" style={{ minHeight: 34, padding: '6px 10px' }} onClick={() => setSelected(selected === c.id ? null : c.id)}><Eye size={14} /> {selected === c.id ? 'Ocultar' : 'Ver'}</button></td>
          </tr>
        ))}
      </tbody></table></div>
      {selected != null && <CajaMovimientos cajaId={selected} />}
    </div>
  )
}

function CajaMovimientos({ cajaId }: { cajaId: number }) {
  const movQuery = useMovimientos(cajaId)
  const movs = movQuery.data ?? []
  return (
    <div style={{ background: '#F3E9DB', border: '1px solid #DDCDB9', borderRadius: 14, padding: 14 }}>
      <div style={{ fontWeight: 800, color: '#191715', marginBottom: 8 }}>Detalle de turno #{cajaId}</div>
      <div style={{ fontSize: 13, color: '#66584B', marginBottom: 10 }}>Los turnos cerrados son de solo lectura. Se muestran los movimientos registrados.</div>
      {movQuery.isLoading ? <CashierLoadingState label="Cargando movimientos..." /> : movQuery.isError ? <CashierErrorState title="No pudimos cargar movimientos" message="Intenta actualizar nuevamente." onRetry={() => movQuery.refetch()} retryLabel="Volver a intentar" /> : movs.length === 0 ? <CashierEmptyState title="Sin movimientos" /> : (
        <div className="table-scroll"><table className="c-table"><thead><tr><th>Hora</th><th>Tipo</th><th>Concepto</th><th>M?todo</th><th>Monto</th></tr></thead><tbody>
          {movs.map((m) => <tr key={m.id}><td style={{ color: '#66584B' }}>{m.created_at ? format(new Date(m.created_at), 'HH:mm', { locale: es }) : '?'}</td><td>{m.tipo}</td><td>{m.concepto}</td><td>{m.metodo ?? '?'}</td><td style={{ fontWeight: 700, color: m.tipo === 'INGRESO' ? '#1F7A4D' : '#B83232' }}>{m.tipo === 'INGRESO' ? '+' : '-'}{fmt(m.monto)}</td></tr>)}
        </tbody></table></div>
      )}
    </div>
  )
}
