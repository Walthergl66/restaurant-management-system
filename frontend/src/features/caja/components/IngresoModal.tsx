'use client'
import { useState } from 'react'
import { useIngresoManual } from '../hooks'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

export default function IngresoModal({ cajaId, onClose }: { cajaId: number; onClose: () => void }) {
  const [concepto, setConcepto] = useState('')
  const [monto, setMonto] = useState('')
  const m = useIngresoManual({ onRegistrado: onClose })
  const value = parseFloat(monto)
  const valid = !!concepto.trim() && Number.isFinite(value) && value > 0

  return (
    <SimpleModal title="Registrar ingreso" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
          Registra un ingreso extraordinario de efectivo f?sico. No lo uses para volver a cobrar una venta ya registrada.
        </p>
        <Field label="CONCEPTO">
          <input value={concepto} onChange={e => setConcepto(e.target.value)} className="input" placeholder="Ej: Reposici?n de cambio" />
        </Field>
        <Field label="MONTO">
          <input type="number" min="0.01" step="0.01" value={monto} onChange={e => setMonto(e.target.value)} className="input" placeholder="0.00" />
        </Field>
        <Field label="M?TODO">
          <div className="input" style={{ display: 'flex', alignItems: 'center', color: 'var(--text)', background: 'var(--panel-2, #f5f0e8)' }}>Efectivo</div>
        </Field>
      </div>
      <ModalFooter
        onClose={onClose}
        onSave={() => m.mutate({ cajaId, payload: { concepto: concepto.trim(), monto: value, metodo: 'EFECTIVO' } })}
        loading={m.isPending}
        disabled={!valid}
        label="Registrar ingreso"
      />
    </SimpleModal>
  )
}
