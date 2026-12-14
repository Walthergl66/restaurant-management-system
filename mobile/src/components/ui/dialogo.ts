import { Alert, Platform } from 'react-native';
import type { AlertButton } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import type { VarianteAlerta } from './Alerta';

export interface OpcionesDialogo {
  /** Color e icono de la ventana. Por defecto: `error` si hay una acción destructiva, si no `aviso`. */
  variante?: VarianteAlerta;
  icono?: keyof typeof Ionicons.glyphMap;
}

type Presentador = (titulo: string, mensaje: string | undefined, botones: AlertButton[] | undefined, opciones: OpcionesDialogo | undefined) => void;

let presentador: Presentador | null = null;

/** Lo llama `DialogoProvider` al montarse; devuelve la función que lo desregistra. */
export function registrarDialogo(fn: Presentador): () => void {
  presentador = fn;
  return () => {
    if (presentador === fn) presentador = null;
  };
}

/**
 * Diálogo de aviso o confirmación con el estilo de las alertas de la app (ver `DialogoConfirmacion.tsx`).
 * Misma firma que `Alert.alert`: el botón con estilo `cancel` es la salida negativa y el último
 * botón sin ese estilo es la acción afirmativa. Si el proveedor no está montado se usa el
 * diálogo nativo (o el del navegador en la versión web, donde `Alert.alert` no hace nada).
 */
export function mostrarDialogo(titulo: string, mensaje?: string, botones?: AlertButton[], opciones?: OpcionesDialogo): void {
  if (presentador) {
    presentador(titulo, mensaje, botones, opciones);
    return;
  }
  if (Platform.OS !== 'web') {
    Alert.alert(titulo, mensaje, botones);
    return;
  }

  const texto = mensaje ? `${titulo}\n\n${mensaje}` : titulo;
  const afirmativo = [...(botones ?? [])].reverse().find(b => b.style !== 'cancel');
  const cancelar = botones?.find(b => b.style === 'cancel');

  if (!botones || botones.length < 2) {
    window.alert(texto);
    (botones?.[0] ?? afirmativo)?.onPress?.();
    return;
  }
  if (window.confirm(texto)) afirmativo?.onPress?.();
  else cancelar?.onPress?.();
}
