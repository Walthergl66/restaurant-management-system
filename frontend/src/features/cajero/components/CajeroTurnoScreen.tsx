'use client'

import { useState } from 'react'
import { Lock, Plus, TrendingDown, TrendingUp, Unlock, Wallet } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { fmt, isNetworkError } from '@/shared/lib/utils'
import { useCajaAbierta, useHistorialCajas, useMovimientos } from '@/features/caja/hooks'
import AperturaModal from '@/features/caja/components/AperturaModal'
import CierreModal from '@/features/caja/components/CierreModal'
import EgresoModal from '@/features/caja/components/EgresoModal'
import IngresoModal from '@/features/caja/components/IngresoModal'

export default function CajeroTurnoScreen() {
  const [showApertura, setShowApertura] = useState(false)
  const [showCierre, setShowCierre] = useState(false)
  const [showEgreso, setShowEgreso] = useState(false)
  const [showIngreso, setShowIngreso] = useState(false)

  const cajaQuery = useCajaAbierta()
  const historialQuery = useHistorialCajas()
  const caja = cajaQuery.data ?? null
  const movimientosQuery = useMovimientos(caja?.id)
  const movimientos = movimientosQuery.data ?? []
  const historial = historialQuery.data ?? []
  const ingresos = movimientos.filter((m) => m.tipo === 'INGRESO').reduce((a, m) => a + Number(m.monto || 0), 0)
  const egresos = movimientos.filter((m) => m.tipo === 'EGRESO').reduce((a, m) => a + Number(m.monto || 0), 0)
  const efectivoEsperado = Number(caja?.aperturaInicial ?? 0) + ingresos - egresos
  const lastUpdatedAt = Math.max(cajaQuery.dataUpdatedAt || 0, historialQuery.dataUpdatedAt || 0, movimientosQuery.dataUpdatedAt || 0) || undefined

  return (
    <CashierShell isFetching={cajaQuery.isFetching || historialQuery.isFetching || movimientosQuery.isFetching} isError={cajaQuery.isError || historialQuery.isError} isOffline={isNetworkError(cajaQuery.error) || isNetworkError(historialQuery.error)} lastUpdatedAt={lastUpdatedAt}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader
          title="Caja del turno"
          subtitle="Apertura, movimientos, arqueo y cierre del turno"
          action={caja ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="c-action-secondary" onClick={() => setShowIngreso(true)}><Plus size={16} /> Registrar ingreso</button>
              <button className="c-action-secondary" onClick={() => setShowEgreso(true)}><Plus size={16} /> Registrar egreso</button>
              <button className="c-action-primary" onClick={() => setShowCierre(true)}><Lock size={16} /> Cerrar caja</button>
            </div>
          ) : !cajaQuery.isLoading && !cajaQuery.isError ? (
            <button className="c-action-primary" onClick={() => setShowApertura(true)}><Unlock size={16} /> Abrir caja</button>
          ) : undefined}
        />

        {cajaQuery.isLoading ? (
          <CashierCard><CashierLoadingState label="Cargando estado de caja..." /></CashierCard>
        ) : cajaQuery.isError ? (
          <CashierCard><CashierErrorState title="No pudimos cargar el estado de la caja" message="Intenta actualizar nuevamente." onRetry={() => cajaQuery.refetch()} retryLabel="Volver a intentar" /></CashierCard>
        ) : !caja ? (
          <CashierCard style={{ padding: 28 }}>
            <div style={{ maxWidth: 560, margin: '0 auto', textAlign: 'center', display: 'grid', gap: 12 }}>
              <div style={{ width: 64, height: 64, borderRadius: 20, background: '#F3E9DB', display: 'inline-grid', placeItems: 'center', color: '#B45309', margin: '0 auto' }}><Wallet size={30} /></div>
              <h2 style={{ margin: 0, fontSize: 28, color: '#191715' }}>Tu caja aún no está abierta</h2>
              <p style={{ margin: 0, color: '#66584B', fontSize: 14 }}>Registra el efectivo inicial disponible antes de comenzar a realizar cobros. El fondo inicial es efectivo físico y no constituye una venta.</p>
              <div><button className="c-action-primary" onClick={() => setShowApertura(true)}><Unlock size={16} /> Abrir caja</button></div>
            </div>
          </CashierCard>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <Metric label="Fondo inicial" value={fmt(caja.aperturaInicial)} />
              <Metric label="Ingresos registrados" value={fmt(ingresos)} tone="#28734B" />
              <Metric label="Egresos registrados" value={fmt(egresos)} tone="#B83232" />
              <Metric label="Efectivo esperado" value={fmt(efectivoEsperado)} tone="#191715" strong />
            </div>

            <CashierCard style={{ padding: 18, background: '#191715', borderColor: '#3a332c', color: '#F5EDE1' }}>
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 12, color: '#D8C7B4' }}>Turno abierto</div>
                <div style={{ fontWeight: 800, fontSize: 20 }}>Caja #{caja.id} · {caja.abiertaPor ?? '—'}</div>
                <div style={{ fontSize: 13, color: '#D8C7B4' }}>Abierta el {caja.abiertaAt ? format(new Date(caja.abiertaAt), 'dd/MM/yyyy HH:mm', { locale: es }) : '—'}</div>
              </div>
            </CashierCard>

            <CashierCard style={{ overflow: 'hidden' }}>
              <div style={{ padding: '16px 18px', borderBottom: '1px solid #DDCDB9' }}>
                <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Movimientos del turno</h2>
              </div>
              {movimientosQuery.isLoading ? <CashierLoadingState label="Cargando movimientos..." />
                : movimientosQuery.isError ? <CashierErrorState title="No pudimos cargar los movimientos" message="Intenta actualizar nuevamente." onRetry={() => movimientosQuery.refetch()} retryLabel="Volver a intentar" />
                : movimientos.length === 0 ? <CashierEmptyState title="Sin movimientos registrados" description="Los ingresos y egresos del turno aparecerán aquí." />
                : (
                  <div className="table-scroll">
                    <table className="c-table">
                      <thead><tr><th>Hora</th><th>Tipo</th><th>Concepto</th><th>Método</th><th>Monto</th></tr></thead>
                      <tbody>
                        {movimientos.map((m) => (
                          <tr key={m.id}>
                            <td style={{ color: '#66584B' }}>{m.created_at ? format(new Date(m.created_at), 'HH:mm', { locale: es }) : '—'}</td>
                            <td>
                              <span className="c-badge" style={{ background: m.tipo === 'INGRESO' ? 'rgba(40,115,75,.14)' : 'rgba(184,50,50,.12)', color: m.tipo === 'INGRESO' ? '#1F7A4D' : '#B83232' }}>
                                {m.tipo === 'INGRESO' ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {m.tipo}
                              </span>
                            </td>
                            <td style={{ fontWeight: 600 }}>{m.concepto}</td>
                            <td style={{ color: '#66584B' }}>{m.metodo ?? '—'}</td>
                            <td style={{ fontWeight: 800, color: m.tipo === 'INGRESO' ? '#1F7A4D' : '#B83232' }}>{m.tipo === 'INGRESO' ? '+' : '-'}{fmt(m.monto)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </CashierCard>
          </>
        )}

        <CashierCard style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px', borderBottom: '1px solid #DDCDB9' }}>
            <h2 style={{ margin: 0, fontSize: 22, color: '#191715' }}>Historial de cajas</h2>
          </div>
          {historialQuery.isLoading ? <CashierLoadingState label="Cargando historial..." />
            : historialQuery.isError ? <CashierErrorState title="No pudimos cargar el historial de cajas" message="Intenta actualizar nuevamente." onRetry={() => historialQuery.refetch()} retryLabel="Volver a intentar" />
            : historial.length === 0 ? <CashierEmptyState title="Sin historial de cajas" description="Los cierres de caja aparecerán aquí." />
            : (
              <div className="table-scroll">
                <table className="c-table">
                  <thead><tr><th>#</th><th>Estado</th><th>Apertura</th><th>Esperado</th><th>Real</th><th>Diferencia</th><th>Responsable</th><th>Fecha</th></tr></thead>
                  <tbody>
                    {historial.map((c) => (
                      <tr key={c.id}>
                        <td style={{ color: '#66584B' }}>#{c.id}</td>
                        <td><span className="c-badge" style={{ background: c.estado === 'ABIERTA' ? 'rgba(40,115,75,.14)' : 'rgba(102,88,75,.12)', color: c.estado === 'ABIERTA' ? '#1F7A4D' : '#66584B' }}>{c.estado}</span></td>
                        <td style={{ fontWeight: 700 }}>{fmt(c.aperturaInicial)}</td>
                        <td style={{ color: '#66584B' }}>{fmt(c.cierreEsperado)}</td>
                        <td style={{ color: '#66584B' }}>{fmt(c.cierreReal)}</td>
                        <td style={{ fontWeight: 800, color: c.diferencia == null ? '#66584B' : c.diferencia === 0 ? '#1F7A4D' : '#B83232' }}>{c.diferencia != null ? fmt(c.diferencia) : '—'}</td>
                        <td style={{ color: '#66584B' }}>{c.abiertaPor ?? '—'}</td>
                        <td style={{ color: '#66584B', fontSize: 13 }}>{c.abiertaAt ? format(new Date(c.abiertaAt), 'dd/MM/yy HH:mm', { locale: es }) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </CashierCard>
      </div>

      {!caja && showApertura && <AperturaModal onClose={() => setShowApertura(false)} />}
      {showCierre && caja && <CierreModal caja={caja} onClose={() => setShowCierre(false)} />}
      {showIngreso && caja && <IngresoModal cajaId={caja.id} onClose={() => setShowIngreso(false)} />}
      {showEgreso && caja && <EgresoModal cajaId={caja.id} onClose={() => setShowEgreso(false)} />}
    </CashierShell>
  )
}

function Metric({ label, value, tone = '#191715', strong }: { label: string; value: string; tone?: string; strong?: boolean }) {
  return (
    <CashierCard style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: '#66584B', fontWeight: 700 }}>{label}</div>
      <div style={{ marginTop: 8, fontSize: strong ? 30 : 26, fontWeight: 900, color: tone }}>{value}</div>
    </CashierCard>
  )
}
