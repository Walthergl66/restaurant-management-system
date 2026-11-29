/**
 * Estación Burger — Efectivo por rendir de los repartidores
 *
 * Lee el efectivo cobrado contra entrega que aún no se rinde al cajero: el propio (repartidor) o el de todos
 * (mesero, solo lectura). Se actualiza al enfocar la pantalla y cada 20 s.
 */

import { useCallback, useState } from 'react';
import { useSondeo } from '@/shared/hooks/useSondeo';
import { deliveryService } from './api';
import type { EfectivoPorRendir } from './types';

const INTERVALO_SONDEO_MS = 20_000;

export interface EstadoEfectivo<T> {
  datos: T;
  cargando: boolean;
  error: string | null;
  refrescar: () => Promise<void>;
}

function usarEfectivo<T>(leer: () => Promise<T>, vacio: T): EstadoEfectivo<T> {
  const [datos, setDatos] = useState<T>(vacio);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // `leer` y `vacio` son constantes del módulo: la función no cambia entre renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cargar = useCallback(async () => {
    try {
      setDatos(await leer());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el efectivo');
    } finally {
      setCargando(false);
    }
  }, []);

  useSondeo(cargar, INTERVALO_SONDEO_MS);
  return { datos, cargando, error, refrescar: cargar };
}

const SIN_EFECTIVO: EfectivoPorRendir | null = null;
const SIN_REPARTIDORES: EfectivoPorRendir[] = [];

/** Lo que el repartidor autenticado debe al cajero (null mientras no se haya leído). */
export function useMiEfectivo(): EstadoEfectivo<EfectivoPorRendir | null> {
  return usarEfectivo(() => deliveryService.miEfectivo(), SIN_EFECTIVO);
}

/** Lo que debe cada repartidor (mesero y cajero; solo lectura). */
export function useEfectivoDeRepartidores(): EstadoEfectivo<EfectivoPorRendir[]> {
  return usarEfectivo(() => deliveryService.efectivoDeRepartidores(), SIN_REPARTIDORES);
}
