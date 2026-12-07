'use client'

import { useMemo, useState } from 'react'
import { Printer, RefreshCw, Search, ChefHat } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { useComandas, useReimprimir } from '@/features/comandas/hooks'
import { etiquetaOrigen } from '@/features/comandas/origen'
import { avisoImpresion } from '@/features/comandas/impresion'
import type { ComandaEstado, ComandaResponse } from '@/features/comandas/types'
import { hasPermiso, useAuthStore } from '@/features/auth'
import { isNetworkError } from '@/shared/lib/utils'

const ESTADOS: (ComandaEstado | 'TODOS')[] = ['TODOS', 'PENDIENTE', 'EN_PREPARACION', 'LISTO']
const ESTADO_META: Record<string, { label: string; bg: string; color: string }> = {
  PENDIENTE: { label: 'Pendiente', bg: 'rgba(245,167,25,.16)', color: '#92400E' },
  EN_PREPARACION: { label: 'En preparación', bg: 'rgba(214,8,101,.12)', color: '#B0125A' },
  LISTO: { label: 'Listo', bg: 'rgba(40,115,75,.14)', color: '#1F7A4D' },
}

export default function CajeroComandasScreen() {
  const { user } = useAuthStore()
  const puedeReimprimir = hasPermiso(user, 'comandas:reenviar')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<ComandaEstado | 'TODOS'>('TODOS')
  const comandasQuery = useComandas()
  const reimprimir = useReimprimir()
  const filtered = useMemo(() => {
    const comandas = comandasQuery.data ?? []
    const query = q.trim().toLowerCase()
    return comandas.filter((c) => {
      const okEstado = estado === 'TODOS' || c.estado === estado
      const okQ = !query
        || String(c.numeroComanda).includes(query)
        || c.pedidoCodigo.toLowerCase().includes(query)
        || String(c.mesaNumero ?? '').includes(query)
      return okEstado && okQ
    })
  }, [comandasQuery.data, estado, q])

  return (
    <CashierShell isFetching={comandasQuery.isFetching} isError={comandasQuery.isError} isOffline={isNetworkError(comandasQuery.error)} lastUpdatedAt={comandasQuery.dataUpdatedAt || undefined}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader
          title="Comandas"
          subtitle="Consulta el estado de las comandas y reimprime cuando sea necesario"
          action={<button className="c-action-secondary" onClick={() => comandasQuery.refetch()}><RefreshCw size={16} /> Actualizar</button>}
        />

        <CashierCard style={{ padding: 16 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A7B6E' }} />
              <input className="c-input" style={{ paddingLeft: 36 }} placeholder="Buscar por comanda, pedido o mesa" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {ESTADOS.map((e) => (
                <button key={e} onClick={() => setEstado(e)} style={{ padding: '8px 12px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: estado === e ? '1px solid #E09A10' : '1px solid #DDCDB9', background: estado === e ? '#F5A719' : '#FFF9F0', color: estado === e ? '#191715' : '#66584B' }}>
                  {e === 'TODOS' ? 'Todos' : ESTADO_META[e]?.label ?? e}
                </button>
              ))}
            </div>
          </div>
        </CashierCard>

        <CashierCard style={{ padding: 18 }}>
          {comandasQuery.isLoading ? (
            <CashierLoadingState label="Cargando comandas..." />
          ) : comandasQuery.isError ? (
            <CashierErrorState title="No pudimos cargar las comandas" message="Intenta actualizar nuevamente." onRetry={() => comandasQuery.refetch()} retryLabel="Volver a intentar" />
          ) : filtered.length === 0 ? (
            <CashierEmptyState icon={<ChefHat size={24} />} title="No hay comandas para mostrar" description="Ajusta los filtros o espera nuevas comandas." />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
              {filtered.map((c) => <ComandaCard key={c.id} c={c} puedeReimprimir={puedeReimprimir} reimprimiendo={reimprimir.isPending && reimprimir.variables === c.id} onReimprimir={() => reimprimir.mutate(c.id)} />)}
            </div>
          )}
        </CashierCard>
      </div>
    </CashierShell>
  )
}

function ComandaCard({ c, puedeReimprimir, reimprimiendo, onReimprimir }: { c: ComandaResponse; puedeReimprimir: boolean; reimprimiendo: boolean; onReimprimir: () => void }) {
  const meta = ESTADO_META[c.estado] ?? { label: c.estado, bg: '#F3E9DB', color: '#66584B' }
  const aviso = avisoImpresion(c)
  return (
    <div style={{ background: '#F3E9DB', border: '1px solid #DDCDB9', borderRadius: 16, padding: 16, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'start' }}>
        <div>
          <div style={{ fontWeight: 900, fontSize: 18, color: '#191715' }}>Comanda #{c.numeroComanda}</div>
          <div style={{ fontSize: 12, color: '#66584B' }}>Pedido {c.pedidoCodigo} · {etiquetaOrigen(c)}</div>
        </div>
        <span className="c-badge" style={{ background: meta.bg, color: meta.color }}>{meta.label}</span>
      </div>
      {aviso && <div style={{ fontSize: 12, fontWeight: 700, color: aviso.critico ? '#B83232' : '#66584B' }}>{aviso.texto}</div>}
      <div style={{ fontSize: 12, color: '#66584B' }}>{c.areaNombre} · {c.createdAt ? format(new Date(c.createdAt), 'dd/MM HH:mm', { locale: es }) : '—'}</div>
      <div style={{ display: 'grid', gap: 6 }}>
        {c.lineas.map((l, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, color: '#211A14' }}>
            <span><strong style={{ color: '#92400E' }}>{l.cantidad}×</strong> {l.nombreProducto}</span>
          </div>
        ))}
      </div>
      {c.lineas.some((l) => l.observaciones) && (
        <div style={{ fontSize: 12, color: '#66584B', background: '#FFF9F0', border: '1px dashed #DDCDB9', borderRadius: 10, padding: '8px 10px' }}>
          {c.lineas.filter((l) => l.observaciones).map((l, i) => <div key={i}><strong>{l.nombreProducto}:</strong> {l.observaciones}</div>)}
        </div>
      )}
      {puedeReimprimir && (
        <button className="c-action-secondary" disabled={reimprimiendo} onClick={onReimprimir} style={{ justifyContent: 'center' }}>
          <Printer size={15} /> {reimprimiendo ? 'Enviando...' : 'Reimprimir comanda'}
        </button>
      )}
    </div>
  )
}
