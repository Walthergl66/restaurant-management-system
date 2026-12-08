/** Espejo de `PorCobrarResponse` (`GET /cobros/pedidos-app/por-cobrar`). */
export interface PedidoPorCobrar {
  pedidoClienteId: number
  codigo: string
  estado: string
  metodoEntrega: 'RETIRAR' | 'DOMICILIO'
  /** Cómo eligió pagar el cliente al pedir. */
  metodoPago: 'EFECTIVO' | 'TRANSFERENCIA'
  total: number
  clienteNombre?: string | null
  creadoAt?: string | null
  noCobradoAt?: string | null
}

/** Efectivo cobrado contra entrega y aún sin rendir al cajero. */
export interface CobroPorRendir {
  cobroId: number
  pedidoClienteId: number
  codigo?: string | null
  monto: number
  cobradoAt: string
}

/** Lo que un repartidor debe al cajero (`GET /cobros/rendiciones/pendientes`). */
export interface EfectivoPorRendir {
  cobradoPor: string
  total: number
  cobros: CobroPorRendir[]
}

/** Resultado de cobrar o de recibir. */
export interface CobroRegistrado {
  cobroId: number
  codigo: string
  metodo: string
  monto: number
  estado: 'POR_RENDIR' | 'PAGADO'
  referencia?: string | null
}

export interface CobrarPayload {
  metodo: string
  referencia?: string
}

export interface RecibirPayload {
  montoRecibido?: number
  motivo?: string
}
