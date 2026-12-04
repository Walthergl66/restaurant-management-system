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
import { useCajaAbierta, useFondoSugerido, useHistorialCajas, useMovimientos } from '@/features/caja/hooks'
import AperturaModal from '@/features/caja/components/AperturaModal'
import CierreModal from '@/features/caja/components/CierreModal'
import EgresoModal from '@/features/caja/components/EgresoModal'
import IngresoModal from '@/features/caja/components/IngresoModal'

function origenFondoLabel(origen?: string | null) {
  if (origen === 'TURNO_ANTERIOR') return 'Fondo restante del turno anterior'
  if (origen === 'PREDETERMINADO') return 'Fondo predeterminado configurado'
  if (origen === 'MANUAL') return 'Ingreso manual'
  return '?'
}

function CardHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div style={{ padding: '18px 20px 0' }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: '#211A14' }}>{title}</div>
      {subtitle && <div style={{ marginTop: 2, fontSize: 13, color: '#66584B' }}>{subtitle}</div>}
    </div>
  )
}

export default function CajeroTurnoScreen() {
  const [showApertura, setShowApertura] = useState(false)
  const [showCierre, setShowCierre] = useState(false)
  const [showEgreso, setShowEgreso] = useState(false)
  const [showIngreso, setShowIngreso] = useState(false)

  const { data: caja, isLoading: loadingCaja, isError: cajaError, refetch: refetchCaja } = useCajaAbierta()
  const { data: movs, isLoading: loadingMovs, isError: movsError, refetch: refetchMovs } = useMovimientos(caja?.id)
  const { data: historial, isLoading: loadingHist, isError: histError, refetch: refetchHist } = useHistorialCajas()
  const { data: fondoSugerido } = useFondoSugerido(!caja && !loadingCaja)

  const ingresos = movs?.filter((m) => m.tipo === 'INGRESO').reduce((s, m) => s + m.monto, 0) ?? 0
  const egresos = movs?.filter((m) => m.tipo === 'EGRESO').reduce((s, m) => s + m.monto, 0) ?? 0
  const esperado = (caja?.aperturaInicial ?? 0) + ingresos - egresos
  const ultimoCerrado = historial?.find((c) => c.estado === 'CERRADA')

  return (
    <CashierShell>
      <div style={{ display: 'grid', gap: 16, padding: 24 }}>
        <CashierPageHeader title="Caja del turno" subtitle="Abre, controla y cierra el turno con visibilidad clara del efectivo." />

        {caja && !loadingCaja && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <SummaryCard label="Fondo inicial" value={fmt(caja.aperturaInicial)} icon={<Wallet size={18} />} />
            <SummaryCard label="Ingresos registrados" value={fmt(ingresos)} icon={<TrendingUp size={18} />} tone="success" />
            <SummaryCard label="Egresos registrados" value={fmt(egresos)} icon={<TrendingDown size={18} />} tone="danger" />
            <SummaryCard label="Efectivo esperado" value={fmt(esperado)} icon={<Lock size={18} />} tone="accent" />
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <CashierCard>
            <CardHeading title="Estado de caja" subtitle={caja ? 'Turno activo' : 'No hay un turno abierto'} />
            <div style={{ padding: 20 }}>
              {loadingCaja && <CashierLoadingState label="Consultando caja..." />}
              {!loadingCaja && cajaError && <CashierErrorState message={isNetworkError(cajaError) ? 'No se pudo conectar con el servicio de caja.' : 'No se pudo cargar el estado de la caja.'} onRetry={() => { void refetchCaja() }} />}
              {!loadingCaja && !cajaError && caja && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="c-kpi">
                    <div className="c-kpi-label">Caja abierta</div>
                    <div className="c-kpi-value" style={{ fontSize: 28 }}>Turno activo</div>
                    <div className="c-kpi-sub">Abierta por {caja.abiertaPor ?? '?'} ? {format(new Date(caja.abiertaAt), "dd MMM yyyy HH:mm", { locale: es })}</div>
                    <div className="c-kpi-sub">Fondo inicial confirmado: <strong style={{ color: 'var(--text)' }}>{fmt(caja.aperturaInicial)}</strong>{caja.fondoOrigen ? ` ? ${origenFondoLabel(caja.fondoOrigen)}` : ''}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="c-action-secondary" onClick={() => setShowIngreso(true)}><Plus size={16} /> Registrar ingreso</button>
                    <button className="c-action-secondary" onClick={() => setShowEgreso(true)}><Plus size={16} /> Registrar egreso</button>
                    <button className="c-action-primary" onClick={() => setShowCierre(true)}><Lock size={16} /> Cerrar caja</button>
                  </div>
                </div>
              )}
              {!loadingCaja && !cajaError && !caja && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div className="c-kpi">
                    <div className="c-kpi-label">Caja cerrada</div>
                    <div className="c-kpi-value" style={{ fontSize: 28, color: 'var(--muted)' }}>Sin turno activo</div>
                    {ultimoCerrado ? (
                      <div className="c-kpi-sub">?ltimo cierre: {format(new Date(ultimoCerrado.cerradaAt ?? ultimoCerrado.abiertaAt), "dd MMM yyyy HH:mm", { locale: es })}</div>
                    ) : (
                      <div className="c-kpi-sub">No hay turnos cerrados registrados.</div>
                    )}
                  </div>
                  {fondoSugerido && (
                    <div style={{ background: 'rgba(245,167,25,.08)', border: '1px solid rgba(245,167,25,.22)', borderRadius: 12, padding: '12px 14px', display: 'grid', gap: 4 }}>
                      <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>FONDO DISPONIBLE PARA PR?XIMA APERTURA</div>
                      <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--yellow)' }}>{fondoSugerido.montoSugerido != null ? fmt(fondoSugerido.montoSugerido) : '?'}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{origenFondoLabel(fondoSugerido.origen)}{fondoSugerido.turnoAnteriorId ? ` ? Turno #${fondoSugerido.turnoAnteriorId}` : ''}</div>
                    </div>
                  )}
                  <button className="c-action-primary" onClick={() => setShowApertura(true)}><Unlock size={16} /> Abrir caja</button>
                </div>
              )}
            </div>
          </CashierCard>

          <CashierCard>
            <CardHeading title="Movimientos del turno" subtitle={caja ? `Caja #${caja.id}` : 'Abre una caja para registrar movimientos'} />
            <div style={{ padding: 20 }}>
              {loadingMovs && <CashierLoadingState label="Cargando movimientos..." />}
              {!loadingMovs && movsError && <CashierErrorState message={isNetworkError(movsError) ? 'No se pudo conectar para cargar movimientos.' : 'No se pudieron cargar los movimientos.'} onRetry={() => { void refetchMovs() }} />}
              {!loadingMovs && !movsError && !caja && <CashierEmptyState title="Sin caja activa" description="Los movimientos aparecer?n aqu? cuando abras un turno." />}
              {!loadingMovs && !movsError && caja && (!movs || movs.length === 0) && <CashierEmptyState title="Sin movimientos" description="Los ingresos y egresos del turno aparecer?n aqu?." />}
              {!loadingMovs && !movsError && !!movs?.length && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="c-table">
                    <thead><tr><th>Hora</th><th>Concepto</th><th>Tipo</th><th style={{ textAlign: 'right' }}>Monto</th></tr></thead>
                    <tbody>
                      {movs.map((m) => (
                        <tr key={m.id}>
                          <td style={{ fontSize: 12, color: 'var(--muted)' }}>{format(new Date(m.created_at), 'HH:mm')}</td>
                          <td>{m.concepto}</td>
                          <td><span style={{ fontSize: 11, fontWeight: 700, color: m.tipo === 'INGRESO' ? '#1F7A4D' : '#B83232' }}>{m.tipo}</span></td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: m.tipo === 'INGRESO' ? '#1F7A4D' : '#B83232' }}>{m.tipo === 'INGRESO' ? '+' : '-'}{fmt(m.monto)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </CashierCard>
        </div>

        <CashierCard>
          <CardHeading title="Historial de cajas" subtitle="?ltimos turnos registrados" />
          <div style={{ padding: 20 }}>
            {loadingHist && <CashierLoadingState label="Cargando historial..." />}
            {!loadingHist && histError && <CashierErrorState message={isNetworkError(histError) ? 'No se pudo conectar para cargar el historial.' : 'No se pudo cargar el historial de cajas.'} onRetry={() => { void refetchHist() }} />}
            {!loadingHist && !histError && !historial?.length && <CashierEmptyState title="Sin historial" description="Cuando existan turnos cerrados o abiertos, aparecer?n aqu?." />}
            {!loadingHist && !histError && !!historial?.length && (
              <div style={{ overflowX: 'auto' }}>
                <table className="c-table">
                  <thead><tr><th>Apertura</th><th>Cierre</th><th>Fondo</th><th>Esperado</th><th>Real</th><th>Diferencia</th><th>Fondo restante</th><th>Estado</th></tr></thead>
                  <tbody>
                    {historial.map((c) => (
                      <tr key={c.id}>
                        <td>{format(new Date(c.abiertaAt), 'dd/MM HH:mm')}</td>
                        <td style={{ color: 'var(--muted)' }}>{c.cerradaAt ? format(new Date(c.cerradaAt), 'dd/MM HH:mm') : '?'}</td>
                        <td>{fmt(c.aperturaInicial)}</td>
                        <td>{fmt(c.cierreEsperado)}</td>
                        <td>{c.cierreReal == null ? <span style={{ color: 'var(--muted)' }}>Sin arqueo</span> : fmt(c.cierreReal)}</td>
                        <td style={{ fontWeight: 700, color: c.diferencia == null ? 'var(--muted)' : c.diferencia === 0 ? '#1F7A4D' : c.diferencia < 0 ? '#B83232' : '#92400E' }}>{fmt(c.diferencia)}</td>
                        <td>{c.fondoRestante == null ? '?' : fmt(c.fondoRestante)}</td>
                        <td><span style={{ fontSize: 11, fontWeight: 700, color: c.estado === 'ABIERTA' ? 'var(--yellow)' : 'var(--muted)' }}>{c.estado}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </CashierCard>
      </div>

      {showApertura && <AperturaModal onClose={() => setShowApertura(false)} />}
      {showCierre && caja && <CierreModal caja={caja} onClose={() => setShowCierre(false)} />}
      {showIngreso && caja && <IngresoModal cajaId={caja.id} onClose={() => setShowIngreso(false)} />}
      {showEgreso && caja && <EgresoModal cajaId={caja.id} onClose={() => setShowEgreso(false)} />}
    </CashierShell>
  )
}

function SummaryCard({ label, value, icon, tone = 'default' }: { label: string; value: string; icon: React.ReactNode; tone?: 'default' | 'success' | 'danger' | 'accent' }) {
  const colors = {
    default: '#211A14',
    success: '#1F7A4D',
    danger: '#B83232',
    accent: '#A16207',
  } as const
  return (
    <div className="c-kpi">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
        <div className="c-kpi-label">{label}</div>
        <div style={{ color: '#66584B' }}>{icon}</div>
      </div>
      <div className="c-kpi-value" style={{ fontSize: 28, color: colors[tone] }}>{value}</div>
    </div>
  )
}
