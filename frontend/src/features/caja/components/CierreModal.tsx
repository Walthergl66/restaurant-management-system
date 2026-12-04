'use client'
import { useMemo, useState } from 'react'
import { fmt } from '@/shared/lib/utils'
import { useCerrarCaja } from '../hooks'
import type { CajaResponse } from '../types'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

export default function CierreModal({ caja, onClose }: { caja: CajaResponse; onClose: () => void }) {
  const [montoReal, setMontoReal] = useState('')
  const m = useCerrarCaja({ onCerrado: onClose })
  const esperado = Number(caja.cierreEsperado ?? 0)
  const contado = parseFloat(montoReal)
  const hasContado = montoReal.trim() !== '' && Number.isFinite(contado) && contado >= 0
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
        <Field label="Efectivo contado físicamente">
          <input type="number" min="0" step="0.01" value={montoReal} onChange={(e) => setMontoReal(e.target.value)} className="input" placeholder="0.00" />
        </Field>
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
