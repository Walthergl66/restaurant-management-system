'use client'
import { useAuthStore, hasPermiso } from '@/features/auth'
import PageHeader from '@/shared/ui/PageHeader'
import RepartidoresPanel from './RepartidoresPanel'
import { SinPermiso } from './EntregasScreen'

/** Entregas → Repartidores: alta, habilitación y suspensión. */
export default function RepartidoresScreen() {
  const user = useAuthStore(s => s.user)
  if (!hasPermiso(user, 'delivery:asignaciones-gestionar')) return <SinPermiso titulo="Repartidores" />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader title="Repartidores" />
      <RepartidoresPanel />
    </div>
  )
}
