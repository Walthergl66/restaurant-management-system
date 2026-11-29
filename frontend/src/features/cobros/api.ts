'use client'
import api from '@/shared/api/client'
import type { CobrarPayload, CobroRegistrado, EfectivoPorRendir, PedidoPorCobrar, RecibirPayload } from './types'

/** Pedidos de la app que se pagan en caja: retiros y domicilios con transferencia sin verificar. */
export async function listarPorCobrar(): Promise<PedidoPorCobrar[]> {
  const { data } = await api.get('/cobros/pedidos-app/por-cobrar')
  return data
}

/** Cobra el pedido en caja; el importe lo calcula el backend a partir del pedido. */
export async function cobrarPedido(codigo: string, payload: CobrarPayload): Promise<CobroRegistrado> {
  const { data } = await api.post(`/cobros/pedidos-app/${encodeURIComponent(codigo)}/cobrar`, payload)
  return data
}

/** Efectivo que cada repartidor cobró contra entrega y aún no entregó. */
export async function listarRendiciones(): Promise<EfectivoPorRendir[]> {
  const { data } = await api.get('/cobros/rendiciones/pendientes')
  return data
}

/** El cajero recibe el efectivo de un cobro; si el monto difiere hay que enviar el motivo. */
export async function recibirRendicion(cobroId: number, payload: RecibirPayload): Promise<CobroRegistrado> {
  const { data } = await api.post(`/cobros/rendiciones/${cobroId}/recibir`, payload)
  return data
}
