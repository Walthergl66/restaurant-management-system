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
import { avisoNoHabilitado } from '../acceso';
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
  const { datos, loading, refreshing, error, noHabilitado, suspendido, refrescar } = useMisEntregas();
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
            .catch(e => mostrarDialogo('No se pudo soltar el pedido', e instanceof Error ? e.message : 'Inténtalo nuevamente', undefined, { variante: 'error' }))
            .finally(() => void refrescar());
        },
      },
    ]);

  const asignaciones = useMemo(() => datos?.asignaciones ?? [], [datos]);
  const recorridos = useMemo(() => datos?.recorridos ?? [], [datos]);

  const header = <EncabezadoRepartidor titulo="Mis entregas" subtitulo="Tu ruta y pedidos asignados" />;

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
            <Text style={styles.stateTitle}>{avisoNoHabilitado(suspendido).titulo}</Text>
            <Text style={styles.stateText}>{avisoNoHabilitado(suspendido).texto}</Text>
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
            <View style={styles.efectivoIcono}>
              <Ionicons name="cash-outline" size={20} color={colors.neonOrange} />
            </View>
            <View style={styles.efectivoDetalle}>
              <Text style={styles.efectivoTitulo}>Efectivo por rendir</Text>
              <Text style={styles.efectivoTexto}>
                {dinero(porRendir)} · {efectivo?.cobros.length ?? 0} cobro{(efectivo?.cobros.length ?? 0) === 1 ? '' : 's'}
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={17} color={colors.textMuted} />
          </View>
        )}

        {!noHabilitado && !error && recorridos.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>RECORRIDOS ACTIVOS</Text>
            {recorridos.map((recorrido) => {
              const estado = estiloEstadoRecorrido(recorrido.estado);
              const totalParadas = recorrido.paradas.length;
              const resueltas = recorrido.paradas.filter(
                (p) => p.estado !== 'PENDIENTE'
              ).length;
              const progreso = totalParadas > 0 ? Math.round((resueltas / totalParadas) * 100) : 0;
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
                  <View style={styles.routeHeading}>
                    <View style={styles.routeIcono}>
                      <Ionicons name="navigate-outline" size={19} color={colors.neonOrange} />
                    </View>
                    <View style={styles.routeHeadingText}>
                      <Text style={styles.routeEyebrow}>{enCurso ? 'RECORRIDO ACTIVO' : 'RECORRIDO'}</Text>
                      <Text style={styles.recorridoTipo}>
                        {recorrido.tipo === 'MULTIPLE' ? 'Varias entregas' : 'Entrega individual'}
                      </Text>
                    </View>
                    <EstadoBadge etiqueta={estado.etiqueta} color={estado.color} />
                  </View>
                  <View style={styles.routeProgressMeta}>
                    <Text style={styles.recorridoMeta}>{resueltas} de {totalParadas} paradas completadas</Text>
                    {enCurso && <Text style={styles.routeLink}>Ver mapa</Text>}
                  </View>
                  <View
                    style={styles.progressTrack}
                    accessibilityRole="progressbar"
                    accessibilityValue={{ min: 0, max: 100, now: progreso }}
                  >
                    <View style={[styles.progressFill, { width: `${progreso}%` }]} />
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
                <Text style={styles.stateTitle}>No tienes entregas asignadas</Text>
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
  content: { paddingHorizontal: 18, gap: 12, paddingTop: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  section: { gap: 10, marginTop: 6 },
  sectionLabel: {
    color: '#D5C8BE',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  recorridoCard: {
    padding: 15,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 10,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  routeHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  routeIcono: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  routeHeadingText: { flex: 1, gap: 2 },
  routeEyebrow: { color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  recorridoTipo: { color: colors.textOnSurface, fontWeight: '800', fontSize: 16 },
  routeProgressMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  routeLink: { color: '#805000', fontSize: 12, fontWeight: '800' },
  recorridoMeta: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  progressTrack: { height: 7, overflow: 'hidden', borderRadius: 4, backgroundColor: colors.surfaceLight },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.neonOrange },
  multiBoton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 15,
    marginTop: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  multiBotonText: { flex: 1, color: colors.textOnSurface, fontWeight: '800', fontSize: 15 },
  efectivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  efectivoIcono: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  efectivoDetalle: { flex: 1, gap: 2 },
  efectivoTitulo: { color: colors.textOnSurface, fontSize: 13, fontWeight: '800' },
  efectivoTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  stateBox: {
    alignItems: 'center',
    gap: 8,
    padding: 22,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  stateTitle: { color: colors.textOnSurface, fontWeight: '800', fontSize: 15, textAlign: 'center' },
  stateText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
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
