import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { puedeRepartir, useAuth } from '@/features/auth';

/**
 * Pestañas del repartidor: Mis entregas (lo asignado o tomado, con sus recorridos) y Disponibles (los pedidos
 * enviados para entrega que puede tomar). El detalle de la entrega, el recorrido y la multientrega son rutas
 * del grupo que no aparecen en la barra y la ocultan mientras se usan.
 */
export default function DeliveryLayout() {
  const { usuario } = useAuth();
  // El rol DELIVERY entra a su interfaz incluso si aún no está habilitado; el
  // backend sigue validando permisos y el estado operativo en cada operación.
  // Otros usuarios solo llegan aquí si cuentan con el permiso de reparto.
  if (usuario?.rol !== 'DELIVERY' && !puedeRepartir(usuario)) return null;

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: '#202022' },
        tabBarActiveTintColor: '#FFA000',
        tabBarInactiveTintColor: '#F8EEE2',
        tabBarStyle: { backgroundColor: '#202022', borderTopColor: '#4A4847', height: 76, paddingTop: 8, paddingBottom: 12 },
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
