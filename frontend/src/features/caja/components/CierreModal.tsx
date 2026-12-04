'use client'
import { useMemo, useState } from 'react'
import { fmt } from '@/shared/lib/utils'
import { useCerrarCaja, useFondoSugerido } from '../hooks'
import type { CajaResponse } from '../types'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

const DENOMS = [100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.01]
const round2 = (n: number) => Math.round(n * 100) / 100

export default function CierreModal({ caja, onClose }: { caja: CajaResponse; onClose: () => void }) {
  const { data: sugerido } = useFondoSugerido(true)
  const [montoReal, setMontoReal] = useState('')
  const [porDenom, setPorDenom] = useState(false)
  const [denoms, setDenoms] = useState<Record<string, string>>({})
  const [retiro, setRetiro] = useState<string>('')
  const [retiroTouched, setRetiroTouched] = useState(false)
  const m = useCerrarCaja({ onCerrado: onClose })

  const esperado = Number(caja.cierreEsperado ?? 0)
  const totalDenoms = useMemo(() => DENOMS.reduce((acc, d) => acc + d * (parseInt(denoms[String(d)] || '0', 10) || 0), 0), [denoms])
  const contado = porDenom ? totalDenoms : parseFloat(montoReal)
  const hasContado = porDenom ? true : (montoReal.trim() !== '' && Number.isFinite(contado) && contado >= 0)
  const diferencia = useMemo(() => (hasContado ? round2(contado - esperado) : null), [contado, esperado, hasContado])

  const fondoPredeterminado = Number(sugerido?.fondoPredeterminado ?? 20)
  const retiroSugerido = hasContado ? Math.max(0, round2(contado - fondoPredeterminado)) : 0
  const retiroValue = retiroTouched ? (parseFloat(retiro) || 0) : retiroSugerido
  const fondoRestante = hasContado ? round2(contado - retiroValue) : null

  const retiroInvalido = hasContado && (retiroValue < 0 || retiroValue > contado || (fondoRestante ?? 0) < 0)
  const canSave = hasContado && !retiroInvalido && !m.isPending

  const diffColor = diferencia == null ? 'var(--muted)' : diferencia === 0 ? '#1F7A4D' : diferencia < 0 ? '#B83232' : '#92400E'
  const diffLabel = diferencia == null ? '?' : diferencia === 0 ? 'Caja cuadrada' : diferencia < 0 ? 'Faltante' : 'Sobrante'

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
            <input type="number" min="0" step="0.01" value={montoReal} onChange={(e) => { setMontoReal(e.target.value); if (!retiroTouched) setRetiro('') }} className="input" placeholder="0.00" />
          </Field>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>Denominaciones (USD)</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8, maxHeight: 180, overflow: 'auto' }}>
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
          <div style={{ fontWeight: 800, color: diffColor, fontSize: 18 }}>{diferencia == null ? '?' : fmt(diferencia)}</div>
          <div style={{ color: diffColor, fontWeight: 700 }}>{diffLabel}</div>
        </div>

        <Field label="Retiro de recaudaci?n">
          <input type="number" min="0" step="0.01" className="input" value={retiroTouched ? retiro : (hasContado ? String(retiroSugerido) : '')} onChange={(e) => { setRetiroTouched(true); setRetiro(e.target.value) }} placeholder="0.00" disabled={!hasContado} />
        </Field>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: -6 }}>
          Fondo restante para el siguiente turno: <strong style={{ color: fondoRestante != null && fondoRestante >= 0 ? 'var(--text)' : '#B83232' }}>{fondoRestante == null ? '?' : fmt(fondoRestante)}</strong>
        </div>
        {retiroInvalido && <div style={{ fontSize: 12, color: '#B83232' }}>El retiro y el fondo restante deben ser v?lidos y sumar el efectivo contado.</div>}

        <ModalFooter
          onClose={onClose}
          onSave={() => m.mutate({ id: caja.id, payload: { montoReal: contado, retiroRecaudacion: round2(retiroValue), fondoRestante: round2(fondoRestante ?? 0) } })}
          loading={m.isPending}
          disabled={!canSave}
          label="Cerrar caja"
        />
      </div>
    </SimpleModal>
  )
}
