'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Banknote, HandCoins, Plus, Receipt, RefreshCw, Wallet } from 'lucide-react'
import { CashierShell } from '@/features/cajero'
import { useCajaAbierta, useMovimientos } from '@/features/caja/hooks'
import { useCuentas } from '@/features/cuentas/hooks'
import { usePorCobrar } from '@/features/cobros/hooks'
import { useComandas, useReimprimir } from '@/features/comandas/hooks'
import { useAuthStore, hasPermiso } from '@/features/auth'
import { fmt, isNetworkError } from '@/shared/lib/utils'

function money(n: number | null | undefined) {
  return fmt(Number(n ?? 0))
}

export default function CajeroResumenScreen() {
  const router = useRouter()
  const { user } = useAuthStore()
  const cuentasQuery = useCuentas()
  const cajaQuery = useCajaAbierta()
  const caja = cajaQuery.data ?? null
  const movsQuery = useMovimientos(caja?.id)
  const porCobrarQuery = usePorCobrar(hasPermiso(user, 'pagos:cobrar'))
  const comandasQuery = useComandas()
  const reimprimir = useReimprimir()

  const cuentasAbiertas = (cuentasQuery.data ?? []).filter((c) => c.estado === 'ABIERTA')
  const cobrosPendientes = porCobrarQuery.data ?? []
  const comandas = (comandasQuery.data ?? []).slice(0, 6)
  const movimientos = movsQuery.data ?? []
  const ingresos = movimientos.filter((m) => m.tipo === 'INGRESO').reduce((a, m) => a + Number(m.monto || 0), 0)
  const egresos = movimientos.filter((m) => m.tipo === 'EGRESO').reduce((a, m) => a + Number(m.monto || 0), 0)
  const totalRegistrado = Number(caja?.aperturaInicial ?? 0) + ingresos - egresos
  const isFetching = cuentasQuery.isFetching || cajaQuery.isFetching || movsQuery.isFetching || porCobrarQuery.isFetching || comandasQuery.isFetching
  const isError = cuentasQuery.isError || cajaQuery.isError || porCobrarQuery.isError || comandasQuery.isError
  const lastUpdatedAt = Math.max(cuentasQuery.dataUpdatedAt || 0, cajaQuery.dataUpdatedAt || 0, movsQuery.dataUpdatedAt || 0, porCobrarQuery.dataUpdatedAt || 0, comandasQuery.dataUpdatedAt || 0) || undefined

  return (
    <CashierShell lastUpdatedAt={lastUpdatedAt} isFetching={isFetching} isError={isError} isOffline={[cajaQuery,movsQuery,cuentasQuery,porCobrarQuery,comandasQuery].some(q=>isNetworkError(q.error))}>
      <div style={{ display: 'grid', gap: 18 }}>
        <section style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'end', flexWrap: 'wrap' }}>
          <div>
            <h1 className="cashier-script" style={{ margin: 0, fontSize: 62, lineHeight: 0.9, color: '#191715', fontFamily: "'Brush Script MT','Segoe Script','Segoe Print',cursive", fontStyle: 'italic' }}>Actividad de hoy</h1>
            <p style={{ margin: '8px 0 0', color: '#66584B', fontSize: 15 }}>Seguimiento operativo del día, cobros pendientes y caja del turno</p>
          </div>
          <button className="btn-yellow" onClick={() => router.push('/cajero/pedidos/nuevo')} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '10px 16px' }}>
            <Plus size={18} /> Nuevo pedido
          </button>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <KpiCard
            icon={<Receipt size={20} />}
            label="Cuentas por cobrar"
            value={cuentasQuery.isError ? '—' : String(cuentasAbiertas.length)}
            detail={cuentasQuery.isError ? 'No se pudo cargar cuentas' : cuentasAbiertas.length ? `${money(cuentasAbiertas.reduce((a, c) => a + Number(c.total || 0), 0))} en cuentas abiertas` : 'Sin cuentas abiertas'}
          />
          <KpiCard
            icon={<HandCoins size={20} />}
            label="Cobros pendientes app"
            value={porCobrarQuery.isError ? '—' : String(cobrosPendientes.length)}
            detail={porCobrarQuery.isError ? 'No se pudieron cargar cobros app' : cobrosPendientes.length ? `${money(cobrosPendientes.reduce((a, c) => a + Number(c.total || 0), 0))} por cobrar` : 'Todos los cobros están al día'}
          />
          <KpiCard
            icon={<Wallet size={20} />}
            label="Total registrado del turno"
            value={cajaQuery.isError ? '—' : caja ? money(totalRegistrado) : '—'}
            detail={cajaQuery.isError ? 'No se pudo cargar la caja' : caja ? `Fondo ${money(caja.aperturaInicial)} · Ingresos ${money(ingresos)} · Egresos ${money(egresos)}` : 'La caja del turno aún no está abierta'}
          />
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <div className="card" style={{ padding: 18, background: '#fffaf2', borderColor: '#d8c7b4' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Cuentas pendientes</h2>
              <Link href="/cajero/cuentas" style={{ color: '#b45309', fontWeight: 700, fontSize: 13 }}>Ver todas</Link>
            </div>
                        {cuentasQuery.isLoading ? (
              <div style={{ color: '#6f6257', padding: 12 }}>Cargando cuentas...</div>
            ) : cuentasQuery.isError ? (
              <div style={{ color: '#b33a3a', padding: 12 }}>No se pudieron cargar cuentas. <button className="btn-ghost" onClick={() => cuentasQuery.refetch()}>Reintentar</button></div>
            ) : !cuentasAbiertas.length ? (
              <div style={{ color: '#6f6257', padding: 12 }}>No hay cuentas pendientes. Todos los cobros están al día.</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {cuentasAbiertas.slice(0, 5).map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #eadcc9' }}>
                    <div>
                      <div style={{ fontWeight: 800, color: '#191715' }}>Mesa {c.numeroMesa} · Cuenta #{c.id}</div>
                      <div style={{ fontSize: 12, color: '#6f6257' }}>{c.pedidos.length} pedido(s) · {c.estado}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ fontWeight: 800, color: '#191715' }}>{money(c.total)}</div>
                      <button className="btn-yellow" style={{ padding: '8px 12px', minHeight: 36 }} onClick={() => router.push('/cajero/cuentas')}>Cobrar</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 18, background: '#191715', color: '#f5ede1', borderColor: '#3a332c' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Banknote size={20} color="#FFB020" />
                <h2 style={{ margin: 0, fontSize: 22 }}>Mi caja</h2>
              </div>
              <span style={{ fontSize: 12, padding: '4px 10px', borderRadius: 999, background: caja ? 'rgba(41,112,75,.22)' : 'rgba(255,176,32,.16)', color: caja ? '#9be3ba' : '#FFB020', border: '1px solid rgba(255,255,255,.08)' }}>
                {caja ? 'Turno abierto' : 'Sin turno abierto'}
              </span>
            </div>
            {caja ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <InfoRow label="Fondo inicial" value={money(caja.aperturaInicial)} />
                <InfoRow label="Ingresos registrados" value={money(ingresos)} />
                <InfoRow label="Egresos registrados" value={money(egresos)} />
                <InfoRow label="Total registrado" value={money(totalRegistrado)} strong />
                <div style={{ fontSize: 12, color: '#d8c7b4' }}>Abierta por {caja.abiertaPor ?? '—'} · {new Date(caja.abiertaAt).toLocaleString('es-EC')}</div>
                <button className="btn-yellow" style={{ marginTop: 6, minHeight: 42 }} onClick={() => router.push('/cajero/turno')}>Gestionar caja</button>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                <p style={{ margin: 0, color: '#d8c7b4' }}>La caja del turno aún no está abierta. Abre caja para registrar movimientos y cobros del turno.</p>
                <button className="btn-yellow" style={{ minHeight: 42 }} onClick={() => router.push('/cajero/turno')}>Ir a caja del turno</button>
              </div>
            )}
          </div>
        </section>

        <section className="card" style={{ padding: 18, background: '#fffaf2', borderColor: '#d8c7b4' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Comandas recientes</h2>
            <Link href="/cajero/comandas" style={{ color: '#b45309', fontWeight: 700, fontSize: 13 }}>Ver todas</Link>
          </div>
                    {comandasQuery.isLoading ? (
            <div style={{ color: '#6f6257', padding: 12 }}>Cargando comandas...</div>
          ) : comandasQuery.isError ? (
            <div style={{ color: '#b33a3a', padding: 12 }}>No se pudieron cargar comandas. <button className="btn-ghost" onClick={() => comandasQuery.refetch()}>Reintentar</button></div>
          ) : !comandas.length ? (
            <div style={{ color: '#6f6257', padding: 12 }}>No hay comandas recientes.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {comandas.map((c) => (
                <div key={c.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 12, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #eadcc9' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, color: '#191715' }}>#{c.numeroComanda} · {c.mesaNumero ? `Mesa ${c.mesaNumero}` : (c.canal ?? c.tipo ?? 'Pedido')}</div>
                    <div style={{ fontSize: 12, color: '#6f6257', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {(c.lineas ?? []).map((l) => `${l.cantidad}x ${l.nombreProducto}`).join(', ')}
                    </div>
                    <div style={{ fontSize: 12, color: '#6f6257' }}>Estado: {c.estado}</div>
                  </div>
                  <button
                    className="btn-ghost"
                    style={{ minHeight: 38, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    disabled={reimprimir.isPending}
                    onClick={() => reimprimir.mutate(c.id)}
                    title="Reimprimir comanda"
                  >
                    <RefreshCw size={15} /> Reimprimir
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </CashierShell>
  )
}

function KpiCard({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="card" style={{ padding: 16, background: '#fffaf2', borderColor: '#d8c7b4' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#b45309', marginBottom: 8 }}>{icon}<span style={{ fontSize: 13, fontWeight: 700, color: '#6f6257' }}>{label}</span></div>
      <div style={{ fontSize: 30, fontWeight: 800, color: '#191715', lineHeight: 1 }}>{value}</div>
      <div style={{ marginTop: 8, fontSize: 12, color: '#6f6257' }}>{detail}</div>
    </div>
  )
}

function InfoRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid rgba(255,255,255,.08)', paddingBottom: 8 }}>
      <span style={{ color: '#d8c7b4', fontSize: 13 }}>{label}</span>
      <span style={{ fontWeight: strong ? 800 : 700, color: strong ? '#FFB020' : '#fff7ee' }}>{value}</span>
    </div>
  )
}


