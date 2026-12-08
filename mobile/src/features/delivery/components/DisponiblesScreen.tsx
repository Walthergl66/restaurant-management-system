import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { colors } from '@/theme/colors';
import { avisoNoHabilitado } from '../acceso';
import { useDisponibles } from '../useDisponibles';
import EncabezadoRepartidor from './EncabezadoRepartidor';
import { codigoCorto } from '@/shared/codigoPedido';

/**
 * Pestaña "Disponibles": los domicilios listos (o ya enviados) que aún no tienen repartidor; entran apenas cocina los marca listos.
 * Antes de tomar un pedido solo se ve el primer nombre y la dirección; el teléfono y el resto de los datos
 * aparecen en "Mis entregas" una vez tomado. Hay un tope de pedidos sin entregar por repartidor (lo decide el
 * backend, que responde con el motivo).
 */
export default function DisponiblesScreen() {
  const insets = useSafeAreaInsets();
  const { pedidos, loading, error, noHabilitado, suspendido, avisoAcceso, tomando, mensaje, refrescar, tomar } = useDisponibles();

  return (
    <View style={styles.screen}>
      <EncabezadoRepartidor titulo="Disponibles" subtitulo="Pedidos listos para repartir" />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
          refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refrescar()} tintColor={colors.neonOrange} />}
        >
          {noHabilitado && (
            <View style={styles.stateBox}>
              <Ionicons name="lock-closed-outline" size={30} color={colors.warning} />
              <Text style={styles.stateTitle}>{(avisoAcceso ?? avisoNoHabilitado(suspendido)).titulo}</Text>
              <Text style={styles.stateText}>{(avisoAcceso ?? avisoNoHabilitado(suspendido)).texto}</Text>
              {(avisoAcceso?.puedeReintentar ?? true) && (
                <TouchableOpacity onPress={() => void refrescar()} style={styles.retry}>
                  <Text style={styles.retryText}>Reintentar</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {!!error && !noHabilitado && (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity onPress={() => void refrescar()} style={styles.retry}>
                <Text style={styles.retryText}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          )}

          {!!mensaje && (
            <View style={styles.errorBox} accessibilityLiveRegion="polite">
              <Text style={styles.error}>{mensaje}</Text>
            </View>
          )}

          {!noHabilitado && !error && pedidos.length === 0 && (
            <View style={styles.stateBox}>
              <View style={styles.emptyIcon}>
                <Ionicons name="bicycle-outline" size={25} color={colors.neonOrange} />
              </View>
              <Text style={styles.stateTitle}>No hay pedidos disponibles por el momento</Text>
              <Text style={styles.stateText}>Cuando cocina envíe un pedido a domicilio, aparecerá aquí.</Text>
            </View>
          )}

          {!noHabilitado &&
            pedidos.map(pedido => (
              <View key={pedido.pedidoClienteId} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.codeGroup}>
                    <View style={styles.orderIcon}>
                      <Ionicons name="bicycle-outline" size={18} color={colors.neonOrange} />
                    </View>
                    <View style={styles.codeTextGroup}>
                      <Text style={styles.cardEyebrow}>PEDIDO DISPONIBLE</Text>
                      <Text style={styles.codigo}>#{codigoCorto(pedido.codigo)}</Text>
                    </View>
                  </View>
                  <View style={styles.readyBadge}>
                    <View style={styles.readyDot} />
                    <Text style={styles.readyText}>Listo</Text>
                  </View>
                </View>

                {!!pedido.clienteNombre && (
                  <View style={styles.customerRow}>
                    <Ionicons name="person-outline" size={16} color={colors.textMuted} />
                    <Text style={styles.cliente} numberOfLines={1}>{pedido.clienteNombre}</Text>
                  </View>
                )}

                <View style={styles.addressBlock}>
                  <Text style={styles.addressLabel}>DIRECCIÓN DE ENTREGA</Text>
                  <View style={styles.addressRow}>
                    <Ionicons name="location-outline" size={18} color={colors.neonOrange} />
                    <Text style={styles.direccion} numberOfLines={3}>
                    {pedido.direccion}
                    </Text>
                  </View>
                </View>

                <Button
                  title="Tomar pedido"
                  onPress={() => void tomar(pedido.pedidoClienteId)}
                  loading={tomando === pedido.pedidoClienteId}
                  disabled={tomando != null}
                  style={styles.takeButton}
                  textStyle={styles.takeText}
                />
              </View>
            ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' },
  content: { paddingHorizontal: 18, gap: 12, paddingTop: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    padding: 15,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 12,
  },
  takeButton: { minHeight: 48, backgroundColor: '#FFA000', elevation: 0, shadowOpacity: 0 },
  takeText: { fontSize: 15, color: '#171717' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  codeGroup: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  orderIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  codeTextGroup: { gap: 2 },
  cardEyebrow: { color: colors.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  codigo: { color: colors.textOnSurface, fontSize: 16, fontWeight: '900', flexShrink: 1 },
  readyBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 20, backgroundColor: colors.neonOrangeAlpha },
  readyDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.neonOrange },
  readyText: { color: '#805000', fontSize: 11, fontWeight: '800' },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cliente: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', flex: 1 },
  addressBlock: { gap: 6, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
  addressLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  direccion: { color: colors.textOnSurface, fontSize: 14, flex: 1, lineHeight: 20 },
  stateBox: {
    alignItems: 'center',
    gap: 9,
    padding: 24,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  emptyIcon: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  stateTitle: { color: colors.textOnSurface, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  stateText: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  errorBox: { padding: 16, borderRadius: 14, backgroundColor: 'rgba(255,0,80,.12)', gap: 10 },
  error: { color: colors.neonPink },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.neonPink },
  retryText: { color: '#000', fontWeight: '800' },
});
