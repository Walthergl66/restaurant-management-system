import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

export function CashierLoadingState({ label = 'Cargando información...' }: { label?: string }) {
  return (
    <div style={{ padding: 28, textAlign: 'center', color: '#66584B', fontSize: 14 }}>
      {label}
    </div>
  )
}

export function CashierEmptyState({ title, description, icon }: { title: string; description?: string; icon?: ReactNode }) {
  return (
    <div style={{ padding: 28, textAlign: 'center', color: '#66584B' }}>
      <div style={{ width: 52, height: 52, borderRadius: 16, background: '#F3E9DB', display: 'inline-grid', placeItems: 'center', color: '#B45309', marginBottom: 10 }}>
        {icon ?? <Inbox size={24} />}
      </div>
      <div style={{ fontWeight: 800, color: '#211A14', fontSize: 15 }}>{title}</div>
      {description && <div style={{ marginTop: 4, fontSize: 13 }}>{description}</div>}
    </div>
  )
}

export function CashierErrorState({
  title = 'No pudimos completar la consulta',
  message,
  onRetry,
  retryLabel = 'Reintentar',
}: {
  title?: string
  message: string
  onRetry?: () => void
  retryLabel?: string
}) {
  return (
    <div style={{ padding: 24, textAlign: 'center', color: '#66584B' }}>
      <div style={{ display: 'inline-grid', placeItems: 'center', width: 52, height: 52, borderRadius: 16, background: '#FFF1F2', color: '#B83232', margin: '0 auto 10px' }}>
        <AlertCircle size={24} />
      </div>
      <div style={{ fontWeight: 800, color: '#211A14', fontSize: 15 }}>{title}</div>
      <div style={{ marginTop: 6, fontSize: 13, color: '#66584B', maxWidth: 520, marginLeft: 'auto', marginRight: 'auto' }}>{message}</div>
      {onRetry && (
        <div style={{ marginTop: 12 }}>
          <button className="c-action-secondary" onClick={onRetry} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={15} /> {retryLabel}
          </button>
        </div>
      )}
    </div>
  )
}
