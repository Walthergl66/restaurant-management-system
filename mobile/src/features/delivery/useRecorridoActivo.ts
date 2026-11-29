/**
 * Estación Burger — Flujo de un recorrido EN CURSO (delivery, FASE 9)
 *
 * Encapsula la operación parada-por-parada de un recorrido ya iniciado:
 *   - Carga del RecorridoResumen (desde GET /mis-entregas, filtrado por id).
 *   - Marcar una parada ENTREGADA con el PIN del cliente e Idempotency-Key POR PARADA
 *     (una vez por parada y reutilizado en reintentos del mismo intento). IDEMPOTENTE.
 *   - Registrar incidencia (parada FALLIDA) con motivo.
 *   - Recalcular la ruta de las paradas PENDIENTES desde la ubicación actual
 *     (manual, no automático). Excluye entregadas/fallidas (lo hace el backend).
 *   - Finalizar el recorrido (solo cuando TODAS las paradas están resueltas).
 *
 * CONEXIÓN: si una llamada falla con ApiError status 0 (sin conexión) se marca
 * `sinConexion` y NO se borran los datos de ruta ya cargados. La entrega NO se
 * encola: el backend verifica el PIN y sin conexión no se puede, así que se avisa y
 * el repartidor reintenta con señal. Si la petición llegó pero se perdió la respuesta,
 * el backend ya responde éxito al reintentar (la parada está ENTREGADA) sin pedir el PIN.
 *
 * No marca entregas automáticamente por proximidad GPS: la confirmación es
 * siempre manual (el repartidor pulsa el botón).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/shared/api/apiError';
import { deliveryService } from './api';
import type { RecorridoResumen } from './types';
import { nuevoUuid } from './uuid';

export type AccionRecorrido = null | 'recalcular' | 'finalizar';

/** Estado por parada mientras se opera (para deshabilitar y mostrar progreso). */
export type EstadoParadaUi =
  | 'idle'
  | 'enviando'
  | 'incidencia';

export interface EstadoRecorridoActivo {
  recorrido: RecorridoResumen | null;
  cargando: boolean;
  error: string | null;
  sinConexion: boolean;
  /** paradaId -> estado de UI de su acción en curso. */
  estadoPorParada: Record<number, EstadoParadaUi>;
  accion: AccionRecorrido;
  accionError: string | null;
  /** Geometría recalculada desde la ubicación actual (sobrescribe el dibujo). */
  geometriaRecalculada: string | null;
  /** true cuando todas las paradas están resueltas (ENTREGADA/FALLIDA). */
  todasResueltas: boolean;
  /** asignacionId -> efectivo que debe cobrar al entregar (solo domicilios en efectivo sin cobrar). */
  montoPorAsignacion: Record<number, number | null>;
  refrescar: () => Promise<void>;
  /** Entrega la parada con el PIN del cliente. Devuelve true si el backend lo aceptó. */
  marcarEntregada: (paradaId: number, pin: string) => Promise<boolean>;
  limpiarError: () => void;
  registrarIncidencia: (paradaId: number, motivo: string) => Promise<void>;
  recalcular: (lat: number, lng: number) => Promise<void>;
  finalizar: () => Promise<boolean>;
}

function esSinConexion(e: unknown): boolean {
  return e instanceof ApiError && e.status === 0;
}

