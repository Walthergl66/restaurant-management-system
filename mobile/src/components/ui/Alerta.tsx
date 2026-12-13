/**
 * Estación Burger — Alerta en línea
 *
 * Tarjeta para errores, avisos y confirmaciones dentro de un formulario: franja de color,
 * icono, título opcional y texto, con una entrada suave (y un pequeño temblor en los errores).
 * Pensada para fondos oscuros, como las pantallas de acceso.
 */

import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type VarianteAlerta = 'error' | 'aviso' | 'exito';

interface AlertaProps {
  mensaje: string;
  variante?: VarianteAlerta;
  /** Línea breve en negrita sobre el mensaje. */
  titulo?: string;
  /** Si se pasa, aparece el botón para cerrar la alerta. */
  onCerrar?: () => void;
}

const ESTILO: Record<VarianteAlerta, { icono: keyof typeof Ionicons.glyphMap; acento: string; fondo: string; borde: string }> = {
  error: { icono: 'alert-circle', acento: '#FF8A7A', fondo: 'rgba(255, 99, 80, 0.12)', borde: 'rgba(255, 138, 122, 0.4)' },
  aviso: { icono: 'information-circle', acento: '#FFB84D', fondo: 'rgba(255, 184, 77, 0.12)', borde: 'rgba(255, 184, 77, 0.4)' },
  exito: { icono: 'checkmark-circle', acento: '#6EE7A0', fondo: 'rgba(74, 222, 128, 0.12)', borde: 'rgba(110, 231, 160, 0.4)' },
};

export function Alerta({ mensaje, variante = 'error', titulo, onCerrar }: AlertaProps) {
  const entrada = useRef(new Animated.Value(0)).current;
  const temblor = useRef(new Animated.Value(0)).current;
  const estilo = ESTILO[variante];

  // Cada mensaje nuevo reaparece con la animación, aunque la alerta ya estuviera visible.
  useEffect(() => {
    entrada.setValue(0);
    Animated.timing(entrada, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    if (variante === 'error') {
      temblor.setValue(0);
      Animated.sequence([
        Animated.timing(temblor, { toValue: 6, duration: 60, useNativeDriver: true }),
        Animated.timing(temblor, { toValue: -6, duration: 60, useNativeDriver: true }),
        Animated.timing(temblor, { toValue: 3, duration: 60, useNativeDriver: true }),
        Animated.timing(temblor, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]).start();
    }
  }, [mensaje, variante, entrada, temblor]);

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.tarjeta,
        { backgroundColor: estilo.fondo, borderColor: estilo.borde },
        {
          opacity: entrada,
          transform: [
            { translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) },
            { translateX: temblor },
          ],
        },
      ]}
    >
      <View style={[styles.franja, { backgroundColor: estilo.acento }]} />
      <Ionicons name={estilo.icono} size={22} color={estilo.acento} style={styles.icono} />
      <View style={styles.texto}>
        {titulo ? <Text style={[styles.titulo, { color: estilo.acento }]}>{titulo}</Text> : null}
        <Text style={styles.mensaje}>{mensaje}</Text>
      </View>
      {onCerrar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar mensaje"
          hitSlop={10}
          onPress={onCerrar}
          style={styles.cerrar}
        >
          <Ionicons name="close" size={18} color="#FFF8EF" />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    paddingVertical: 12,
    paddingRight: 12,
    marginBottom: 14,
  },
  franja: { alignSelf: 'stretch', width: 4, marginRight: 12, marginVertical: -12 },
  icono: { marginRight: 10 },
  texto: { flex: 1 },
  titulo: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  mensaje: { color: '#FFF8EF', fontSize: 14, lineHeight: 20 },
  cerrar: { marginLeft: 8, padding: 2, opacity: 0.8 },
});
