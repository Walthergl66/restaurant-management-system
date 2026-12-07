import { Bike, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import type { ComandaResponse } from '@/features/comandas/types'

export type TipoPedidoCocina = 'SALON' | 'DOMICILIO' | 'RETIRO' | 'OTRO'

export function tipoPedidoCocina(comanda: ComandaResponse): TipoPedidoCocina {
  if (comanda.canal === 'APP') {
    if (comanda.entrega === 'DOMICILIO') return 'DOMICILIO'
    return 'RETIRO'
  }
  if (comanda.mesaNumero != null || comanda.canal === 'SALON') return 'SALON'
  return 'OTRO'
}

export const TIPO_PEDIDO_META = {
  SALON: { label: 'Servir en salón', short: 'Salón', color: '#8a5300', bg: 'rgba(245,166,35,.14)', Icon: UtensilsCrossed },
  DOMICILIO: { label: 'Domicilio', short: 'Domicilio', color: '#1d5fae', bg: 'rgba(77,163,255,.14)', Icon: Bike },
  RETIRO: { label: 'Retiro en local', short: 'Retiro', color: '#6b3fc9', bg: 'rgba(179,136,255,.14)', Icon: ShoppingBag },
  OTRO: { label: 'Pedido', short: 'Pedido', color: '#6f6257', bg: 'rgba(212,199,176,.14)', Icon: UtensilsCrossed },
} as const

export function metaTipoPedido(comanda: ComandaResponse) {
  return TIPO_PEDIDO_META[tipoPedidoCocina(comanda)]
}

export function detalleOrigen(comanda: ComandaResponse) {
  const tipo = tipoPedidoCocina(comanda)
  if (tipo === 'SALON') return comanda.mesaNumero != null ? `Mesa ${comanda.mesaNumero}` : 'Mesa no asignada'
  return `Pedido ${comanda.pedidoCodigo}`
}
