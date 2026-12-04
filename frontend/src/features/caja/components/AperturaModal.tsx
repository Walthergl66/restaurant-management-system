'use client'
import { useState } from 'react'
import { useAbrirCaja } from '../hooks'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

export default function AperturaModal({ onClose }: { onClose: () => void }) {
  const [monto, setMonto] = useState('')
  const m = useAbrirCaja({ onAbierto: onClose })
  const value = parseFloat(monto)
  const valid = monto.trim() !== '' && Number.isFinite(value) && value >= 0

  return (
    <SimpleModal title="Abrir caja" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.45 }}>
          El fondo inicial es el dinero en efectivo disponible en la caja antes de comenzar el turno. No constituye una venta.
        </p>
        <Field label="Fondo inicial en efectivo">
          <input type="number" min="0" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} className="input" placeholder="0.00" />
        </Field>
        <ModalFooter onClose={onClose} onSave={() => m.mutate(value)} loading={m.isPending} disabled={!valid} label="Abrir caja" />
      </div>
    </SimpleModal>
  )
}
