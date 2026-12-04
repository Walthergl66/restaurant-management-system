'use client'
import dynamic from 'next/dynamic'

const CajeroHistorialScreen = dynamic(() => import('@/features/cajero/components/CajeroHistorialScreen'), { ssr: false })

export default function CajeroHistorialPage() {
  return <CajeroHistorialScreen />
}
