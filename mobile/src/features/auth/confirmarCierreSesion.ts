import { mostrarDialogo } from '@/components/ui/dialogo';

/** Pregunta antes de cerrar la sesión; `alConfirmar` solo corre si el usuario acepta. */
export function confirmarCierreSesion(alConfirmar: () => void | Promise<void>): void {
  mostrarDialogo('Cerrar sesión', '¿Quieres cerrar tu sesión en este dispositivo?', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Cerrar sesión', style: 'destructive', onPress: () => void alConfirmar() },
  ], { icono: 'log-out-outline' });
}
