/**
 * Estación Burger — PIN de entrega del cliente
 *
 * Consulta `GET /clientes/pedidos/{codigo}/pin-entrega` solo para un domicilio en curso. El PIN no viaja en el
 * resumen del pedido ni por el canal en vivo: se pide aparte y se vuelve a pedir cuando cambia el estado del
 * pedido (p. ej. si el restaurante lo restablece). Nunca se guarda ni se escribe en registros.
 */

import { useEffect, useState } from 'react';
import { pedidosService } from './api';
import { debeMostrarPin, pinParaMostrar } from './estados';

export interface EstadoPinEntrega {
  pin: string | null;
  /** Se agotaron los intentos del repartidor: el restaurante debe restablecerlo. */
  bloqueado: boolean;
  cargando: boolean;
}

export function usePinEntrega(
  codigo: string | undefined,
  estado: string | undefined,
  metodoEntrega: string | undefined
): EstadoPinEntrega {
  const [pin, setPin] = useState<string | null>(null);
  const [bloqueado, setBloqueado] = useState(false);
  const [cargando, setCargando] = useState(false);

  const aplica = !!codigo && !!estado && debeMostrarPin(estado, metodoEntrega);

  useEffect(() => {
    if (!aplica || !codigo) {
      setPin(null);
      setBloqueado(false);
      return;
    }
    let cancelado = false;
    setCargando(true);
    pedidosService
      .getPinEntrega(codigo)
      .then(respuesta => {
        if (cancelado) return;
        setPin(pinParaMostrar(respuesta.pin));
        setBloqueado(respuesta.bloqueado === true);
      })
      .catch(() => {
        // Sin PIN vigente o sin red: la tarjeta simplemente no se muestra.
        if (!cancelado) setPin(null);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [aplica, codigo, estado]);

  return { pin, bloqueado, cargando };
}
