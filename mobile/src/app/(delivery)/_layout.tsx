import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { puedeRepartir, useAuth } from '@/features/auth';
import { colors } from '@/theme/colors';

/**
 * Pestañas del repartidor: Mis entregas (lo asignado o tomado, con sus recorridos) y Disponibles (los pedidos
 * enviados para entrega que puede tomar). El detalle de la entrega, el recorrido y la multientrega son rutas
 * del grupo que no aparecen en la barra y la ocultan mientras se usan.
 */
export default function DeliveryLayout() {
  const { usuario } = useAuth();
  // En la web, varios grupos comparten la ruta "/": no se monta la sección del repartidor
  // (ni se consulta su API) hasta confirmar que este usuario puede repartir.
  if (!puedeRepartir(usuario)) return null;

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.neonOrange,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.surfaceBorder },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Mis entregas',
          tabBarIcon: ({ color, size }) => <Ionicons name="bicycle-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="disponibles"
        options={{
          title: 'Disponibles',
          tabBarIcon: ({ color, size }) => <Ionicons name="list-outline" size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen name="entrega/[id]" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="multientrega" options={{ href: null, tabBarStyle: { display: 'none' } }} />
      <Tabs.Screen name="recorrido/[id]" options={{ href: null, tabBarStyle: { display: 'none' } }} />
    </Tabs>
  );
}
