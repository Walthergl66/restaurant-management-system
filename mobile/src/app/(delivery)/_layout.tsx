import { Stack } from 'expo-router';

/** Las pestañas principales y las pantallas de operación comparten historial. */
export default function DeliveryLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#202022' } }}>
      <Stack.Screen name="(panel)" />
      <Stack.Screen name="entrega/[id]" />
      <Stack.Screen name="multientrega" />
      <Stack.Screen name="recorrido/[id]" />
    </Stack>
  );
}
