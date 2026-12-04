'use client'
import api from '@/shared/api/client'
import type { ComandaEstado, ComandaResponse } from './types'

/** Comandas activas: pendientes, en preparación y las listas recientes. */
export async function listarComandas(): Promise<ComandaResponse[]> {
  const { data } = await api.get('/comandas', { params: { activas: true } })
  return data as ComandaResponse[]
}

export async function listarComandasPor(params: { areaId?: number; estado?: ComandaEstado; activas?: boolean }): Promise<ComandaResponse[]> {
  const { data } = await api.get('/comandas', { params })
  return data as ComandaResponse[]
}

export async function reimprimirComanda(id: number): Promise<void> {
  await api.post(`/comandas/${id}/reimprimir`)
}

export async function marcarComandaEnPreparacion(id: number): Promise<ComandaResponse> {
  const { data } = await api.post(`/comandas/${id}/en-preparacion`)
  return data as ComandaResponse
}

export async function marcarComandaLista(id: number): Promise<ComandaResponse> {
  const { data } = await api.post(`/comandas/${id}/listo`)
  return data as ComandaResponse
}
