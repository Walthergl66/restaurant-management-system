/**
 * Estación Burger — Pedidos disponibles para tomar (repartidor)
 *
 * Carga `GET /delivery/pedidos-disponibles` (domicilios enviados para entrega y sin repartidor) al enfocar la
 * pantalla y cada 15 s. Tomar crea la asignación a nombre del repartidor; si otro se adelantó (409) se
 * avisa y se refresca. Soltar libera un pedido propio que aún no salió a ruta.
 */

import { useCallback, useState } from 'react';
import { ApiError } from '@/shared/api/apiError';
import { useSondeo } from '@/shared/hooks/useSondeo';
import { deliveryService } from './api';
import { avisoAccesoRepartidor, esRepartidorNoHabilitado, esRepartidorSuspendido } from './acceso';
import type { PedidoDisponible } from './types';

const INTERVALO_SONDEO_MS = 15_000;

export interface EstadoDisponibles {
  pedidos: PedidoDisponible[];
  loading: boolean;
  error: string | null;
  noHabilitado: boolean;
  suspendido: boolean;
  avisoAcceso: { titulo: string; texto: string; puedeReintentar: boolean } | null;
  /** Id del pedido que se está tomando (para deshabilitar su botón). */
  tomando: number | null;
  mensaje: string | null;
  refrescar: () => Promise<void>;
  tomar: (pedidoClienteId: number) => Promise<boolean>;
}

export function useDisponibles(): EstadoDisponibles {
  const [pedidos, setPedidos] = useState<PedidoDisponible[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noHabilitado, setNoHabilitado] = useState(false);
  const [suspendido, setSuspendido] = useState(false);
  const [avisoAcceso, setAvisoAcceso] = useState<{ titulo: string; texto: string; puedeReintentar: boolean } | null>(null);
  const [tomando, setTomando] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setPedidos(await deliveryService.listarDisponibles());
      setError(null);
      setNoHabilitado(false);
      setSuspendido(false);
    } catch (e) {
      if (e instanceof ApiError && esRepartidorNoHabilitado(e.status, e.message)) {
        setNoHabilitado(true);
        setSuspendido(esRepartidorSuspendido(e.message));
      } else if (e instanceof ApiError && e.status === 0) {
        setError('Sin conexión. Reintenta cuando tengas señal.');
      } else {
        setError(e instanceof Error ? e.message : 'No se pudieron cargar los pedidos');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Carga al enfocar la pestaña y cada 15 s mientras siga enfocada.
  useSondeo(cargar, INTERVALO_SONDEO_MS);

  const tomar = useCallback(
    async (pedidoClienteId: number): Promise<boolean> => {
      if (tomando != null) return false;
      setTomando(pedidoClienteId);
      setMensaje(null);
      try {
        await deliveryService.tomar(pedidoClienteId);
        await cargar();
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          setMensaje('Otro repartidor ya tomó este pedido.');
        } else {
          setMensaje(e instanceof Error ? e.message : 'No se pudo tomar el pedido');
        }
        await cargar();
        return false;
      } finally {
        setTomando(null);
      }
    },
    [tomando, cargar]
  );

  return { pedidos, loading, error, noHabilitado, suspendido, avisoAcceso, tomando, mensaje, refrescar: cargar, tomar };
}
