'use client'
import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { fmt } from '@/shared/lib/utils'
import { useMetodosPago } from '@/features/cuentas'
import { useCobrarPedido } from '../hooks'
import { etiquetaEntrega, metodoInicial, metodosParaCobrar } from '../rendicion'
import type { PedidoPorCobrar } from '../types'
import { codigoCorto } from '@/shared/lib/codigoPedido'

const ETIQUETA_METODO: Record<string, string> = { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia' }

/**
 * Cobro de un pedido de la app en caja. El importe lo define el pedido (no se escribe); el cajero elige cómo pagó el
 * cliente y, si es transferencia, anota la referencia. Los métodos son los que el backend tiene habilitados.
 */
export default function CobrarPedidoModal({ pedido, onClose }: { pedido: PedidoPorCobrar; onClose: () => void }) {
  // Hasta que el backend informe los métodos habilitados no se propone ninguno (evita cobrar con uno equivocado).
  const { data: habilitados, isLoading } = useMetodosPago()
  const opciones = metodosParaCobrar(pedido.metodoEntrega, habilitados ?? [])
  const [elegido, setElegido] = useState<string | null>(null)
  const metodo = elegido && opciones.includes(elegido) ? elegido : metodoInicial(pedido.metodoPago, opciones)
  const [referencia, setReferencia] = useState('')
  const cobrar = useCobrarPedido({ onCobrado: onClose })

  const necesitaReferencia = metodo === 'TRANSFERENCIA'
  const puedeConfirmar = !cobrar.isPending && metodo !== '' && (!necesitaReferencia || referencia.trim() !== '')

  return (
    <div className="overlay">
      <div style={{ width: '100%', maxWidth: 380, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 20, padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ fontWeight: 700, fontSize: 16 }}>Cobrar pedido #{codigoCorto(pedido.codigo)}</h2>
          <button onClick={onClose} aria-label="Cerrar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}><X size={18} /></button>
        </div>
        <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>
          {etiquetaEntrega(pedido.metodoEntrega)}{pedido.clienteNombre ? ` · ${pedido.clienteNombre}` : ''}
        </p>
        <p style={{ fontSize: 32, fontWeight: 900, color: 'var(--yellow)', marginBottom: 16 }}>{fmt(pedido.total)}</p>

        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Método de pago</label>
        <select value={metodo} onChange={e => setElegido(e.target.value)} className="input" style={{ marginBottom: 12 }} disabled={isLoading || opciones.length === 0}>
          {isLoading && <option value="">Cargando métodos…</option>}
          {!isLoading && opciones.length === 0 && <option value="">Sin métodos disponibles</option>}
          {opciones.map(m => <option key={m} value={m}>{ETIQUETA_METODO[m]}</option>)}
        </select>

        {necesitaReferencia && (
          <>
            <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', letterSpacing: 1, textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Referencia de la transferencia</label>
            <input className="input" value={referencia} maxLength={80} onChange={e => setReferencia(e.target.value)} placeholder="Número o código de la transferencia" />
          </>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
          <button className="btn-yellow" style={{ flex: 1, justifyContent: 'center' }} disabled={!puedeConfirmar}
            onClick={() => cobrar.mutate({ codigo: pedido.codigo, payload: { metodo, referencia: necesitaReferencia ? referencia.trim() : undefined } })}>
            <Check size={14} /> {cobrar.isPending ? 'Cobrando…' : 'Confirmar cobro'}
          </button>
          <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}
