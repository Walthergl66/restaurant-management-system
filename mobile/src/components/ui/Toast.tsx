/**
 * Estación Burger — Ventanas emergentes de aviso
 *
 * `ToastProvider` se monta una vez en el layout raíz; cualquier pantalla usa `useToast()` para
 * mostrar una ventana emergente centrada que se cierra sola a los 3 segundos (o al tocarla).
 * Un aviso nuevo reemplaza al anterior.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { VarianteAlerta } from './Alerta';

export interface OpcionesToast {
  mensaje: string;
  variante?: VarianteAlerta;
  titulo?: string;
}

interface ToastActivo extends OpcionesToast {
  id: number;
}

interface ToastContextType {
  mostrar: (opciones: OpcionesToast) => void;
  ocultar: () => void;
}

export const DURACION_TOAST_MS = 3000;

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastActivo | null>(null);
  const contador = useRef(0);

  const mostrar = useCallback((opciones: OpcionesToast) => {
    contador.current += 1;
    setToast({ ...opciones, id: contador.current });
  }, []);
  const ocultar = useCallback(() => setToast(null), []);

  const valor = useMemo(() => ({ mostrar, ocultar }), [mostrar, ocultar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      {toast && <Emergente key={toast.id} {...toast} onTerminar={ocultar} />}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

/** Colores por tipo: tarjeta crema de la marca con un acento que cambia el icono y la barra de tiempo. */
const PALETA: Record<VarianteAlerta, { icono: keyof typeof Ionicons.glyphMap; acento: string; titulo: string }> = {
  error: { icono: 'close', acento: '#E5484D', titulo: 'Algo salió mal' },
  aviso: { icono: 'information', acento: '#F5A623', titulo: 'Ten en cuenta' },
  exito: { icono: 'checkmark', acento: '#22A06B', titulo: '¡Listo!' },
};

function Emergente({ mensaje, variante = 'error', titulo, onTerminar }: OpcionesToast & { onTerminar: () => void }) {
  const paleta = PALETA[variante];
  const progreso = useRef(new Animated.Value(0)).current;
  const barra = useRef(new Animated.Value(1)).current;
  const cerrando = useRef(false);

  const cerrar = useCallback(() => {
    if (cerrando.current) return;
    cerrando.current = true;
    Animated.timing(progreso, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(onTerminar);
  }, [progreso, onTerminar]);

  useEffect(() => {
    Animated.spring(progreso, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }).start();
    // La barra se vacía en el mismo tiempo que tarda en cerrarse la ventana.
    Animated.timing(barra, { toValue: 0, duration: DURACION_TOAST_MS, easing: Easing.linear, useNativeDriver: false }).start();
    const temporizador = setTimeout(cerrar, DURACION_TOAST_MS);
    return () => clearTimeout(temporizador);
  }, [progreso, barra, cerrar]);

  return (
    <Animated.View style={[styles.capa, { opacity: progreso }]} accessibilityViewIsModal>
      {/* Tocar fuera o sobre la ventana la cierra. */}
      <Pressable accessibilityLabel="Cerrar mensaje" accessibilityRole="button" onPress={cerrar} style={StyleSheet.absoluteFill} />
      <Animated.View
        pointerEvents="none"
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[styles.tarjeta, { transform: [{ scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }]}
      >
        <View style={[styles.icono, { backgroundColor: paleta.acento }]}>
          <Ionicons name={paleta.icono} size={38} color="#FFFFFF" />
        </View>
        <View style={styles.cuerpo}>
          <Text style={styles.titulo}>{titulo ?? paleta.titulo}</Text>
          <Text style={styles.mensaje}>{mensaje}</Text>
        </View>
        <View style={styles.pista}>
          <Animated.View
            style={[styles.relleno, { backgroundColor: paleta.acento, width: barra.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const TAMANO_ICONO = 72;

const styles = StyleSheet.create({
  capa: {
    ...(StyleSheet.absoluteFill as object),
    zIndex: 1000,
    elevation: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: 'rgba(10, 10, 10, 0.62)',
  },
  tarjeta: {
    width: '100%',
    maxWidth: 340,
    marginTop: TAMANO_ICONO / 2,
    backgroundColor: '#F8EEE2',
    borderRadius: 26,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 14,
  },
  // El icono sobresale por el borde superior; el aro del color de la tarjeta lo recorta visualmente.
  icono: {
    position: 'absolute',
    top: -TAMANO_ICONO / 2,
    alignSelf: 'center',
    width: TAMANO_ICONO,
    height: TAMANO_ICONO,
    borderRadius: TAMANO_ICONO / 2,
    borderWidth: 6,
    borderColor: '#F8EEE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cuerpo: { alignItems: 'center', paddingHorizontal: 24, paddingTop: TAMANO_ICONO / 2 + 14, paddingBottom: 24 },
  titulo: { color: '#211D1B', fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 6 },
  mensaje: { color: '#5C5048', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  pista: { height: 5, backgroundColor: 'rgba(33, 29, 27, 0.08)', borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: 'hidden' },
  relleno: { height: '100%', alignSelf: 'flex-start' },
});
