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
import { ESTILO_ALERTA, type VarianteAlerta } from './Alerta';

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

function Emergente({ mensaje, variante = 'error', titulo, onTerminar }: OpcionesToast & { onTerminar: () => void }) {
  const estilo = ESTILO_ALERTA[variante];
  const progreso = useRef(new Animated.Value(0)).current;
  const cerrando = useRef(false);

  const cerrar = useCallback(() => {
    if (cerrando.current) return;
    cerrando.current = true;
    Animated.timing(progreso, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(onTerminar);
  }, [progreso, onTerminar]);

  useEffect(() => {
    Animated.spring(progreso, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }).start();
    const temporizador = setTimeout(cerrar, DURACION_TOAST_MS);
    return () => clearTimeout(temporizador);
  }, [progreso, cerrar]);

  return (
    <Animated.View style={[styles.capa, { opacity: progreso }]} accessibilityViewIsModal>
      {/* Tocar fuera o sobre la ventana la cierra. */}
      <Pressable accessibilityLabel="Cerrar mensaje" accessibilityRole="button" onPress={cerrar} style={StyleSheet.absoluteFill} />
      <Animated.View
        pointerEvents="none"
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        style={[
          styles.tarjeta,
          { backgroundColor: estilo.solido, borderColor: estilo.borde },
          { transform: [{ scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
        ]}
      >
        <View style={[styles.icono, { backgroundColor: estilo.fondo, borderColor: estilo.borde }]}>
          <Ionicons name={estilo.icono} size={34} color={estilo.acento} />
        </View>
        {titulo ? <Text style={[styles.titulo, { color: estilo.acento }]}>{titulo}</Text> : null}
        <Text style={styles.mensaje}>{mensaje}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  capa: {
    ...StyleSheet.absoluteFill as object,
    zIndex: 1000,
    elevation: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  tarjeta: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  icono: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  titulo: { fontSize: 17, fontWeight: '800', textAlign: 'center', marginBottom: 6 },
  mensaje: { color: '#FFF8EF', fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
