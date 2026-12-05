'use client'
import api from '@/shared/api/client'
import type { PedidoResponse } from './types'

export async function listarPedidos(): Promise<PedidoResponse[]> {
  const [regulares, anulados] = await Promise.all([
    api.get<PedidoResponse[] | { content?: PedidoResponse[] }>('/pedidos'),
    api.get<PedidoResponse[]>('/pedidos', { params: { estado: 'ANULADO' } }),
  ])
  const pedidosRegulares = Array.isArray(regulares.data) ? regulares.data : regulares.data.content ?? []
  const listaAnulados = Array.isArray(anulados.data) ? anulados.data : []

  return [...pedidosRegulares, ...listaAnulados]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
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
