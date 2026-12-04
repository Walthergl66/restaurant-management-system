'use client'
import { useMemo, useState } from 'react'
import { fmt } from '@/shared/lib/utils'
import { useCerrarCaja } from '../hooks'
import type { CajaResponse } from '../types'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

const DENOMS = [100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.01]

export default function CierreModal({ caja, onClose }: { caja: CajaResponse; onClose: () => void }) {
  const [montoReal, setMontoReal] = useState('')
  const [porDenom, setPorDenom] = useState(false)
  const [denoms, setDenoms] = useState<Record<string, string>>({})
  const m = useCerrarCaja({ onCerrado: onClose })
  const esperado = Number(caja.cierreEsperado ?? 0)
  const totalDenoms = useMemo(() => DENOMS.reduce((acc, d) => acc + d * (parseInt(denoms[String(d)] || '0', 10) || 0), 0), [denoms])
  const contado = porDenom ? totalDenoms : parseFloat(montoReal)
  const hasContado = porDenom ? true : (montoReal.trim() !== '' && Number.isFinite(contado) && contado >= 0)
  const diferencia = useMemo(() => (hasContado ? contado - esperado : null), [contado, esperado, hasContado])

  const diffColor = diferencia == null ? 'var(--muted)' : diferencia === 0 ? '#1F7A4D' : diferencia < 0 ? '#B83232' : '#92400E'
  const diffLabel = diferencia == null ? '—' : diferencia === 0 ? 'Caja cuadrada' : diferencia < 0 ? 'Faltante' : 'Sobrante'

  return (
    <SimpleModal title="Cerrar caja" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'grid', gap: 6, fontSize: 13, color: 'var(--muted)' }}>
          <div>Fondo inicial: <strong style={{ color: 'var(--text)' }}>{fmt(caja.aperturaInicial)}</strong></div>
          <div>Efectivo esperado: <strong style={{ color: 'var(--yellow)' }}>{fmt(caja.cierreEsperado)}</strong></div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <label style={{ fontSize: 13, color: 'var(--muted)', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={porDenom} onChange={(e) => setPorDenom(e.target.checked)} /> Conteo por denominaciones
          </label>
        </div>
        {!porDenom ? (
          <Field label="Efectivo contado f?sicamente">
            <input type="number" min="0" step="0.01" value={montoReal} onChange={(e) => setMontoReal(e.target.value)} className="input" placeholder="0.00" />
          </Field>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Denominaciones (USD)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8, maxHeight: 220, overflow: 'auto' }}>
              {DENOMS.map((d) => (
                <label key={d} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <span style={{ width: 56, color: 'var(--muted)' }}>${d.toFixed(2)}</span>
                  <input type="number" min="0" step="1" className="input" style={{ minHeight: 34, padding: '6px 8px' }} value={denoms[String(d)] ?? ''} onChange={(e) => setDenoms((p) => ({ ...p, [String(d)]: e.target.value }))} placeholder="0" />
                </label>
              ))}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>Total contado: <strong style={{ color: 'var(--text)' }}>{fmt(totalDenoms)}</strong></div>
          </div>
        )}
        <div style={{ background: 'rgba(245,167,25,.08)', border: '1px solid rgba(245,167,25,.22)', borderRadius: 12, padding: '10px 12px', fontSize: 13 }}>
          <div style={{ color: 'var(--muted)' }}>Diferencia (contado - esperado)</div>
          <div style={{ fontWeight: 800, color: diffColor, fontSize: 18 }}>{diferencia == null ? '—' : fmt(diferencia)}</div>
          <div style={{ color: diffColor, fontWeight: 700 }}>{diffLabel}</div>
        </div>
        <ModalFooter onClose={onClose} onSave={() => m.mutate({ id: caja.id, montoReal: contado })} loading={m.isPending} disabled={!hasContado} label="Cerrar caja" />
      </div>
    </SimpleModal>
  )
}
