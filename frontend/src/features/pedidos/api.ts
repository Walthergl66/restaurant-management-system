'use client'
import api from '@/shared/api/client'
import type { EstadoPedidoMonitor, ExtraLinea, PedidoMonitor, PedidoResponse } from './types'

const MONITOR_APP = '/clientes/operacion/monitor-pedidos'

interface PedidoAppResponse {
  codigo: string
  estado: EstadoPedidoMonitor
  metodoEntrega: NonNullable<PedidoMonitor['entrega']>
  total: number
  creadoAt: string
  actualizadoAt: string
  completadoAt?: string | null
  noCobradoAt?: string | null
  lineas: {
    productoId: number
    nombre: string
    precio: number
    cantidad: number
    subtotal: number
    extras: ExtraLinea[]
  }[]
}

function comoPedidoMonitor(pedido: PedidoAppResponse): PedidoMonitor {
  return {
    codigo: pedido.codigo,
    estado: pedido.estado,
    entrega: pedido.metodoEntrega,
    total: pedido.total,
    createdAt: pedido.creadoAt,
    updatedAt: pedido.actualizadoAt,
    completadoAt: pedido.completadoAt ?? null,
    noCobradoAt: pedido.noCobradoAt ?? null,
    lineas: pedido.lineas.map((linea, id) => ({
      id,
      productoId: linea.productoId,
      nombreProducto: linea.nombre,
      precioUnitario: linea.precio,
      cantidad: linea.cantidad,
      subtotal: linea.subtotal,
      extras: linea.extras,
      ingredientesRemovidos: [],
    })),
  }
}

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

export async function listarPedidosMonitor(): Promise<PedidoMonitor[]> {
  const [salon, { data: pedidosApp }] = await Promise.all([
    listarPedidos(),
    api.get<PedidoAppResponse[]>(MONITOR_APP),
  ])
  return [...salon, ...pedidosApp.map(comoPedidoMonitor)]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export async function obtenerPedidoApp(codigo: string): Promise<PedidoMonitor> {
  const { data } = await api.get<PedidoAppResponse>(`${MONITOR_APP}/${encodeURIComponent(codigo)}`)
  return comoPedidoMonitor(data)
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
