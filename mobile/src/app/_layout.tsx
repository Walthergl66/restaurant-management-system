/**
 * Estación Burger — Layout raíz
 *
 * Envuelve la app en los proveedores (auth + carrito) y aplica el
 * gate de sesión: sin usuario autenticado se redirige a /login, y con
 * sesión iniciada las pantallas de auth se redirigen a las pestañas.
 */

import { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from '@/features/auth';
import { grupoInicio } from '@/features/auth';
import type { GrupoInicio } from '@/features/auth';
import { CartProvider } from '@/features/carrito';
import { ToastProvider } from '@/components/ui/Toast';
import { DialogoProvider } from '@/components/ui/DialogoConfirmacion';
import { colors } from '@/theme/colors';

/** Grupos de rutas por tipo de usuario. */
const GRUPOS: GrupoInicio[] = ['/(delivery)', '/(kitchen)', '/(waiter)', '/(tabs)'];

/** Rutas públicas de autenticación (no requieren sesión). */
const RUTAS_AUTH = ['login', 'registro', 'recuperar', 'verificar'];

function RootNavigator() {
  const { loading, isAuthenticated, usuario } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  // Destino de la sesión anterior: si cambia (el administrador cambió el rol o los permisos),
  // se lleva al usuario a su nueva pantalla aunque esté fuera de los grupos (perfil, checkout…).
  const destinoAnterior = useRef<GrupoInicio | null>(null);

  useEffect(() => {
    if (loading) return;

    const enAuth = RUTAS_AUTH.includes(segments[0] as string);

    // Grupo de inicio que corresponde al usuario: DELIVERY entra por rol para
    // ver su estado; los demás grupos se resuelven por permiso. El backend valida
    // cada operación igualmente. Ver features/auth/rutaInicial.ts.
    const destino = grupoInicio(usuario);
    const grupoActual = GRUPOS.find(grupo => grupo === `/${segments[0]}`);

    const anterior = destinoAnterior.current;
    destinoAnterior.current = isAuthenticated ? destino : null;

    if (!isAuthenticated && !enAuth) {
      router.replace('/login');
    } else if (isAuthenticated && anterior && anterior !== destino) {
      router.replace(destino);
    } else if (isAuthenticated && enAuth) {
      router.replace(destino);
    } else if (isAuthenticated && grupoActual && grupoActual !== destino) {
      // Nadie permanece en el grupo de otro tipo de usuario.
      router.replace(destino);
    }
  }, [loading, isAuthenticated, usuario, segments, router]);

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.neonOrange} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="(waiter)" options={{ headerShown: false }} />
      <Stack.Screen name="(kitchen)" options={{ headerShown: false }} />
      <Stack.Screen name="(delivery)" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ headerShown: false }} />
      {/* Las pantallas de auth NO van como presentation:'modal': en Android el
          contenedor modal nativo se reanima al abrir/cambiar el teclado y eso
          le roba el foco al TextInput, haciendo rebotar el foco entre campos.
          Como pantallas normales del Stack el teclado se comporta de forma
          estable. El diseño (página completa) no cambia. */}
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="registro" options={{ headerShown: false }} />
      <Stack.Screen name="verificar" options={{ headerShown: false }} />
      <Stack.Screen name="recuperar" options={{ headerShown: false }} />
      <Stack.Screen name="producto/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="pedido/[codigo]" options={{ headerShown: false }} />
      <Stack.Screen name="direcciones" options={{ headerShown: false }} />
      <Stack.Screen name="metodos-pago" options={{ headerShown: false }} />
      <Stack.Screen name="ayuda" options={{ headerShown: false }} />
      <Stack.Screen name="terminos" options={{ headerShown: false }} />
      <Stack.Screen name="privacidad" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SessionContent />
    </AuthProvider>
  );
}

/** El carrito pertenece a una cuenta: se reinicia al salir o cambiar de usuario. */
function SessionContent() {
  const { usuario } = useAuth();
  return <CartProvider key={usuario?.id ?? 'sin-sesion'}>
    <StatusBar style="light" />
    <ToastProvider>
      <DialogoProvider>
        <RootNavigator />
      </DialogoProvider>
    </ToastProvider>
  </CartProvider>;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
