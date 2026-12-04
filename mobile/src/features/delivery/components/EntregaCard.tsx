import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { textoACobrar } from '../efectivo';
import { estiloEstadoAsignacion } from '../estados';
import type { EntregaResumen } from '../types';
import EstadoBadge from './EstadoBadge';
import { codigoCorto } from '@/shared/codigoPedido';

/** Tarjeta de una entrega asignada: código, dirección, cliente, estado y acceso al detalle. */
export default function EntregaCard({
  entrega,
  onPress,
  onSoltar,
}: {
  entrega: EntregaResumen;
  onPress: () => void;
  /** Solo si el pedido aún no salió a ruta: lo libera para otros repartidores. */
  onSoltar?: () => void;
}) {
  const estado = estiloEstadoAsignacion(entrega.estadoAsignacion);
  const cobro = textoACobrar(entrega.montoACobrar);
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Pedido ${entrega.codigo}, ${entrega.clienteNombre}, ${estado.etiqueta}. Ver detalle`}
    >
      <View style={styles.headerRow}>
        <Text style={styles.codigo}>#{codigoCorto(entrega.codigo)}</Text>
        <EstadoBadge etiqueta={estado.etiqueta} color={estado.color} />
      </View>

      <View style={styles.row}>
        <Ionicons name="location-outline" size={16} color={colors.neonOrange} />
        <Text style={styles.direccion} numberOfLines={2}>
          {entrega.direccion}
        </Text>
      </View>

      <View style={styles.row}>
        <Ionicons name="person-outline" size={16} color={colors.textMuted} />
        <Text style={styles.cliente}>{entrega.clienteNombre}</Text>
      </View>

      {cobro && (
        <View style={styles.row}>
          <Ionicons name="cash-outline" size={16} color={colors.neonOrange} />
          <Text style={styles.cobro}>{cobro}</Text>
        </View>
      )}

      <View style={styles.footer}>
        {onSoltar && (
          <TouchableOpacity onPress={onSoltar} accessibilityRole="button" accessibilityLabel={`Soltar el pedido ${entrega.codigo}`} hitSlop={8}>
            <Text style={styles.soltar}>Soltar pedido</Text>
          </TouchableOpacity>
        )}
        <View style={styles.detailButton}><Text style={styles.verDetalle}>Ver entrega</Text></View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 8,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  codigo: { color: colors.textOnSurface, fontSize: 15, fontWeight: '900', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  direccion: { color: colors.textSecondary, fontSize: 13, flex: 1, lineHeight: 18 },
  cliente: { color: colors.textMuted, fontSize: 12 },
  cobro: { color: '#744600', fontSize: 13, fontWeight: '800' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  detailButton: { backgroundColor: '#FFA000', borderRadius: 10, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  verDetalle: { color: '#171717', fontSize: 14, fontWeight: '800' },
  soltar: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginRight: 'auto' },
});
