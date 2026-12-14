import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

type Tipo = 'verificacion' | 'recuperacion';
type Estado = { cantidad: number; ultimo: number; disponible: number };
const clave = (tipo: Tipo, usuario: string) => `@codigos:${tipo}:${usuario.trim().toLowerCase()}`;

/** Aviso local; el límite definitivo se aplica en el servidor para todas las sesiones. */
export async function registrarEnvioLocal(tipo: Tipo, usuario: string): Promise<Estado> {
  const key = clave(tipo, usuario);
  let previo: Estado | null = null;
  try { previo = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null'); } catch { /* almacenamiento opcional */ }
  const ahora = Date.now();
  const cantidad = previo && ahora - previo.ultimo < 15 * 60_000 && previo.cantidad < 3 ? previo.cantidad + 1 : 1;
  const estado = { cantidad, ultimo: ahora, disponible: ahora + (cantidad === 3 ? 15 * 60_000 : 60_000) };
  try { await AsyncStorage.setItem(key, JSON.stringify(estado)); } catch { /* el servidor sigue protegiendo el envío */ }
  return estado;
}

export function useLimiteEnvios(tipo: Tipo, usuario: string) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    let activo = true;
    setEstado(null);
    if (usuario.trim()) {
      AsyncStorage.getItem(clave(tipo, usuario)).then(valor => {
        if (activo && valor) { try { setEstado(JSON.parse(valor)); } catch { /* dato inválido */ } }
      }).catch(() => {});
    }
    return () => { activo = false; };
  }, [tipo, usuario]);
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const registrar = useCallback(async () => {
    const nuevo = await registrarEnvioLocal(tipo, usuario);
    setEstado(nuevo);
    setAhora(Date.now());
  }, [tipo, usuario]);
  const segundos = Math.max(0, Math.ceil(((estado?.disponible ?? 0) - ahora) / 1000));
  return { segundos, registrar };
}

export function textoEspera(segundos: number): string {
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}
