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

export async function obtenerReporteSemana(): Promise<ReporteVentas> {
  const hasta = new Date()
  const desde = new Date()
  desde.setDate(desde.getDate() - 6)
  return reporteEnRango(fechaLocal(desde), fechaLocal(hasta))
}

export async function listarPedidosRecientes(): Promise<PedidoMonitor[]> {
  return (await listarPedidosMonitor()).slice(0, 8)
}
