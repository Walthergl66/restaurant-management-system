/**
 * Estación Burger — Hook de ubicación puntual del cliente (checkout A1)
 *
 * A diferencia del hook del repartidor (que mantiene un watch continuo), aquí
 * el cliente solo quiere FIJAR una vez su posición para colocar el marcador en
 * el mapa del checkout. Expone una función `solicitar()` que pide el permiso de
 * primer plano y hace UNA lectura puntual.
 *
 * Si el usuario DENIEGA el permiso: estado claro 'denegado', NO se inventa
 * ubicación; el checkout permite seguir ajustando el marcador manualmente.
 *
 * expo-location se importa AQUÍ; este hook solo se monta dentro del selector de
 * ubicación del checkout DOMICILIO (no en pantallas que no usan mapa), para no
 * cargar el nativo de más.
 */

import { useCallback, useRef, useState } from 'react';
import * as Location from 'expo-location';

export interface Coordenada {
  latitude: number;
  longitude: number;
}

export type EstadoPermiso = 'inicial' | 'cargando' | 'concedido' | 'denegado';

export interface UbicacionActual {
  estado: EstadoPermiso;
  error: string | null;
  /** Pide permiso + una lectura puntual; devuelve la coordenada o null. */
  solicitar: () => Promise<Coordenada | null>;
}

const EDAD_UBICACION_RECIENTE_MS = 60_000;
const EDAD_UBICACION_RESPALDO_MS = 5 * 60_000;
const ESPERA_MAXIMA_GPS_MS = 15_000;

function convertirCoordenada(ubicacion: Location.LocationObject): Coordenada {
  return {
    latitude: ubicacion.coords.latitude,
    longitude: ubicacion.coords.longitude,
  };
}

export function useUbicacionActual(): UbicacionActual {
  const [estado, setEstado] = useState<EstadoPermiso>('inicial');
  const [error, setError] = useState<string | null>(null);
  const enCurso = useRef(false);

  const solicitar = useCallback(async (): Promise<Coordenada | null> => {
    if (enCurso.current) return null;
    enCurso.current = true;
    setError(null);
    setEstado('cargando');
    let permisoConcedido = false;
    try {
      const permisoActual = await Location.getForegroundPermissionsAsync();
      const permiso = permisoActual.granted
        ? permisoActual
        : await Location.requestForegroundPermissionsAsync();
      if (!permiso.granted) {
        setEstado('denegado');
        setError(
          permiso.canAskAgain
            ? 'Permite el acceso a la ubicación para encontrar tu dirección.'
            : 'El permiso está bloqueado. Activa la ubicación para Estación Burger en los ajustes del teléfono.'
        );
        return null;
      }
      permisoConcedido = true;
      setEstado('concedido');
      const serviciosActivos = await Location.hasServicesEnabledAsync();
      if (!serviciosActivos) {
        const ultima = await Location.getLastKnownPositionAsync({
          maxAge: EDAD_UBICACION_RESPALDO_MS,
        });
        if (ultima) {
          setError('La ubicación del teléfono está apagada. Usamos el último punto disponible; revisa el marcador.');
          return convertirCoordenada(ultima);
        }
        throw new Error('Activa la ubicación o el GPS del teléfono e inténtalo de nuevo.');
      }

      const reciente = await Location.getLastKnownPositionAsync({
        maxAge: EDAD_UBICACION_RECIENTE_MS,
        requiredAccuracy: 1500,
      });
      if (reciente) {
        setError('Usamos una ubicación reciente del teléfono. Puedes ajustar el marcador en el mapa.');
        return convertirCoordenada(reciente);
      }

      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const actual = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
            mayShowUserSettingsDialog: true,
          }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('La ubicación tardó demasiado en responder.')),
              ESPERA_MAXIMA_GPS_MS
            );
          }),
        ]);
        return convertirCoordenada(actual);
      } catch (errorLectura) {
        const ultima = await Location.getLastKnownPositionAsync({
          maxAge: EDAD_UBICACION_RESPALDO_MS,
        });
        if (ultima) {
          setError('No se obtuvo una ubicación nueva. Usamos la última disponible; revisa el marcador.');
          return convertirCoordenada(ultima);
        }
        throw errorLectura;
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo obtener la ubicación. Revisa el GPS del teléfono.');
      setEstado(permisoConcedido ? 'concedido' : 'denegado');
      return null;
    } finally {
      enCurso.current = false;
    }
  }, []);

  return { estado, error, solicitar };
}
