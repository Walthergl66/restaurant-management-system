'use client'
import api from '@/shared/api/client'
import { listarVentasDias, type ReporteVentas, type VentaDia } from '@/features/reportes'
import { listarPedidosMonitor, type PedidoMonitor } from '@/features/pedidos'
import { obtenerCajaAbierta } from '@/features/caja'

export { obtenerCajaAbierta }

function fechaLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function reporteEnRango(desde: string, hasta: string): Promise<ReporteVentas> {
  const { data } = await api.get('/reportes/ventas', {
    params: {
      desde: new Date(`${desde}T00:00:00`).toISOString(),
      hasta: new Date(`${hasta}T23:59:59`).toISOString(),
    },
  })
  return data
}

export async function obtenerReporteHoy(): Promise<ReporteVentas> {
  const hoy = fechaLocal(new Date())
  return reporteEnRango(hoy, hoy)
}

export async function obtenerReporteAyer(): Promise<ReporteVentas> {
  const ayer = new Date()
  ayer.setDate(ayer.getDate() - 1)
  const dia = fechaLocal(ayer)
  return reporteEnRango(dia, dia)
}

async function ventaDelDia(dia: string): Promise<VentaDia> {
  const filas = await listarVentasDias(dia, dia)
  return filas.find(f => f.fecha === dia)
    ?? { fecha: dia, total: 0, totalMesa: 0, totalApp: 0, numeroPedidos: 0 }
}

export async function obtenerVentasHoy(): Promise<VentaDia> {
  return ventaDelDia(fechaLocal(new Date()))
}

export async function obtenerVentasAyer(): Promise<VentaDia> {
  const ayer = new Date()
  ayer.setDate(ayer.getDate() - 1)
  return ventaDelDia(fechaLocal(ayer))
}

/** Ventas completadas de los últimos 7 días (hoy incluido); un día sin ventas vale 0. */
export async function obtenerVentasSemana(): Promise<VentaDia[]> {
  const dias: string[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    dias.push(fechaLocal(d))
  }
  const filas = await listarVentasDias(dias[0], dias[dias.length - 1])
  return dias.map(dia => filas.find(f => f.fecha === dia)
    ?? { fecha: dia, total: 0, totalMesa: 0, totalApp: 0, numeroPedidos: 0 })
}

export async function listarPedidosRecientes(): Promise<PedidoMonitor[]> {
  return (await listarPedidosMonitor()).slice(0, 8)
}
