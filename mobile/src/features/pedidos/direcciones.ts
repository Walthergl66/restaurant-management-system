/**
 * Direcciones guardadas del cliente en el checkout. Lógica pura (sin React ni red) para probarla con `node --test`.
 * Permite elegir una dirección ya registrada en lugar de crear una nueva en cada pedido.
 */
import type { DireccionCliente } from './types';

export interface FormularioDireccion {
  etiqueta: string;
  direccion: string;
  telefono: string;
  referencia: string;
}

export interface Punto {
  latitude: number;
  longitude: number;
}

/** Rellena el formulario del checkout con una dirección guardada. */
export function formDesdeDireccion(d: DireccionCliente): FormularioDireccion {
  return {
    etiqueta: d.etiqueta,
    direccion: d.direccion,
    telefono: d.telefono ?? '',
    referencia: d.referencia ?? '',
  };
}

/** Punto del mapa de una dirección guardada; las antiguas no lo tienen. */
export function coordDesdeDireccion(d: DireccionCliente): Punto | null {
  return d.lat != null && d.lng != null ? { latitude: d.lat, longitude: d.lng } : null;
}

const mismoTexto = (a: string, b: string) => a.trim() === b.trim();
const mismaCoordenada = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * ¿El formulario sigue igual que la dirección guardada que se eligió? Si es así se reutiliza su id; si se tocó
 * algo (texto o punto) hay que registrar una dirección nueva para no alterar la del historial.
 */
export function direccionSinCambios(d: DireccionCliente, form: FormularioDireccion, ubicacion: Punto | null): boolean {
  const guardado = formDesdeDireccion(d);
  const punto = coordDesdeDireccion(d);
  const mismoPunto =
    punto == null
      ? ubicacion == null
      : ubicacion != null && mismaCoordenada(punto.latitude, ubicacion.latitude) && mismaCoordenada(punto.longitude, ubicacion.longitude);
  return (
    mismoPunto &&
    mismoTexto(guardado.etiqueta, form.etiqueta) &&
    mismoTexto(guardado.direccion, form.direccion) &&
    mismoTexto(guardado.telefono, form.telefono) &&
    mismoTexto(guardado.referencia, form.referencia)
  );
}
