'use client'
import { useAuthStore, hasPermiso } from '@/features/auth'
import PageHeader from '@/shared/ui/PageHeader'
import PendientesPanel from './PendientesPanel'
import EstadosRepartoPanel from './EstadosRepartoPanel'
import ConfirmacionesPendientesPanel from './ConfirmacionesPendientesPanel'

/** Entregas → Asignaciones: pedidos por asignar, seguimiento del reparto y confirmaciones pendientes. */
export default function EntregasScreen() {
  const user = useAuthStore(s => s.user)
  if (!hasPermiso(user, 'delivery:asignaciones-gestionar')) return <SinPermiso titulo="Asignaciones" />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <PageHeader title="Asignaciones" />
      <PendientesPanel />
      <EstadosRepartoPanel />
      <ConfirmacionesPendientesPanel />
    </div>
  )
}

export function SinPermiso({ titulo }: { titulo: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <PageHeader title={titulo} />
      <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--muted)' }}>No tienes permiso para ver esta sección.</div>
    </div>
  )
}
