'use client'
import { useState } from 'react'
import { fmt } from '@/shared/lib/utils'
import { useAbrirCaja, useFondoSugerido } from '../hooks'
import { SimpleModal, Field, ModalFooter } from './ModalBase'

function origenLabel(origen: string | undefined) {
  if (origen === 'TURNO_ANTERIOR') return 'Fondo restante del turno anterior'
  if (origen === 'PREDETERMINADO') return 'Fondo predeterminado configurado'
  return 'Ingreso manual'
}

export default function AperturaModal({ onClose }: { onClose: () => void }) {
  const { data: sugerido, isLoading, isError } = useFondoSugerido(true)
  const [ajustar, setAjustar] = useState(false)
  const [userMonto, setUserMonto] = useState<string | null>(null)
  const [ajusteMotivo, setAjusteMotivo] = useState('')
  const m = useAbrirCaja({ onAbierto: onClose })

  const sugeridoMonto = sugerido?.montoSugerido ?? null
  const monto = userMonto ?? (sugeridoMonto != null ? String(sugeridoMonto) : '')
  const value = parseFloat(monto)
  const validMonto = monto.trim() !== '' && Number.isFinite(value) && value >= 0
  const hayAjuste = sugeridoMonto != null && validMonto && Math.abs(value - sugeridoMonto) > 0.0001
  const requiereMotivo = !!hayAjuste && !!sugerido?.permiteAjuste
  const ajusteInvalido = hayAjuste && (!sugerido?.permiteAjuste || ajusteMotivo.trim().length === 0)
  const canSave = validMonto && !ajusteInvalido && !m.isPending

  const submit = () => {
    if (!canSave) return
    m.mutate({
      montoInicial: value,
      ajusteMotivo: requiereMotivo ? ajusteMotivo.trim() : undefined,
    })
  }

  return (
    <SimpleModal title="Abrir caja" onClose={onClose}>
      <div style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)', lineHeight: 1.45 }}>
          El fondo inicial es el dinero en efectivo disponible en la caja antes de comenzar el turno. No constituye una venta.
        </p>

        {isLoading && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Consultando fondo sugerido...</div>}
        {isError && <div style={{ fontSize: 13, color: '#92400E' }}>No se pudo obtener el fondo sugerido. Puedes ingresar el monto manualmente.</div>}

        {sugerido && !ajustar && (
          <div style={{ background: 'rgba(245,167,25,.08)', border: '1px solid rgba(245,167,25,.22)', borderRadius: 12, padding: '12px 14px', display: 'grid', gap: 4 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 700 }}>FONDO INICIAL SUGERIDO</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--yellow)' }}>{sugeridoMonto != null ? fmt(sugeridoMonto) : '?'}</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{origenLabel(sugerido.origen)}</div>
            {sugerido.turnoAnteriorId != null && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Turno anterior #{sugerido.turnoAnteriorId}</div>}
          </div>
        )}

        {(ajustar || !sugerido || sugeridoMonto == null) && (
          <Field label="Fondo inicial en efectivo">
            <input type="number" min="0" step="0.01" value={monto} onChange={(e) => setUserMonto(e.target.value)} className="input" placeholder="0.00" />
          </Field>
        )}

        {sugerido && !ajustar && sugerido.permiteAjuste && (
          <button type="button" className="c-action-secondary" onClick={() => setAjustar(true)} style={{ justifySelf: 'start' }}>
            Ajustar fondo inicial
          </button>
        )}

        {ajustar && sugeridoMonto != null && (
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Sugerido: <strong style={{ color: 'var(--text)' }}>{fmt(sugeridoMonto)}</strong>
            {validMonto && <span> ? Diferencia: <strong style={{ color: hayAjuste ? '#92400E' : '#1F7A4D' }}>{fmt(value - sugeridoMonto)}</strong></span>}
          </div>
        )}

        {ajustar && hayAjuste && sugerido?.permiteAjuste && (
          <Field label="Motivo del ajuste">
            <input value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)} className="input" placeholder="Ej: Faltaba cambio en caja" maxLength={200} />
          </Field>
        )}

        {ajustar && hayAjuste && !sugerido?.permiteAjuste && (
          <div style={{ fontSize: 12, color: '#B83232' }}>La configuraci?n actual no permite ajustar el fondo sugerido.</div>
        )}

        {ajustar && (
          <button type="button" className="c-action-secondary" onClick={() => { setAjustar(false); setAjusteMotivo(''); setUserMonto(null) }} style={{ justifySelf: 'start' }}>
            Usar fondo sugerido
          </button>
        )}

        <ModalFooter onClose={onClose} onSave={submit} loading={m.isPending} disabled={!canSave} label="Confirmar y abrir caja" />
      </div>
    </SimpleModal>
  )
}
