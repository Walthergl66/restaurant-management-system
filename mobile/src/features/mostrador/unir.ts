import type { PedidoMostrador, PedidoRetiroApi, PedidoSalonApi } from './types';

const soloLineas = (lineas: { nombreProducto: string; cantidad: number }[]) =>
  lineas.map(linea => ({ nombreProducto: linea.nombreProducto, cantidad: linea.cantidad }));

/** Pedido de salón listo; `numerosDeMesa` traduce el id de mesa a su número (si no está, no se inventa). */
export function desdeSalon(pedido: PedidoSalonApi, numerosDeMesa: Map<number, number>): PedidoMostrador {
  return {
    codigo: pedido.codigo,
    origen: 'SALON',
    mesaNumero: pedido.mesaId != null ? numerosDeMesa.get(pedido.mesaId) : undefined,
    creadoAt: pedido.createdAt,
    lineas: soloLineas(pedido.lineas),
  };
}

/** Pedido de la app para retirar, listo en el mostrador. */
export function desdeRetiro(pedido: PedidoRetiroApi): PedidoMostrador {
  return {
    codigo: pedido.codigo,
    origen: 'RETIRO',
    clienteNombre: pedido.clienteNombre,
    pagado: pedido.pagado === true,
    lineas: soloLineas(pedido.lineas),
  };
}

/** Domicilio de la app: listo para enviar a entrega (`LISTO`) o ya enviado y a la espera del repartidor (`ENVIADO`). */
export function desdeDomicilio(pedido: PedidoRetiroApi): PedidoMostrador {
  return {
    codigo: pedido.codigo,
    origen: 'DOMICILIO',
    clienteNombre: pedido.clienteNombre,
    enviado: pedido.estado === 'ENVIADO',
    lineas: soloLineas(pedido.lineas),
  };
}

/**
 * Une las listas: primero los de salón, del más antiguo al más reciente, después los de retiro y por último
 * los domicilios (los listos para enviar antes que los ya enviados), cada uno en el orden en que los entrega el
 * backend (más antiguos primero). No modifica las listas recibidas.
 */
export function unirListos(
  salon: PedidoMostrador[],
  retiro: PedidoMostrador[],
  domicilio: PedidoMostrador[] = [],
): PedidoMostrador[] {
  const hora = (pedido: PedidoMostrador) => (pedido.creadoAt ? Date.parse(pedido.creadoAt) : Number.MAX_SAFE_INTEGER);
  const salonPorAntiguedad = [...salon].sort((a, b) => hora(a) - hora(b));
  const porEnviar = domicilio.filter(pedido => !pedido.enviado);
  const enviados = domicilio.filter(pedido => pedido.enviado);
  return [...salonPorAntiguedad, ...retiro, ...porEnviar, ...enviados];
}

/** Texto de origen para la tarjeta: "Mesa 5", "Salón", "Retiro · nombre" o "Domicilio · nombre (enviado)". */
export function etiquetaEntrega(pedido: PedidoMostrador): string {
  if (pedido.origen === 'SALON') {
    return pedido.mesaNumero != null ? `Mesa ${pedido.mesaNumero}` : 'Salón';
  }
  if (pedido.origen === 'DOMICILIO') {
    const base = pedido.clienteNombre ? `Domicilio · ${pedido.clienteNombre}` : 'Domicilio';
    return pedido.enviado ? `${base} (enviado)` : base;
  }
  return pedido.clienteNombre ? `Retiro · ${pedido.clienteNombre}` : 'Retiro';
}
