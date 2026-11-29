import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { LONGITUD_PIN_ENTREGA } from '../estados';

interface TarjetaPinEntregaProps {
  pin: string;
  bloqueado: boolean;
}

/**
 * Muestra al cliente su código de entrega: se lo dice al repartidor SOLO cuando recibe el pedido. Si el
 * repartidor agotó los intentos, avisa que el restaurante debe restablecerlo.
 */
export function TarjetaPinEntrega({ pin, bloqueado }: TarjetaPinEntregaProps) {
  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.cabecera}>
        <Ionicons name="key-outline" size={18} color={colors.neonOrange} />
        <Text style={styles.titulo}>Tu código de entrega</Text>
      </View>
      <Text style={styles.pin} accessibilityLabel={`Código de entrega ${pin.split('').join(' ')}`}>
        {pin.split('').join(' ')}
      </Text>
      <Text style={styles.texto}>
        Díselo al repartidor solo cuando recibas tu pedido. Son {LONGITUD_PIN_ENTREGA} dígitos y nadie más debe tenerlo.
      </Text>
      {bloqueado && (
        <Text style={styles.bloqueado}>
          El código se bloqueó por demasiados intentos. Comunícate con el restaurante para que lo restablezca.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    gap: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.neonOrange,
  },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { color: colors.textOnSurface, fontSize: 15, fontWeight: '800' },
  pin: { color: colors.textOnSurface, fontSize: 40, fontWeight: '900', letterSpacing: 6 },
  texto: { color: colors.textSecondary, fontSize: 12, textAlign: 'center' },
  bloqueado: { color: colors.error, fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
