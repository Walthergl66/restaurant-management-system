import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme/colors';
import { avisoNoHabilitado } from '../acceso';
import { useMisEntregas } from '../useMisEntregas';
import { useUbicacion } from '../useUbicacion';
import { useEntregaIndividual } from '../useEntregaIndividual';
import { estiloEstadoAsignacion } from '../estados';
import EstadoBadge from './EstadoBadge';
import { textoACobrar } from '../efectivo';
import MapaRuta from './MapaRuta';
import PinEntregaModal from './PinEntregaModal';
import { codigoCorto } from '@/shared/codigoPedido';

/**
 * Detalle de una entrega individual (rol DELIVERY). Muestra el mapa nativo con
 * la ruta (restaurante -> destino), distancia/tiempo ESTIMADOS y el flujo real
 * cableado a la API: iniciar reparto -> marcar entregado -> finalizar recorrido.
 *
 * react-native-maps y expo-location se importan solo desde esta pantalla del
 * grupo (delivery) a través de MapaRuta/useUbicacion, para no romper Expo Go.
 */
export default function DetalleEntregaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const asignacionId = Number(id);
  const { datos, loading, error, noHabilitado, suspendido, refrescar } = useMisEntregas();

  const entrega = datos?.asignaciones.find((e) => e.asignacionId === asignacionId);

  const ubicacion = useUbicacion();
  const flujo = useEntregaIndividual(asignacionId, entrega, datos, ubicacion.ubicacion);

  const recorrido = datos?.recorridos.find((r) =>
    r.paradas.some((p) => p.asignacionId === asignacionId)
  );
  const parada = recorrido?.paradas.find((p) => p.asignacionId === asignacionId);
  const origenCoord =
    recorrido?.origenLat != null && recorrido?.origenLng != null
      ? { latitude: Number(recorrido.origenLat), longitude: Number(recorrido.origenLng) }
      : null;
  const destinoCoord =
    parada?.lat != null && parada?.lng != null
      ? { latitude: parada.lat, longitude: parada.lng }
      : null;
  const hayCoordenadas = Boolean(origenCoord || destinoCoord || ubicacion.ubicacion);

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <TouchableOpacity
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Volver"
        hitSlop={10}
      >
        <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
      </TouchableOpacity>
      <Text style={styles.title}>Detalle de entrega</Text>
      <View style={{ width: 26 }} />
    </View>
  );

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

  if (!entrega) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.center}>
          <Text style={styles.muted}>
            {noHabilitado
              ? `${avisoNoHabilitado(suspendido).titulo}.`
              : error ?? 'No se encontró esta entrega.'}
          </Text>
        </View>
      </View>
    );
  }

  const estado = estiloEstadoAsignacion(entrega.estadoAsignacion);

  const distanciaKm =
    flujo.ruta != null ? (flujo.ruta.distanciaM / 1000).toFixed(1) : null;
  const duracionMin =
    flujo.ruta != null ? Math.round(flujo.ruta.duracionS / 60) : null;

  const finalizar = async () => {
    try {
      await flujo.finalizarRecorrido();
      await refrescar();
      router.back();
    } catch {
      // El error ya quedó reflejado en flujo.accionError; no navegamos.
    }
  };

  const iniciarReparto = async () => {
    await flujo.iniciarReparto();
    await refrescar();
  };

  const [pinVisible, setPinVisible] = useState(false);

  const abrirPin = () => {
    flujo.limpiarError();
    setPinVisible(true);
  };

  const confirmarPin = async (pin: string) => {
    const ok = await flujo.marcarEntregado(pin);
    if (ok) {
      setPinVisible(false);
      await refrescar();
    }
  };

  const puedeIniciar =
    !flujo.recorridoEnCurso && !flujo.paradaEntregada && !flujo.recorridoFinalizado;
  const puedeEntregar = flujo.recorridoEnCurso && flujo.paradaId != null && !flujo.paradaEntregada;
  const puedeFinalizar = flujo.recorridoId != null && flujo.paradaEntregada;

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
      >
        {/* Mapa de la ruta individual. Se muestra aunque ORS falle, si hay coords. */}
        {flujo.rutaCargando ? (
          <View style={styles.mapLoading}>
            <ActivityIndicator color={colors.neonOrange} />
            <Text style={styles.mapText}>Calculando ruta…</Text>
          </View>
        ) : flujo.rutaNoDisponible ? (
          <View style={styles.mapInfo}>
            <Ionicons name="cloud-offline-outline" size={30} color={colors.warning} />
            <Text style={styles.mapInfoText}>
              Rutas no disponibles ahora mismo, intenta más tarde.
            </Text>
          </View>
        ) : hayCoordenadas || flujo.ruta ? (
          <>
            <MapaRuta
              geometria={flujo.ruta?.geometria ?? ''}
              ubicacionRepartidor={ubicacion.ubicacion}
              paradas={
                destinoCoord
                  ? [{ orden: 0, latitude: destinoCoord.latitude, longitude: destinoCoord.longitude }]
                  : []
              }
              origen={origenCoord}
              colorRuta="#FFA000"
            />
            {flujo.rutaError ? (
              <View style={styles.mapInfo}>
                <Ionicons name="alert-circle-outline" size={30} color={colors.error} />
                <Text style={styles.mapInfoText}>{flujo.rutaError}</Text>
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.mapInfo}>
            <Ionicons name="location-outline" size={30} color={colors.warning} />
            <Text style={styles.mapInfoText}>
              {flujo.rutaError ??
                (ubicacion.permiso === 'denegado'
                  ? 'Activa la ubicación para calcular la ruta.'
                  : 'Calculando la ruta con tu ubicación actual...')}
            </Text>
          </View>
        )}

        {/* Banner de permiso de ubicación denegado (no bloquea la ruta). */}
        {ubicacion.permiso === 'denegado' && (
          <View style={styles.permisoBanner}>
            <Ionicons name="location-outline" size={18} color={colors.warning} />
            <Text style={styles.permisoText}>
              Sin permiso de ubicación. Puedes ver la ruta, pero no tu posición en el mapa.
            </Text>
          </View>
        )}

        {/* Distancia y tiempo estimados */}
        {flujo.ruta && (
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Ionicons name="navigate-outline" size={16} color={colors.neonOrange} />
              <Text style={styles.metricValue}>{distanciaKm} km</Text>
              <Text style={styles.metricLabel}>Distancia estimada</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metric}>
              <Ionicons name="time-outline" size={16} color={colors.neonOrange} />
              <Text style={styles.metricValue}>{duracionMin} min</Text>
              <Text style={styles.metricLabel}>Tiempo estimado</Text>
            </View>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.codigo}>Pedido #{codigoCorto(entrega.codigo)}</Text>
            <EstadoBadge etiqueta={estado.etiqueta} color={estado.color} />
          </View>
          <Dato icono="location-outline" etiqueta="Dirección" valor={entrega.direccion} />
            {entrega.referencia ? (
              <Dato icono="home-outline" etiqueta="Referencia" valor={entrega.referencia} />
            ) : null}
          <Dato icono="person-outline" etiqueta="Cliente" valor={entrega.clienteNombre} />
          <Dato
            icono="call-outline"
            etiqueta="Teléfono"
            valor={entrega.telefono ?? 'No disponible'}
          />
          {textoACobrar(entrega.montoACobrar) ? <Text style={styles.cobro}>{textoACobrar(entrega.montoACobrar)}</Text> : null}
        </View>

        {flujo.accionError && (
          <View style={styles.errorBox}>
            <Text style={styles.error}>{flujo.accionError}</Text>
          </View>
        )}

        <View style={styles.actions}>
          <AccionBtn
            icono="play"
            texto={flujo.etapa === 'recogida' ? 'Pedido recogido' : 'Iniciar reparto'}
            onPress={() => void iniciarReparto()}
            cargando={flujo.accion === 'iniciar'}
            habilitado={puedeIniciar && flujo.accion == null}
            variante="primaria"
          />
          <AccionBtn
            icono="checkmark-done"
            texto={flujo.paradaEntregada ? 'Entregado' : 'Marcar como entregado'}
            onPress={abrirPin}
            cargando={flujo.accion === 'entregar'}
            habilitado={puedeEntregar && flujo.accion == null}
            variante="primaria"
          />
          <AccionBtn
            icono="flag"
            texto="Finalizar recorrido"
            onPress={() => void finalizar()}
            cargando={flujo.accion === 'finalizar'}
            habilitado={puedeFinalizar && flujo.accion == null}
            variante="secundaria"
          />
        </View>
      </ScrollView>
      <PinEntregaModal
        visible={pinVisible}
        cargando={flujo.accion === 'entregar'}
        error={flujo.accionError}
        onConfirmar={pin => void confirmarPin(pin)}
        onCerrar={() => setPinVisible(false)}
        montoACobrar={entrega.montoACobrar}
      />
    </View>
  );
}

