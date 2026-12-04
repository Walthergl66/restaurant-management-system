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
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.codeGroup}>
          <View style={styles.iconoPedido}>
            <Ionicons name="bicycle-outline" size={17} color={colors.neonOrange} />
          </View>
          <Text style={styles.codigo}>#{codigoCorto(entrega.codigo)}</Text>
        </View>
        <EstadoBadge etiqueta={estado.etiqueta} color={estado.color} />
      </View>

      <View style={styles.detailRows}>
        <View style={styles.row}>
          <Ionicons name="person-outline" size={16} color={colors.textMuted} />
          <Text style={styles.cliente} numberOfLines={1}>{entrega.clienteNombre}</Text>
        </View>
        <View style={styles.row}>
          <Ionicons name="location-outline" size={16} color={colors.neonOrange} />
          <Text style={styles.direccion} numberOfLines={2}>
            {entrega.direccion}
          </Text>
        </View>
      </View>

      {cobro && (
        <View style={styles.cobroPill}>
          <Ionicons name="cash-outline" size={17} color="#805000" />
          <Text style={styles.cobro}>{cobro}</Text>
        </View>
      )}

      <View style={styles.footer}>
        {onSoltar && (
          <TouchableOpacity onPress={onSoltar} accessibilityRole="button" accessibilityLabel={`Soltar el pedido ${entrega.codigo}`} hitSlop={8}>
            <Text style={styles.soltar}>Soltar pedido</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={onPress}
          style={styles.detailButton}
          accessibilityRole="button"
          accessibilityLabel={`Ver pedido ${entrega.codigo}`}
          hitSlop={6}
        >
          <Text style={styles.verDetalle}>Ver entrega</Text>
          <Ionicons name="chevron-forward" size={16} color="#171717" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  codeGroup: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconoPedido: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.neonOrangeAlpha, alignItems: 'center', justifyContent: 'center' },
  codigo: { color: colors.textOnSurface, fontSize: 15, fontWeight: '900', flexShrink: 1 },
  detailRows: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  direccion: { color: colors.textOnSurface, fontSize: 13, flex: 1, lineHeight: 18 },
  cliente: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', flex: 1 },
  cobroPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 11, backgroundColor: colors.neonOrangeAlpha },
  cobro: { color: '#744600', fontSize: 12, fontWeight: '800' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 1,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  detailButton: { flexDirection: 'row', gap: 6, backgroundColor: '#FFA000', borderRadius: 11, paddingHorizontal: 14, minHeight: 42, justifyContent: 'center', alignItems: 'center' },
  verDetalle: { color: '#171717', fontSize: 13, fontWeight: '800' },
  soltar: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginRight: 'auto', paddingVertical: 10 },
});
