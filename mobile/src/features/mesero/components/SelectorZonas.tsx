import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors } from '@/theme/colors';
import type { ZonaMesas } from '../zonas';

interface SelectorZonasProps {
  zonas: ZonaMesas[];
  /** Nombre de la zona activa. */
  seleccionada: string | null;
  onSelect: (zona: string) => void;
}

/** Pestañas de zona (Salón, Terraza…) con el número de mesas de cada una. */
export function SelectorZonas({ zonas, seleccionada, onSelect }: SelectorZonasProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.contenido}>
      {zonas.map(zona => {
        const activo = zona.zona === seleccionada;
        return (
          <TouchableOpacity
            key={zona.zona}
            onPress={() => onSelect(zona.zona)}
            activeOpacity={0.82}
            accessibilityRole="tab"
            accessibilityState={{ selected: activo }}
            style={[styles.chip, activo && styles.chipActivo]}
          >
            <Text style={[styles.etiqueta, activo && styles.etiquetaActiva]}>{zona.zona}</Text>
            <View style={[styles.contador, activo && styles.contadorActivo]}>
              <Text style={[styles.contadorTexto, activo && styles.contadorTextoActivo]}>{zona.mesas.length}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingHorizontal: 16, gap: 8, paddingVertical: 12 },
  chip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.22)',
    backgroundColor: 'rgba(248, 238, 226, 0.06)',
  },
  chipActivo: { backgroundColor: colors.neonOrange, borderColor: colors.neonOrange },
  etiqueta: { color: colors.textPrimary, fontSize: 13, fontWeight: '700' },
  etiquetaActiva: { color: colors.background },
  contador: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(248, 238, 226, 0.12)',
  },
  contadorActivo: { backgroundColor: 'rgba(32, 32, 32, 0.16)' },
  contadorTexto: { color: colors.textPrimary, fontSize: 11, fontWeight: '800' },
  contadorTextoActivo: { color: colors.background },
});