function AccionBtn({
  icono,
  texto,
  onPress,
  cargando,
  habilitado,
  variante,
}: {
  icono: React.ComponentProps<typeof Ionicons>['name'];
  texto: string;
  onPress: () => void;
  cargando: boolean;
  habilitado: boolean;
  variante: 'primaria' | 'secundaria';
}) {
  const activo = habilitado && !cargando;
  const color = variante === 'primaria' ? '#FFA000' : '#F8EEE2';
  const foreground = variante === 'primaria' ? '#171717' : '#3A3028';
  return (
    <TouchableOpacity
      style={[styles.action, activo ? { borderColor: color, backgroundColor: color } : styles.actionDisabled]}
      disabled={!activo}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityState={{ disabled: !activo, busy: cargando }}
    >
      {cargando ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Ionicons name={icono} size={18} color={activo ? foreground : colors.textMuted} />
      )}
      <Text style={[styles.actionText, activo && { color: foreground }]}>{texto}</Text>
    </TouchableOpacity>
  );
}

function Dato({
  icono,
  etiqueta,
  valor,
}: {
  icono: React.ComponentProps<typeof Ionicons>['name'];
  etiqueta: string;
  valor: string;
}) {
  return (
    <View style={styles.dato}>
      <Ionicons name={icono} size={18} color={colors.neonOrange} />
      <View style={{ flex: 1 }}>
        <Text style={styles.datoLabel}>{etiqueta}</Text>
        <Text style={styles.datoValor}>{valor}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  title: { fontSize: 19, fontWeight: '800', color: colors.textPrimary },
  content: { paddingHorizontal: 16, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: colors.textMuted, textAlign: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  codigo: { color: colors.textOnSurface, fontSize: 18, fontWeight: '900', flexShrink: 1 },
  mapLoading: {
    height: 180,
    borderRadius: 20,
    backgroundColor: '#292929',
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mapInfo: {
    minHeight: 130,
    borderRadius: 20,
    backgroundColor: '#292929',
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
  mapInfoText: { color: colors.textPrimary, textAlign: 'center', fontSize: 13, lineHeight: 18 },
  mapText: { color: '#C8BDB5', fontWeight: '700' },
  permisoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 166, 35, 0.14)',
  },
  permisoText: { color: '#F8EEE2', fontSize: 12, flex: 1, lineHeight: 17 },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 17,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  metric: { flex: 1, alignItems: 'center', gap: 4 },
  metricDivider: { width: 1, height: 40, backgroundColor: colors.surfaceBorder },
  metricValue: { color: colors.textOnSurface, fontSize: 18, fontWeight: '900' },
  metricLabel: { color: colors.textMuted, fontSize: 11 },
  card: {
    padding: 15,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 13,
  },
  cobro: { color: '#744600', fontSize: 15, fontWeight: '800' },
  dato: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  datoLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  datoValor: { color: colors.textOnSurface, fontSize: 15, marginTop: 2 },
  errorBox: {
    padding: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,0,80,.12)',
  },
  error: { color: colors.neonPink },
  actions: { gap: 8 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    justifyContent: 'center',
    padding: 15,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  actionDisabled: { opacity: 0.5, borderColor: colors.surfaceBorder },
  actionText: { color: colors.textSecondary, fontWeight: '800' },
});
