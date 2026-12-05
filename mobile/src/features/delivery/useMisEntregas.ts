/**
 * Estación Burger — Hook de "Mis entregas" (repartidor)
 *
 * Carga GET /delivery/mis-entregas con loading/error/refresh. Expone un flag
 * `noHabilitado` cuando el backend responde 403 (el repartidor aún no está
 * habilitado para repartir) para mostrar un mensaje claro sin romper la UI.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/shared/api/apiError';
import { deliveryService } from './api';
import { avisoAccesoRepartidor, esRepartidorNoHabilitado, esRepartidorSuspendido } from './acceso';
import type { MisEntregas } from './types';

export interface EstadoMisEntregas {
  datos: MisEntregas | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  noHabilitado: boolean;
  /** La cuenta está suspendida (no solo pendiente de habilitar). */
  suspendido: boolean;
  avisoAcceso: { titulo: string; texto: string; puedeReintentar: boolean } | null;
  refrescar: () => Promise<void>;
}

export function useMisEntregas(): EstadoMisEntregas {
  const [datos, setDatos] = useState<MisEntregas | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noHabilitado, setNoHabilitado] = useState(false);
  const [suspendido, setSuspendido] = useState(false);
  const [avisoAcceso, setAvisoAcceso] = useState<{ titulo: string; texto: string; puedeReintentar: boolean } | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const cargar = useCallback(async (esRefresh: boolean) => {
    if (esRefresh) setRefreshing(true);
    setError(null);
    setNoHabilitado(false);
    setSuspendido(false);
    try {
      const respuesta = await deliveryService.misEntregas();
      if (!mountedRef.current) return;
      setDatos(respuesta);
    } catch (e) {
      if (!mountedRef.current) return;
      if (e instanceof ApiError) {
        if (e.status === 401) {
          setError('Tu sesión ha expirado. Inicia sesión nuevamente.');
        } else if (esRepartidorNoHabilitado(e.status, e.message)) {
          setNoHabilitado(true);
          setSuspendido(esRepartidorSuspendido(e.message));
        } else if (e.status === 0) {
          setError('Sin conexión. Verifica que el backend esté activo y la URL sea correcta.');
        } else {
          setError(e.message || 'Error inesperado del servidor.');
        }
      } else {
        setError('Error inesperado del servidor.');
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  const refrescar = useCallback(() => cargar(true), [cargar]);

  return { datos, loading, refreshing, error, noHabilitado, suspendido, avisoAcceso, refrescar };
}
