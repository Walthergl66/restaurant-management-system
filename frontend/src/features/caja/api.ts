'use client'
import api from '@/shared/api/client'
import axios from 'axios'
import type { CajaResponse, FondoSugeridoResponse, MovimientoResponse } from './types'

export async function obtenerCajaAbierta(): Promise<CajaResponse | null> {
  try {
    const { data } = await api.get('/cajas/abierta')
    return data
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null
    throw error
  }
}

export async function obtenerFondoSugerido(): Promise<FondoSugeridoResponse> {
  const { data } = await api.get('/cajas/fondo-sugerido')
  return data
}

export async function listarCajas(): Promise<CajaResponse[]> {
  const { data } = await api.get('/cajas')
  return Array.isArray(data) ? data.slice(0, 15) : []
}

export async function listarMovimientos(cajaId: number): Promise<MovimientoResponse[]> {
  const { data } = await api.get(`/cajas/${cajaId}/movimientos`)
  return data
}

export async function abrirCaja(payload: { montoInicial: number; ajusteMotivo?: string }): Promise<void> {
  await api.post('/cajas/apertura', payload)
}

export async function cerrarCaja(
  id: number,
  payload: { montoReal: number; retiroRecaudacion: number; fondoRestante: number },
): Promise<void> {
  await api.post(`/cajas/${id}/cierre`, payload)
}

export async function registrarEgreso(
  cajaId: number,
  payload: { concepto: string; monto: number; metodo: string },
): Promise<void> {
  await api.post(`/cajas/${cajaId}/egresos`, payload)
}

export async function registrarIngresoManual(
  cajaId: number,
  payload: { concepto: string; monto: number; metodo: string },
): Promise<void> {
  await api.post(`/cajas/${cajaId}/ingresos`, payload)
}
