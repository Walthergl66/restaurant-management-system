'use client'

import { useState } from 'react'
import { DollarSign, Receipt, Wallet } from 'lucide-react'
import { format, isWithinInterval, startOfDay, endOfDay, subDays, startOfMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { fmt, isNetworkError, pasoElDia, MENSAJE_PASO_EL_DIA } from '@/shared/lib/utils'
import { mesaCode } from '@/shared/lib/mesaCode'
import { useCuentas, useCerrarCuenta } from '@/features/cuentas/hooks'
import type { CuentaResponse } from '@/features/cuentas/types'
import CobrarModal from '@/features/cuentas/components/CobrarModal'
import ConfirmDialog from '@/shared/ui/ConfirmDialog'

export default function CajeroCuentasScreen() {
  const [cobrar, setCobrar] = useState<CuentaResponse | null>(null)
  const [cerrando, setCerrando] = useState<CuentaResponse | null>(null)
  const [range, setRange] = useState<'hoy'|'7d'|'30d'|'mes'|'todo'>('todo')
  const cuentasQuery = useCuentas()
  const cerrar = useCerrarCuenta()
  const cuentas = cuentasQuery.data ?? []
  const now = new Date()
  const bounds = range === 'hoy' ? { start: startOfDay(now), end: endOfDay(now) }
    : range === '7d' ? { start: startOfDay(subDays(now, 6)), end: endOfDay(now) }
    : range === '30d' ? { start: startOfDay(subDays(now, 29)), end: endOfDay(now) }
    : range === 'mes' ? { start: startOfMonth(now), end: endOfDay(now) }
    : null
  const inRange = (d?: string) => !bounds || !d ? true : isWithinInterval(new Date(d), bounds)
  const abiertas = cuentas.filter((c) => c.estado === 'ABIERTA')
  const cerradas = cuentas.filter((c) => c.estado === 'CERRADA' && inRange(c.updatedAt || c.createdAt)).slice(0, 30)

  return (
    <CashierShell isFetching={cuentasQuery.isFetching} isError={cuentasQuery.isError} isOffline={isNetworkError(cuentasQuery.error)} lastUpdatedAt={cuentasQuery.dataUpdatedAt || undefined}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader title="Cuentas y cobros" />
        <CashierCard style={{ padding: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: '#66584B', fontWeight: 700 }}>Per?odo:</span>
            {([['hoy','Hoy'],['7d','7 d?as'],['30d','30 d?as'],['mes','Este mes'],['todo','Todo']] as const).map(([id,label]) => (
              <button key={id} onClick={() => setRange(id)} style={{ padding: '7px 10px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: range === id ? '1px solid #E09A10' : '1px solid #DDCDB9', background: range === id ? '#F5A719' : '#FFF9F0', color: range === id ? '#191715' : '#66584B' }}>{label}</button>
            ))}
          </div>
        </CashierCard>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          <Stat icon={<Receipt size={20} />} label="Abiertas" value={String(abiertas.length)} tone="#B45309" />
          <Stat icon={<Wallet size={20} />} label="Total abierto" value={fmt(abiertas.reduce((s, c) => s + c.total, 0))} tone="#D60865" />
          <Stat icon={<DollarSign size={20} />} label="Cerradas recientes" value={String(cerradas.length)} tone="#28734B" />
        </div>

        <CashierCard style={{ padding: 18 }}>
          <h2 style={{ margin: '0 0 14px', fontSize: 22, color: '#191715' }}>Cuentas pendientes</h2>
          {cuentasQuery.isLoading ? (
            <CashierLoadingState label="Cargando cuentas..." />
          ) : cuentasQuery.isError ? (
            <CashierErrorState title="No pudimos cargar las cuentas" message="Intenta actualizar nuevamente." onRetry={() => cuentasQuery.refetch()} retryLabel="Volver a intentar" />
          ) : abiertas.length === 0 ? (
            <CashierEmptyState title="No hay cuentas pendientes" description="Todas las cuentas están al día." icon={<Receipt size={24} />} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
              {abiertas.map((c) => (
                <div key={c.id} style={{ background: '#F3E9DB', border: '1px solid #DDCDB9', borderRadius: 16, padding: 16, display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, fontSize: 16, color: '#191715' }}>Mesa {mesaCode(c.numeroMesa)}</span>
                    <span className="c-badge" style={{ background: 'rgba(245,167,25,.18)', color: '#92400E' }}>Abierta</span>
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 900, color: '#191715' }}>{fmt(c.total)}</div>
                  <div style={{ fontSize: 12, color: '#66584B' }}>{c.pedidos?.length ?? 0} pedido(s) · {c.createdAt ? format(new Date(c.createdAt), 'HH:mm', { locale: es }) : '—'}</div>
                  {c.atendidoPor && <div style={{ fontSize: 12, color: '#66584B' }}>Atendió: {c.atendidoPor}</div>}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="c-action-primary" style={{ flex: 1, justifyContent: 'center', minHeight: 40 }} disabled={pasoElDia(c.createdAt)} title={pasoElDia(c.createdAt) ? MENSAJE_PASO_EL_DIA : undefined} onClick={() => setCobrar(c)}><DollarSign size={15} /> Cobrar</button>
                    <button className="c-action-secondary" style={{ flex: 1, justifyContent: 'center', minHeight: 40 }} onClick={() => setCerrando(c)}>Cerrar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CashierCard>

        <CashierCard style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px', borderBottom: '1px solid #DDCDB9' }}>
            <h2 style={{ margin: 0, fontSize: 20, color: '#191715' }}>Historial reciente</h2>
          </div>
          {cerradas.length === 0 ? (
            <CashierEmptyState title="Sin historial reciente" description="Las cuentas cerradas aparecerán aquí." />
          ) : (
            <div className="table-scroll">
              <table className="c-table">
                <thead><tr><th>ID</th><th>Mesa</th><th>Atendió</th><th>Total</th><th>Cerrada</th></tr></thead>
                <tbody>
                  {cerradas.map((c) => (
                    <tr key={c.id}>
                      <td style={{ color: '#66584B' }}>#{c.id}</td>
                      <td style={{ fontWeight: 700 }}>Mesa {mesaCode(c.numeroMesa)}</td>
                      <td style={{ color: '#66584B' }}>{c.atendidoPor ?? '—'}</td>
                      <td style={{ fontWeight: 800 }}>{fmt(c.total)}</td>
                      <td style={{ color: '#66584B', fontSize: 13 }}>{c.updatedAt ? format(new Date(c.updatedAt), 'dd/MM/yy HH:mm', { locale: es }) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CashierCard>
      </div>

      {cobrar && <CobrarModal cuenta={cobrar} onClose={() => setCobrar(null)} />}
      {cerrando && (
        <ConfirmDialog
          title="Cerrar cuenta"
          message={`¿Cerrar la cuenta de la mesa ${mesaCode(cerrando.numeroMesa)}? La mesa quedará libre y la cuenta pasará al historial.`}
          confirmText="Cerrar cuenta"
          pending={cerrar.isPending}
          onConfirm={() => cerrar.mutate(cerrando.id, { onSuccess: () => setCerrando(null) })}
          onClose={() => setCerrando(null)}
        />
      )}
    </CashierShell>
  )
}

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return (
    <CashierCard style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: tone, fontSize: 13, fontWeight: 700 }}><span style={{ color: tone }}>{icon}</span>{label}</div>
      <div style={{ marginTop: 8, fontSize: 28, fontWeight: 900, color: '#191715' }}>{value}</div>
    </CashierCard>
  )
}
