'use client'
import api from '@/shared/api/client'
import type { CobroPayload, CuentaResponse } from './types'

export async function listarCuentas(): Promise<CuentaResponse[]> {
  const { data } = await api.get('/cuentas')
  return Array.isArray(data) ? data : (data.content ?? [])
}

export async function cerrarCuenta(id: number): Promise<void> {
  await api.patch(`/cuentas/${id}/cerrar`)
}

/** Métodos de pago habilitados hoy (efectivo y transferencia; la tarjeta espera a la pasarela). */
export async function listarMetodosPago(): Promise<string[]> {
  const { data } = await api.get('/pagos/metodos')
  return data.habilitados ?? []
}

export async function cobrarCuenta(id: number, payload: CobroPayload): Promise<void> {
  await api.post(`/cuentas/${id}/cobros`, payload)
}
