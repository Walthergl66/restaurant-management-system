'use client'
import type { ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'

/** Encabezado común de las pantallas: título, descripción corta y acciones a la derecha. */
export default function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="page-header" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>{children}</div>}
    </div>
  )
}

/** Botón «Actualizar» igual en todas las pantallas. */
export function BotonActualizar({ onClick, cargando }: { onClick: () => void; cargando?: boolean }) {
  return (
    <button type="button" className="btn-ghost" onClick={onClick} disabled={cargando}>
      <RefreshCw size={15} className={cargando ? 'spin' : undefined} aria-hidden="true" /> Actualizar
    </button>
  )
}

/** Tarjeta de resumen: etiqueta pequeña arriba y cifra destacada, como en el Resumen. */
export function TarjetaDato({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="card" style={{ minWidth: 0 }}>
      <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>{label}</p>
      <p style={{ fontSize: 18, fontWeight: 800, color, overflowWrap: 'anywhere' }}>{value}</p>
    </div>
  )
}
