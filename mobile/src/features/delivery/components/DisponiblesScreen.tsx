import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { colors } from '@/theme/colors';
import { useDisponibles } from '../useDisponibles';
import EncabezadoRepartidor from './EncabezadoRepartidor';
import { codigoCorto } from '@/shared/codigoPedido';

/**
 * Pestaña "Disponibles": los domicilios que cocina o el mesero enviaron para entrega y aún no tienen repartidor.
 * Antes de tomar un pedido solo se ve el primer nombre y la dirección; el teléfono y el resto de los datos
 * aparecen en "Mis entregas" una vez tomado. Hay un tope de pedidos sin entregar por repartidor (lo decide el
 * backend, que responde con el motivo).
 */
export default function DisponiblesScreen() {
  const insets = useSafeAreaInsets();
  const { pedidos, loading, error, noHabilitado, tomando, mensaje, refrescar, tomar } = useDisponibles();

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
              <Text style={styles.stateTitle}>Aún no estás habilitado para repartir</Text>
              <Text style={styles.stateText}>Un administrador debe habilitarte para que puedas tomar pedidos.</Text>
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
              <Ionicons name="bicycle-outline" size={30} color={colors.textMuted} />
              <Text style={styles.stateTitle}>No hay pedidos disponibles</Text>
              <Text style={styles.stateText}>Cuando cocina envíe un pedido a domicilio, aparecerá aquí.</Text>
            </View>
          )}

          {!noHabilitado &&
            pedidos.map(pedido => (
              <View key={pedido.pedidoClienteId} style={styles.card}>
                <View style={styles.fila}>
                  <Text style={styles.codigo}>#{codigoCorto(pedido.codigo)}</Text>
                  {!!pedido.clienteNombre && <Text style={styles.cliente}>{pedido.clienteNombre}</Text>}
                </View>
                <View style={styles.fila}>
                  <Ionicons name="location-outline" size={16} color={colors.neonOrange} />
                  <Text style={styles.direccion} numberOfLines={3}>
                    {pedido.direccion}
                  </Text>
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
  content: { paddingHorizontal: 16, gap: 14, paddingTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 10,
  },
  takeButton: { minHeight: 52, backgroundColor: '#FFA000', elevation: 0, shadowOpacity: 0 },
  takeText: { fontSize: 16, color: '#171717' },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  codigo: { color: colors.textOnSurface, fontSize: 17, fontWeight: '900', flexShrink: 1 },
  cliente: { color: colors.textMuted, fontSize: 13 },
  direccion: { color: colors.textOnSurface, fontSize: 14, flex: 1, lineHeight: 18 },
  stateBox: {
    alignItems: 'center',
    gap: 8,
    padding: 24,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  stateTitle: { color: colors.textOnSurface, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  stateText: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  errorBox: { padding: 16, borderRadius: 14, backgroundColor: 'rgba(255,0,80,.12)', gap: 10 },
  error: { color: colors.neonPink },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.neonPink },
  retryText: { color: '#000', fontWeight: '800' },
});