function mensajeError(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

export function useRecorridoActivo(recorridoId: number): EstadoRecorridoActivo {
  const [recorrido, setRecorrido] = useState<RecorridoResumen | null>(null);
  const [montoPorAsignacion, setMontoPorAsignacion] = useState<Record<number, number | null>>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sinConexion, setSinConexion] = useState(false);
  const [estadoPorParada, setEstadoPorParada] = useState<Record<number, EstadoParadaUi>>({});
  const [accion, setAccion] = useState<AccionRecorrido>(null);
  const [accionError, setAccionError] = useState<string | null>(null);
  const [geometriaRecalculada, setGeometriaRecalculada] = useState<string | null>(null);

  // Idempotency-Key POR PARADA: generado UNA vez y reutilizado en reintentos.
  const keysPorParada = useRef<Map<number, string>>(new Map());

  const ponerEstadoParada = useCallback((paradaId: number, estado: EstadoParadaUi) => {
    setEstadoPorParada((prev) => ({ ...prev, [paradaId]: estado }));
  }, []);

  const keyDeParada = useCallback((paradaId: number): string => {
    const enMemoria = keysPorParada.current.get(paradaId);
    if (enMemoria) return enMemoria;
    const key = nuevoUuid();
    keysPorParada.current.set(paradaId, key);
    return key;
  }, []);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const datos = await deliveryService.misEntregas();
      const actual = datos.recorridos.find((r) => r.recorridoId === recorridoId) ?? null;
      setRecorrido(actual);
      setMontoPorAsignacion(Object.fromEntries(datos.asignaciones.map((a) => [a.asignacionId, a.montoACobrar ?? null])));
      setSinConexion(false);
      if (!actual) {
        setError('El recorrido ya no está activo.');
      }
    } catch (e) {
      if (esSinConexion(e)) {
        // Conserva los datos ya cargados; solo marca sin conexión.
        setSinConexion(true);
      } else if (e instanceof ApiError && e.status === 403) {
        setError('No tienes acceso a este recorrido.');
      } else {
        setError(mensajeError(e, 'No se pudo cargar el recorrido'));
      }
    } finally {
      setCargando(false);
    }
  }, [recorridoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const marcarEntregada = useCallback(
    async (paradaId: number, pin: string): Promise<boolean> => {
      if (estadoPorParada[paradaId] === 'enviando') return false;
      // Evita re-confirmar una parada ya ENTREGADA.
      const yaEntregada = recorrido?.paradas.find((p) => p.paradaId === paradaId)?.estado === 'ENTREGADA';
      if (yaEntregada) return true;

      ponerEstadoParada(paradaId, 'enviando');
      setAccionError(null);
      const key = keyDeParada(paradaId);
      try {
        await deliveryService.marcarEntregada(paradaId, pin, key);
        // Confirmada por el servidor: limpia la key y refresca el estado.
        keysPorParada.current.delete(paradaId);
        ponerEstadoParada(paradaId, 'idle');
        setSinConexion(false);
        await cargar();
        return true;
      } catch (e) {
        ponerEstadoParada(paradaId, 'idle');
        if (esSinConexion(e)) {
          setSinConexion(true);
          setAccionError('Sin conexión: no se puede verificar el PIN. Reintenta cuando tengas señal.');
        } else {
          setAccionError(mensajeError(e, 'No se pudo marcar como entregado'));
        }
        return false;
      }
    },
    [estadoPorParada, recorrido, ponerEstadoParada, keyDeParada, cargar]
  );

  const limpiarError = useCallback(() => setAccionError(null), []);

  const registrarIncidencia = useCallback(
    async (paradaId: number, motivo: string) => {
      if (estadoPorParada[paradaId] === 'enviando') return;
      ponerEstadoParada(paradaId, 'enviando');
      setAccionError(null);
      try {
        await deliveryService.registrarIncidencia(paradaId, motivo);
        ponerEstadoParada(paradaId, 'idle');
        setSinConexion(false);
        await cargar();
      } catch (e) {
        ponerEstadoParada(paradaId, 'idle');
        if (esSinConexion(e)) {
          setSinConexion(true);
          setAccionError('Sin conexión: no se pudo registrar la incidencia. Reintenta cuando vuelva la red.');
        } else {
          setAccionError(mensajeError(e, 'No se pudo registrar la incidencia'));
        }
      }
    },
    [estadoPorParada, ponerEstadoParada, cargar]
  );

  const recalcular = useCallback(
    async (lat: number, lng: number) => {
      if (accion) return;
      setAccion('recalcular');
      setAccionError(null);
      try {
        const ruta = await deliveryService.recalcular(recorridoId, lat, lng);
        setGeometriaRecalculada(ruta.geometria);
        setSinConexion(false);
      } catch (e) {
        if (esSinConexion(e)) {
          setSinConexion(true);
          setAccionError('Sin conexión: no se pudo recalcular la ruta.');
        } else {
          setAccionError(mensajeError(e, 'No se pudo recalcular la ruta'));
        }
      } finally {
        setAccion(null);
      }
    },
    [accion, recorridoId]
  );

  const finalizar = useCallback(async (): Promise<boolean> => {
    if (accion) return false;
    setAccion('finalizar');
    setAccionError(null);
    try {
      await deliveryService.finalizarRecorrido(recorridoId);
      setSinConexion(false);
      return true;
    } catch (e) {
      if (esSinConexion(e)) {
        setSinConexion(true);
        setAccionError('Sin conexión: no se pudo finalizar el recorrido.');
      } else {
        setAccionError(mensajeError(e, 'No se pudo finalizar el recorrido'));
      }
      return false;
    } finally {
      setAccion(null);
    }
  }, [accion, recorridoId]);

  const paradas = recorrido?.paradas ?? [];
  const todasResueltas =
    paradas.length > 0 && paradas.every((p) => p.estado === 'ENTREGADA' || p.estado === 'FALLIDA');

  return {
    recorrido,
    cargando,
    error,
    sinConexion,
    estadoPorParada,
    accion,
    accionError,
    geometriaRecalculada,
    todasResueltas,
    montoPorAsignacion,
    refrescar: cargar,
    marcarEntregada,
    registrarIncidencia,
    recalcular,
    limpiarError,
    finalizar,
  };
}
