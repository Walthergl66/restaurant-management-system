import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { colors } from '@/theme/colors';
import type { MesaMesero } from '../types';

interface MesaGridProps {
  mesas: MesaMesero[];
  onSeleccionar: (mesa: MesaMesero) => void;
}

const ESTADO_MESA = {
  LIBRE: { etiqueta: 'Libre', icono: 'checkmark-circle-outline', color: '#398348', fondo: '#E7F2E5' },
  OCUPADA: { etiqueta: 'Ocupada', icono: 'people-outline', color: '#A45A00', fondo: '#FFF0D6' },
  RESERVADA: { etiqueta: 'Reservada', icono: 'time-outline', color: colors.neonPink, fondo: '#FBE7EF' },
  INACTIVA: { etiqueta: 'Inactiva', icono: 'remove-circle-outline', color: '#756A61', fondo: '#EAE2D9' },
} as const;

/** Mosaico compacto de mesas, con el estado real que entrega el backend. */
export function MesaGrid({ mesas, onSeleccionar }: MesaGridProps) {
  const { width } = useWindowDimensions();
  const ancho = Math.min(120, Math.max(84, (width - 32 - 20) / 3));

  return (
    <View style={styles.grid}>
      {mesas.map(mesa => {
        const estado = ESTADO_MESA[mesa.estado];
        const icono = estado.icono as React.ComponentProps<typeof Ionicons>['name'];

        return (
          <TouchableOpacity
            key={mesa.id}
            onPress={() => onSeleccionar(mesa)}
            activeOpacity={0.82}
            style={[styles.mesa, { width: ancho, minHeight: ancho * 0.96 }]}
            accessibilityRole="button"
            accessibilityLabel={`Mesa ${mesa.numero}, ${estado.etiqueta}, capacidad ${mesa.capacidad} personas`}
          >
            <View style={[styles.iconoEstado, { backgroundColor: estado.fondo }]}>
              <Ionicons name={icono} size={17} color={estado.color} />
            </View>
            <Text style={styles.numero} numberOfLines={1} adjustsFontSizeToFit>
              M{mesa.numero}
            </Text>
            <Text style={[styles.etiqueta, { color: estado.color }]} numberOfLines={1}>
              {estado.etiqueta}
            </Text>
            <Text style={styles.capacidad}>{mesa.capacidad} puestos</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  mesa: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    paddingVertical: 10,
    gap: 3,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.85)',
  },
  iconoEstado: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  numero: { color: colors.textOnSurface, fontSize: 18, fontWeight: '900' },
  etiqueta: { fontSize: 11, fontWeight: '800' },
  capacidad: { color: colors.textSecondary, fontSize: 10, fontWeight: '600' },
});
