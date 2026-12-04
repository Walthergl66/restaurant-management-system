'use client'
import api from '@/shared/api/client'
import type { PedidoResponse } from './types'

export async function listarPedidos(): Promise<PedidoResponse[]> {
  const { data } = await api.get('/pedidos')
  return Array.isArray(data) ? data : data.content ?? []
}

export async function obtenerPedido(codigo: string): Promise<PedidoResponse> {
  const { data } = await api.get(`/pedidos/${codigo}`)
  return data
}

export async function crearPedido(payload: { codigo: string; mesaId: number; notas?: string }): Promise<PedidoResponse> {
  const { data } = await api.post('/pedidos', payload)
  return data
}

export async function agregarLineaPedido(codigo: string, linea: { productoId: number; cantidad: number; extraIds?: number[]; ingredientesRemovidos?: string[]; observaciones?: string }): Promise<void> {
  await api.post(`/pedidos/${codigo}/items`, linea)
}

export async function confirmarPedido(codigo: string): Promise<PedidoResponse> {
  const { data } = await api.post(`/pedidos/${codigo}/confirmar`, undefined, { headers: { 'Idempotency-Key': codigo } })
  return data
}

export async function cancelarBorrador(codigo: string): Promise<void> {
  await api.delete(`/pedidos/${codigo}`)
}
