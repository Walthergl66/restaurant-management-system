import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme/colors';
import { dinero } from '../efectivo';
import { useEfectivoDeRepartidores } from '../useEfectivo';

/**
 * Efectivo que cada repartidor cobró contra entrega y aún no rindió al cajero. Es de solo lectura: el cajero es quien
 * lo recibe y lo registra en la caja desde la web.
 */
export default function EfectivoRepartidoresScreen() {
  const insets = useSafeAreaInsets();
  const { datos, cargando, error, refrescar } = useEfectivoDeRepartidores();
  const total = datos.reduce((suma, grupo) => suma + grupo.total, 0);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <Text style={styles.title}>Efectivo de repartidores</Text>
      {cargando ? (
        <View style={styles.centro}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refrescar()} tintColor={colors.neonOrange} />}
        >
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity onPress={() => void refrescar()}>
                <Text style={styles.reintentar}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          )}
          {!error && datos.length === 0 && <Text style={styles.vacio}>Ningún repartidor debe efectivo.</Text>}
          {datos.length > 0 && <Text style={styles.total}>Por rendir al cajero: {dinero(total)}</Text>}
          {datos.map(grupo => (
            <Card key={grupo.cobradoPor} style={styles.tarjeta}>
              <View style={styles.encabezado}>
                <Text style={styles.nombre}>{grupo.cobradoPor}</Text>
                <Text style={styles.monto}>{dinero(grupo.total)}</Text>
              </View>
              {grupo.cobros.map(cobro => (
                <Text key={cobro.cobroId} style={styles.linea}>
                  #{cobro.codigo ?? cobro.pedidoClienteId} · {dinero(cobro.monto)}
                </Text>
              ))}
            </Card>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16 },
  title: { color: colors.textPrimary, fontSize: 22, fontWeight: '800' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { marginBottom: 12, gap: 6 },
  encabezado: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nombre: { color: colors.textOnSurface, fontSize: 16, fontWeight: '800' },
  monto: { color: colors.neonOrange, fontSize: 16, fontWeight: '900' },
  linea: { color: colors.textSecondary, fontSize: 13 },
  total: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', marginBottom: 10 },
  vacio: { color: colors.textMuted, textAlign: 'center', padding: 32, fontSize: 14 },
  errorBox: { padding: 16, borderRadius: 14, backgroundColor: 'rgba(255,0,80,.12)', gap: 10, marginBottom: 10 },
  error: { color: colors.neonPink },
  reintentar: { color: colors.neonOrange, fontWeight: '800' },
});
