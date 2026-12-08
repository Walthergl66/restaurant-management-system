'use client'
import type { ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'

/** Encabezado común de las pantallas: título y acciones a la derecha. */
export default function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-header" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <div>
        <h1>{title}</h1>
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

/** Tarjeta de resumen con el estilo de ticket del Resumen: fondo blanco, borde fino y cifra destacada. */
export function TarjetaDato({ label, value, color }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="borde-ticket" style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: '12px 14px 20px', background: '#fff', color: '#242022', border: '1px solid #d9c9b9', borderRadius: 8 }}>
      <p style={{ fontSize: 13, fontWeight: 700, color: '#655b52', margin: 0 }}>{label}</p>
      <div style={{ borderTop: '1px dashed #d9c9b9' }} />
      <p style={{ fontSize: 24, fontWeight: 800, color: color ?? '#1f1710', margin: 0, lineHeight: 1.1, overflowWrap: 'anywhere' }}>{value}</p>
    </div>
  )
}
