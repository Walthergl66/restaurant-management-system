import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mostrarDialogo } from '@/components/ui/dialogo';
import { deliveryService } from '../api';
import { colors } from '@/theme/colors';
import { useMisEntregas } from '../useMisEntregas';
import { estiloEstadoRecorrido } from '../estados';
import { dinero, totalPorRendir } from '../efectivo';
import { useMiEfectivo } from '../useEfectivo';
import EntregaCard from './EntregaCard';
import EncabezadoRepartidor from './EncabezadoRepartidor';
import EstadoBadge from './EstadoBadge';

/**
 * Pantalla "Mis entregas" del repartidor: lista de asignaciones activas y
 * recorridos abiertos. El acceso a esta sección ya está filtrado por el gate
 * (rol + estado operativo). Las acciones de operar (iniciar/entregar/finalizar)
 * se cablean en fases 7-9.
 */
export default function MisEntregasScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { datos, loading, refreshing, error, noHabilitado, refrescar } = useMisEntregas();
  const { datos: efectivo } = useMiEfectivo();
  const porRendir = totalPorRendir(efectivo);

  const soltar = (pedidoClienteId: number, codigo: string) =>
    mostrarDialogo('Soltar pedido', `¿Quieres soltar el pedido ${codigo}? Volverá a estar disponible para otros repartidores.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Soltar',
        style: 'destructive',
        onPress: () => {
          deliveryService
            .soltar(pedidoClienteId)
            .catch(e => mostrarDialogo('No se pudo soltar el pedido', e instanceof Error ? e.message : 'Inténtalo nuevamente'))
            .finally(() => void refrescar());
        },
      },
    ]);

  const asignaciones = useMemo(() => datos?.asignaciones ?? [], [datos]);
  const recorridos = useMemo(() => datos?.recorridos ?? [], [datos]);

  const header = <EncabezadoRepartidor titulo="Mis entregas" subtitulo="Pedidos asignados y recorridos" />;

  if (loading) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.center}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refrescar()}
            tintColor={colors.neonOrange}
          />
        }
      >
        {noHabilitado && (
          <View style={styles.stateBox}>
            <Ionicons name="lock-closed-outline" size={30} color={colors.warning} />
            <Text style={styles.stateTitle}>Aún no estás habilitado para repartir</Text>
            <Text style={styles.stateText}>
              Un administrador debe habilitarte y asignarte pedidos para que aparezcan aquí.
            </Text>
          </View>
        )}

        {error && !noHabilitado && (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{error}</Text>
            <TouchableOpacity onPress={() => void refrescar()} style={styles.retry}>
              <Text style={styles.retryText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        )}

        {!noHabilitado && porRendir > 0 && (
          <View style={styles.efectivo} accessibilityLiveRegion="polite">
            <Ionicons name="cash-outline" size={20} color={colors.neonOrange} />
            <Text style={styles.efectivoTexto}>
              Debes {dinero(porRendir)} al cajero ({efectivo?.cobros.length ?? 0} cobro{(efectivo?.cobros.length ?? 0) === 1 ? '' : 's'} en efectivo). Entrégalo en caja al terminar.
            </Text>
          </View>
        )}

        {!noHabilitado && !error && recorridos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>RECORRIDOS ACTIVOS</Text>
            {recorridos.map((recorrido) => {
              const estado = estiloEstadoRecorrido(recorrido.estado);
              const resueltas = recorrido.paradas.filter(
                (p) => p.estado !== 'PENDIENTE'
              ).length;
              // Solo los recorridos EN_CURSO abren la pantalla de operación.
              const enCurso = recorrido.estado === 'EN_CURSO';
              return (
                <TouchableOpacity
                  key={recorrido.recorridoId}
                  style={styles.recorridoCard}
                  disabled={!enCurso}
                  onPress={() => router.push(`/(delivery)/recorrido/${recorrido.recorridoId}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Recorrido ${recorrido.recorridoId}`}
                >
                  <View style={styles.headerRow}>
                    <Text style={styles.recorridoTipo}>
                      {recorrido.tipo === 'MULTIPLE' ? 'Recorrido de múltiples entregas' : 'Recorrido individual'}
                    </Text>
                    <EstadoBadge etiqueta={estado.etiqueta} color={estado.color} />
                  </View>
                  <View style={styles.headerRow}>
                    <Text style={styles.recorridoMeta}>
                      {resueltas}/{recorrido.paradas.length} paradas resueltas
                    </Text>
                    {enCurso && (
                      <Text style={styles.routeLink}>Ver recorrido ›</Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {!noHabilitado && !error && asignaciones.length > 0 && (
          <TouchableOpacity
            style={styles.multiBoton}
            onPress={() => router.push('/(delivery)/multientrega')}
            accessibilityRole="button"
            accessibilityLabel="Ruta de múltiples entregas"
          >
            <Ionicons name="git-network-outline" size={20} color={colors.neonOrange} />
            <Text style={styles.multiBotonText}>Ruta de múltiples entregas</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}

        {!noHabilitado && !error && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>PEDIDOS ASIGNADOS</Text>
            {asignaciones.length === 0 ? (
              <View style={styles.stateBox}>
                <Ionicons name="cube-outline" size={30} color={colors.textMuted} />
                <Text style={styles.stateTitle}>Sin entregas asignadas</Text>
                <Text style={styles.stateText}>
                  Toma un pedido desde la pestaña Disponibles o espera a que un administrador te asigne uno.
                </Text>
              </View>
            ) : (
              asignaciones.map((entrega) => (
                <EntregaCard
                  key={entrega.asignacionId}
                  entrega={entrega}
                  onPress={() => router.push(`/(delivery)/entrega/${entrega.asignacionId}`)}
                  onSoltar={
                    entrega.estadoAsignacion === 'ASIGNADA' && entrega.recorridoId == null
                      ? () => soltar(entrega.pedidoClienteId, entrega.codigo)
                      : undefined
                  }
                />
              ))
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' },
  content: { paddingHorizontal: 16, gap: 14, paddingTop: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  section: { gap: 12, marginTop: 10 },
  sectionLabel: {
    color: '#E5D8CC',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  recorridoCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 8,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recorridoTipo: { color: colors.textOnSurface, fontWeight: '800', fontSize: 15 },
  routeLink: { color: '#805000', fontSize: 14, fontWeight: '800' },
  recorridoMeta: { color: colors.textSecondary, fontSize: 12 },
  multiBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 14,
    marginTop: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  multiBotonText: { flex: 1, color: colors.textOnSurface, fontWeight: '800', fontSize: 15 },
  efectivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  efectivoTexto: { flex: 1, color: colors.textOnSurface, fontSize: 13, fontWeight: '700' },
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
  errorBox: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(255,0,80,.12)',
    gap: 10,
  },
  error: { color: colors.neonPink },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.neonPink },
  retryText: { color: '#000', fontWeight: '800' },
});
