import { Stack } from 'expo-router';
import { colors } from '@/theme/colors';

/**
 * Grupo del mesero: un Stack que contiene las pestañas (`(panel)`: Mesas, Cocina, Listos, Efectivo) y, por
 * encima, el armado del pedido de una mesa (`mesa/[id]`) y la personalización de un producto (`product/[id]`).
 * Estas dos pantallas van en el Stack, no como pestañas ocultas: así la barra inferior no aparece al usarlas y
 * "volver" regresa a la pantalla anterior.
 */
export default function WaiterLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.waiterBackground } }}>
      <Stack.Screen name="(panel)" />
      <Stack.Screen name="mesa/[id]" />
      <Stack.Screen name="product/[id]" />
    </Stack>
  );
}
