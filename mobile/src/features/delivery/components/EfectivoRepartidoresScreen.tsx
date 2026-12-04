import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { OperacionHeader } from '@/components/ui/OperacionHeader';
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
      <OperacionHeader
        icon="cash-outline"
        title="Efectivo"
        subtitle="Cobros pendientes por rendir"
      />
      {cargando ? (
        <View style={styles.centro}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}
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
          <View style={styles.avisoSoloLectura}>
            <Ionicons name="information-circle-outline" size={19} color={colors.neonOrange} />
            <Text style={styles.avisoTexto}>Solo lectura · El cajero registra la rendición cuando recibe el dinero.</Text>
          </View>
          {datos.length > 0 && (
            <View style={styles.totalCard}>
              <View>
                <Text style={styles.totalEtiqueta}>Total por rendir</Text>
                <Text style={styles.totalAyuda}>Efectivo pendiente de todos los repartidores</Text>
              </View>
              <Text style={styles.totalMonto}>{dinero(total)}</Text>
            </View>
          )}
          {!error && datos.length === 0 && (
            <View style={styles.vacioCard}>
              <Ionicons name="checkmark-circle-outline" size={30} color="#398348" />
              <Text style={styles.vacio}>Ningún repartidor debe efectivo.</Text>
            </View>
          )}
          {datos.map(grupo => (
            <Card key={grupo.cobradoPor} style={styles.tarjeta}>
              <View style={styles.encabezado}>
                <View style={styles.identidad}>
                  <View style={styles.iconoPersona}>
                    <Ionicons name="person-outline" size={17} color={colors.textSecondary} />
                  </View>
                  <View style={styles.nombreGrupo}>
                    <Text style={styles.nombre}>{grupo.cobradoPor}</Text>
                    <Text style={styles.cantidad}>{grupo.cobros.length} {grupo.cobros.length === 1 ? 'entrega' : 'entregas'}</Text>
                  </View>
                </View>
                <Text style={styles.monto}>{dinero(grupo.total)}</Text>
              </View>
              <View style={styles.divisor} />
              {grupo.cobros.map((cobro, indice) => (
                <View key={cobro.cobroId} style={[styles.linea, indice > 0 && styles.lineaConBorde]}>
                  <View style={styles.detalleCobro}>
                    <Text style={styles.codigo}>Pedido {cobro.codigo ?? cobro.pedidoClienteId}</Text>
                    <Text style={styles.fecha}>{formatearHora(cobro.cobradoAt)}</Text>
                  </View>
                  <Text style={styles.montoLinea}>{dinero(cobro.monto)}</Text>
                </View>
              ))}
            </Card>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function formatearHora(valor: string): string {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return 'Hora no disponible';
  return fecha.toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.waiterBackground },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avisoSoloLectura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(248, 238, 226, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.12)',
  },
  avisoTexto: { flex: 1, color: '#D8CEC5', fontSize: 12, lineHeight: 17, fontWeight: '500' },
  totalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderRadius: 17,
    backgroundColor: colors.neonOrange,
  },
  totalEtiqueta: { color: colors.background, fontSize: 15, fontWeight: '900' },
  totalAyuda: { color: 'rgba(10,10,10,0.75)', fontSize: 11, marginTop: 3, flexShrink: 1 },
  totalMonto: { color: colors.background, fontSize: 23, fontWeight: '900' },
  tarjeta: { marginBottom: 12, padding: 15, gap: 10 },
  encabezado: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  identidad: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  iconoPersona: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surfaceLight, alignItems: 'center', justifyContent: 'center' },
  nombreGrupo: { gap: 2, flexShrink: 1 },
  nombre: { color: colors.textOnSurface, fontSize: 15, fontWeight: '900' },
  cantidad: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  monto: { color: '#A45A00', fontSize: 16, fontWeight: '900' },
  divisor: { height: 1, backgroundColor: colors.surfaceBorder },
  linea: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  lineaConBorde: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
  detalleCobro: { flex: 1, gap: 2 },
  codigo: { color: colors.textOnSurface, fontSize: 13, fontWeight: '700' },
  fecha: { color: colors.textMuted, fontSize: 11 },
  montoLinea: { color: colors.textOnSurface, fontSize: 13, fontWeight: '800' },
  vacioCard: { alignItems: 'center', padding: 25, borderRadius: 18, backgroundColor: colors.surface, gap: 4 },
  vacio: { color: colors.textSecondary, textAlign: 'center', paddingTop: 8, fontSize: 14 },
  errorBox: { padding: 16, borderRadius: 14, backgroundColor: 'rgba(255,0,80,.12)', gap: 10, marginBottom: 10 },
  error: { color: colors.neonPink },
  reintentar: { color: colors.neonOrange, fontWeight: '800' },
});
