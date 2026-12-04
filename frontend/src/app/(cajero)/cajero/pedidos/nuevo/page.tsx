'use client'
import dynamic from 'next/dynamic'

const CajeroNuevoPedidoScreen = dynamic(() => import('@/features/cajero/components/CajeroNuevoPedidoScreen'), { ssr: false })

export default function CajeroNuevoPedidoPage() {
  return <CajeroNuevoPedidoScreen />
}
