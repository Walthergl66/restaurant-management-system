'use client'
import { useQuery } from '@tanstack/react-query'
import { listarVentasDias, obtenerReporteVentas, obtenerResumenFinanzas, obtenerVentaDia } from './api'
import type { ReporteVentas, ResumenFinanzas, RangoFechas, VentaDia, VentaDiaDetalle } from './types'

export function useReporteVentas(rango: RangoFechas) {
  return useQuery<ReporteVentas>({
    queryKey: ['reportes', 'ventas', rango.desde, rango.hasta],
    queryFn: () => obtenerReporteVentas(rango),
  })
}

export function useResumenFinanzas(rango: RangoFechas) {
  return useQuery<ResumenFinanzas>({
    queryKey: ['finanzas', rango.desde, rango.hasta],
    queryFn: () => obtenerResumenFinanzas(rango),
  })
}

export function useVentasDias(desde: string, hasta: string) {
  return useQuery<VentaDia[]>({
    queryKey: ['ventas', 'dias', desde, hasta],
    queryFn: () => listarVentasDias(desde, hasta),
  })
}

export function useVentaDia(fecha: string | null) {
  return useQuery<VentaDiaDetalle>({
    queryKey: ['ventas', 'dia', fecha],
    queryFn: () => obtenerVentaDia(fecha as string),
    enabled: fecha !== null,
  })
}
