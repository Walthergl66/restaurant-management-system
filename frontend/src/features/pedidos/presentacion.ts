import { etiquetaMesa } from '@/shared/lib/mesaCode'
import type { PedidoMonitor } from './types'

export function origenPedido(pedido: PedidoMonitor, mesas: Parameters<typeof etiquetaMesa>[1]): string {
  if (pedido.entrega === 'RETIRAR') return 'Retiro'
  if (pedido.entrega === 'DOMICILIO') return 'Domicilio'
  return pedido.mesaId != null ? etiquetaMesa(pedido.mesaId, mesas) : 'Salón'
}

export function rutaPedido(pedido: PedidoMonitor): string {
  const codigo = encodeURIComponent(pedido.codigo)
  return pedido.entrega ? `/pedidos/app/${codigo}` : `/pedidos/${codigo}`
}
