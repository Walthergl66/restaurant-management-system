import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme/colors';
import { estiloEstadoParada, estiloEstadoRecorrido, estiloFaseConfirmacion } from '../estados';
import { useRecorridoActivo, type EstadoParadaUi } from '../useRecorridoActivo';
import { useUbicacion } from '../useUbicacion';
import { dinero } from '../efectivo';
import type { ParadaResumen } from '../types';
import MapaRuta, { type ParadaMapa } from './MapaRuta';
import PinEntregaModal from './PinEntregaModal';
import EstadoBadge from './EstadoBadge';

/**
 * Pantalla de un recorrido EN CURSO (FASE 9): mapa con la ruta + marcadores
 * numerados de cada parada (lat/lng del backend) + restaurante (origen) +
 * ubicación del repartidor; lista de paradas destacando la siguiente pendiente;
 * confirmación parada-por-parada (idempotente), incidencias, recálculo manual
 * y finalización solo con todo resuelto. Entregar pide el PIN del cliente; sin conexión
 * se avisa en un banner (el PIN se verifica en el servidor, ver useRecorridoActivo).
 */
export default function RecorridoActivoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const recorridoId = Number(id);

  const {
    recorrido,
    cargando,
    error,
    sinConexion,
    estadoPorParada,
    accion,
    accionError,
    geometriaRecalculada,
    todasResueltas,
    montoPorAsignacion,
    refrescar,
    marcarEntregada,
    registrarIncidencia,
    recalcular,
    finalizar,
    limpiarError,
  } = useRecorridoActivo(recorridoId);

  const { ubicacion, permiso } = useUbicacion();

  const [incidenciaParada, setIncidenciaParada] = useState<number | null>(null);
  const [motivo, setMotivo] = useState('');
  const [pinParada, setPinParada] = useState<number | null>(null);

  const abrirPin = (paradaId: number) => {
    limpiarError();
    setPinParada(paradaId);
  };

  const confirmarPin = async (pin: string) => {
    if (pinParada == null) return;
    const ok = await marcarEntregada(pinParada, pin);
    if (ok) setPinParada(null);
  };

  const paradas = useMemo(() => recorrido?.paradas ?? [], [recorrido]);
  const paradaDelPin = paradas.find((p) => p.paradaId === pinParada);
  const montoDeParada = paradaDelPin ? montoPorAsignacion[paradaDelPin.asignacionId] ?? null : null;

  // Siguiente pendiente: la de menor orden aún sin resolver (se destaca).
  const siguientePendienteId = useMemo(() => {
    const pendientes = paradas
      .filter((p) => p.estado === 'PENDIENTE')
      .sort((a, b) => a.orden - b.orden);
    return pendientes.length > 0 ? pendientes[0].paradaId : null;
  }, [paradas]);

  // Marcadores del mapa solo para paradas con coordenadas fiables.
  const paradasMapa = useMemo<ParadaMapa[]>(
    () =>
      paradas
        .filter((p): p is ParadaResumen & { lat: number; lng: number } => p.lat != null && p.lng != null)
        .map((p) => ({
          orden: p.orden,
          latitude: p.lat,
          longitude: p.lng,
          codigo: p.codigo,
          resuelta: p.estado !== 'PENDIENTE',
        })),
    [paradas]
  );

  const origen = useMemo(
    () =>
      recorrido?.origenLat != null && recorrido?.origenLng != null
        ? { latitude: recorrido.origenLat, longitude: recorrido.origenLng }
        : null,
    [recorrido]
  );

  const geometria = geometriaRecalculada ?? '';
  const gpsDenegado = permiso === 'denegado';

  const onRecalcular = () => {
    if (!ubicacion) return;
    void recalcular(ubicacion.latitude, ubicacion.longitude);
  };

  const onFinalizar = async () => {
    const ok = await finalizar();
    if (ok) {
      router.back();
    }
  };

  const abrirIncidencia = (paradaId: number) => {
    setIncidenciaParada(paradaId);
    setMotivo('');
  };

  const confirmarIncidencia = async () => {
    if (incidenciaParada == null || motivo.trim().length === 0) return;
    const paradaId = incidenciaParada;
    setIncidenciaParada(null);
    await registrarIncidencia(paradaId, motivo.trim());
    setMotivo('');
  };

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <TouchableOpacity
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Volver"
        hitSlop={10}
      >
        <Ionicons name="chevron-back" size={26} color={colors.neonOrange} />
      </TouchableOpacity>
      <View style={styles.headerTextos}>
        <Text style={styles.title}>Recorrido en curso</Text>
        {recorrido && (
          <Text style={styles.subtitle}>
            {recorrido.tipo === 'MULTIPLE' ? 'Multientrega' : 'Entrega individual'}
          </Text>
        )}
      </View>
      {recorrido && (
        <EstadoBadge
          etiqueta={estiloEstadoRecorrido(recorrido.estado).etiqueta}
          color={estiloEstadoRecorrido(recorrido.estado).color}
        />
      )}
    </View>
  );

  if (cargando) {
    return (
      <View style={styles.screen}>
        {header}
        <View style={styles.center}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      </View>
    );
  }

  const resueltas = paradas.filter((p) => p.estado !== 'PENDIENTE').length;

  return (
    <View style={styles.screen}>
      {header}

      {sinConexion && (
        <View style={styles.bannerOffline} accessibilityLiveRegion="polite">
          <Ionicons name="cloud-offline-outline" size={16} color="#000" />
          <Text style={styles.bannerOfflineText}>
            Sin conexión. Para entregar necesitas señal: se verifica el PIN del cliente.
          </Text>
          <TouchableOpacity
            onPress={() => void refrescar()}
            accessibilityRole="button"
            accessibilityLabel="Reintentar conexión"
          >
            <Ionicons name="refresh" size={16} color="#000" />
          </TouchableOpacity>
        </View>
      )}

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}>
        {error && !recorrido && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void refrescar()} style={styles.retry}>
              <Text style={styles.retryText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        )}

        {recorrido && (
          <>
            <View style={styles.mapHeading}>
              <View style={styles.mapHeadingIcon}>
                <Ionicons name="navigate-outline" size={19} color={colors.neonOrange} />
              </View>
              <View style={styles.mapHeadingCopy}>
                <Text style={styles.mapTitle}>Ruta de entrega</Text>
                <Text style={styles.mapSubtitle}>
                  {recorrido.tipo === 'MULTIPLE' ? 'Varias paradas · sigue el orden sugerido' : 'Tu siguiente destino'}
                </Text>
              </View>
            </View>
            <MapaRuta
              geometria={geometria}
              ubicacionRepartidor={ubicacion}
              paradas={paradasMapa}
              origen={origen}
            />

            <View style={styles.routeSummary}>
              <View style={styles.summaryTop}>
                <View>
                  <Text style={styles.summaryEyebrow}>PROGRESO DEL RECORRIDO</Text>
                  <Text style={styles.summaryTitle}>{resueltas} de {paradas.length} paradas completadas</Text>
                </View>
                <View style={styles.summaryCount}>
                  <Text style={styles.summaryCountText}>{resueltas}/{paradas.length}</Text>
                </View>
              </View>
              <View
                style={styles.progressTrack}
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: 100, now: paradas.length ? Math.round((resueltas / paradas.length) * 100) : 0 }}
              >
                <View style={[styles.progressFill, { width: `${paradas.length ? (resueltas / paradas.length) * 100 : 0}%` }]} />
              </View>
              {(recorrido.duracionTotalS != null || recorrido.distanciaTotalM != null) && (
                <View style={styles.routeMetaRow}>
                  {recorrido.duracionTotalS != null && (
                    <View style={styles.routeMetric}>
                      <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
                      <Text style={styles.routeMetricText}>{Math.max(1, Math.round(recorrido.duracionTotalS / 60))} min estimados</Text>
                    </View>
                  )}
                  {recorrido.distanciaTotalM != null && (
                    <View style={styles.routeMetric}>
                      <Ionicons name="navigate-outline" size={15} color={colors.textSecondary} />
                      <Text style={styles.routeMetricText}>{(recorrido.distanciaTotalM / 1000).toFixed(1)} km</Text>
                    </View>
                  )}
                </View>
              )}
              <TouchableOpacity
                style={[styles.recalcularButton, (!ubicacion || accion === 'recalcular') && styles.botonOff]}
                onPress={onRecalcular}
                disabled={!ubicacion || accion !== null}
                accessibilityRole="button"
                accessibilityLabel="Recalcular ruta desde mi ubicación"
              >
                {accion === 'recalcular' ? (
                  <ActivityIndicator color={colors.neonOrange} />
                ) : (
                  <>
                    <Ionicons name="locate-outline" size={17} color={colors.neonOrange} />
                    <Text style={styles.recalcularText}>Actualizar desde mi ubicación</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {gpsDenegado && (
              <Text style={styles.ayuda}>
                Activa el permiso de ubicación para actualizar la ruta desde tu posición.
              </Text>
            )}

            <View style={styles.section}>
              <View style={styles.headerRow}>
                <Text style={styles.sectionLabel}>TUS PARADAS</Text>
                <Text style={styles.contador}>{paradas.length - resueltas} pendientes</Text>
              </View>
              {paradas
                .slice()
                .sort((a, b) => a.orden - b.orden)
                .map((parada) => (
                  <ParadaItem
                    key={parada.paradaId}
                    parada={parada}
                    montoACobrar={montoPorAsignacion[parada.asignacionId] ?? null}
                    esSiguiente={parada.paradaId === siguientePendienteId}
                    estadoUi={estadoPorParada[parada.paradaId] ?? 'idle'}
                    onEntregar={() => abrirPin(parada.paradaId)}
                    onIncidencia={() => abrirIncidencia(parada.paradaId)}
                  />
                ))}
            </View>

            {/* Las acciones de entrega se mantienen dentro de cada parada para
                que el PIN y las incidencias sigan vinculados al pedido correcto. */}
            {accionError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{accionError}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.boton, (!todasResueltas || accion === 'finalizar') && styles.botonOff]}
              onPress={() => void onFinalizar()}
              disabled={!todasResueltas || accion !== null}
              accessibilityRole="button"
              accessibilityLabel="Finalizar recorrido"
            >
              {accion === 'finalizar' ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={styles.botonText}>Finalizar recorrido</Text>
              )}
            </TouchableOpacity>
            {!todasResueltas && (
              <Text style={styles.ayuda}>
                Resuelve todas las paradas (entregadas o con incidencia) para finalizar.
              </Text>
            )}
          </>
        )}
      </ScrollView>

      {/* Modal de incidencia: motivo obligatorio. */}
      <Modal
        visible={incidenciaParada != null}
        transparent
        animationType="fade"
        onRequestClose={() => setIncidenciaParada(null)}
      >
        <KeyboardAvoidingView style={styles.modalFondo} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={styles.modalContenido}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
          >
            <View style={styles.modalCaja}>
              <Text style={styles.modalTitulo}>Registrar incidencia</Text>
              <Text style={styles.modalSub}>Indica el motivo por el que no se pudo entregar.</Text>
              <TextInput
                style={styles.input}
                value={motivo}
                onChangeText={setMotivo}
                placeholder="Ej. cliente ausente, dirección incorrecta…"
                placeholderTextColor={colors.textMuted}
                multiline
                accessibilityLabel="Motivo de la incidencia"
              />
              <View style={styles.modalBotones}>
                <TouchableOpacity
                  style={[styles.botonSec, styles.modalBoton]}
                  onPress={() => setIncidenciaParada(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar"
                >
                  <Text style={styles.botonSecText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.boton, styles.modalBoton, motivo.trim().length === 0 && styles.botonOff]}
                  onPress={() => void confirmarIncidencia()}
                  disabled={motivo.trim().length === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Guardar incidencia"
                >
                  <Text style={styles.botonText}>Guardar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <PinEntregaModal
        visible={pinParada != null}
        cargando={pinParada != null && estadoPorParada[pinParada] === 'enviando'}
        error={accionError}
        onConfirmar={(pin) => void confirmarPin(pin)}
        onCerrar={() => setPinParada(null)}
        montoACobrar={montoDeParada}
      />
    </View>
  );
}

interface ParadaItemProps {
  parada: ParadaResumen;
  montoACobrar: number | null;
  esSiguiente: boolean;
  estadoUi: EstadoParadaUi;
  onEntregar: () => void;
  onIncidencia: () => void;
}

function ParadaItem({ parada, montoACobrar, esSiguiente, estadoUi, onEntregar, onIncidencia }: ParadaItemProps) {
  const estilo = estiloEstadoParada(parada.estado);
  const resuelta = parada.estado !== 'PENDIENTE';
  const enviando = estadoUi === 'enviando';

  return (
    <View
      style={[
        styles.parada,
        resuelta && styles.paradaResuelta,
        esSiguiente && styles.paradaSiguiente,
      ]}
    >
      <View style={styles.paradaFila}>
        <View style={[styles.paradaNum, resuelta && styles.paradaNumResuelta]}>
          <Text style={styles.paradaNumText}>{parada.orden + 1}</Text>
        </View>
        <View style={styles.itemTextos}>
          <Text style={styles.itemCodigo}>{parada.codigo ?? 'Pedido'}</Text>
          <Text style={styles.itemDireccion} numberOfLines={2}>
            {parada.direccion ?? 'Dirección no disponible'}
          </Text>
        </View>
        <EstadoBadge etiqueta={estilo.etiqueta} color={estilo.color} />
      </View>

      {esSiguiente && !resuelta && (
        <Text style={styles.proximaNota}>SIGUIENTE ENTREGA</Text>
      )}
      {montoACobrar != null && !resuelta && (
        <View style={styles.cobroRow}>
          <Ionicons name="cash-outline" size={17} color="#805000" />
          <Text style={styles.cobroText}>Cobrar {dinero(montoACobrar)} al entregar</Text>
        </View>
      )}

      {/* Doble confirmación: tras entregar, la parada queda a la espera de que
          el cliente confirme. No bloquea al repartidor (puede seguir/finalizar). */}
      {parada.estado === 'ENTREGADA' && (
        <View style={styles.faseConfirmacion}>
          <EstadoBadge
            etiqueta={estiloFaseConfirmacion(parada.faseConfirmacion).etiqueta}
            color={estiloFaseConfirmacion(parada.faseConfirmacion).color}
          />
        </View>
      )}

      {!resuelta && (
        <View style={styles.paradaBotones}>
          <TouchableOpacity
            style={[styles.boton, styles.paradaBoton, enviando && styles.botonOff]}
            onPress={onEntregar}
            disabled={enviando}
            accessibilityRole="button"
            accessibilityLabel={`Ingresar PIN para entregar el pedido ${parada.codigo ?? ''}`}
          >
            {enviando ? (
              <ActivityIndicator color="#000" />
            ) : (
              <Text style={styles.botonText}>Entregar con PIN</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.botonSec, styles.paradaBoton, enviando && styles.botonOff]}
            onPress={onIncidencia}
            disabled={enviando}
            accessibilityRole="button"
            accessibilityLabel={`Registrar incidencia del pedido ${parada.codigo ?? ''}`}
          >
            <Text style={styles.botonSecText}>Incidencia</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 17,
    paddingBottom: 10,
  },
  headerTextos: { flex: 1 },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  subtitle: { color: '#C8BDB5', marginTop: 3, fontSize: 12 },
  content: { paddingHorizontal: 16, gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  mapHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 2 },
  mapHeadingIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  mapHeadingCopy: { flex: 1, gap: 2 },
  mapTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '800' },
  mapSubtitle: { color: '#C8BDB5', fontSize: 12 },
  bannerOffline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.warning,
  },
  bannerOfflineText: { flex: 1, color: '#000', fontWeight: '700', fontSize: 12 },
  section: { gap: 9 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  sectionLabel: { color: '#D5C8BE', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  contador: { color: colors.neonOrange, fontSize: 12, fontWeight: '800' },
  ayuda: { color: '#C8BDB5', fontSize: 12, lineHeight: 18 },
  routeSummary: { padding: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, gap: 11 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  summaryEyebrow: { color: colors.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  summaryTitle: { color: colors.textOnSurface, fontSize: 14, fontWeight: '800', marginTop: 3 },
  summaryCount: { minWidth: 44, height: 36, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrangeAlpha },
  summaryCountText: { color: '#805000', fontSize: 13, fontWeight: '900' },
  progressTrack: { height: 7, overflow: 'hidden', borderRadius: 4, backgroundColor: colors.surfaceLight },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: colors.neonOrange },
  routeMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  routeMetric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  routeMetricText: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  recalcularButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 11, borderWidth: 1, borderColor: colors.surfaceBorder, backgroundColor: colors.surfaceLight },
  recalcularText: { color: '#805000', fontSize: 12, fontWeight: '800' },
  itemTextos: { flex: 1 },
  itemCodigo: { color: colors.textOnSurface, fontWeight: '800', fontSize: 14 },
  itemDireccion: { color: colors.textSecondary, fontSize: 12, marginTop: 3, lineHeight: 17 },
  parada: { padding: 13, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, gap: 9 },
  paradaResuelta: { opacity: 0.72 },
  paradaSiguiente: { borderColor: colors.neonOrange, borderWidth: 1.5 },
  paradaFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paradaNum: { width: 31, height: 31, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrange },
  paradaNumResuelta: { backgroundColor: colors.success },
  paradaNumText: { color: '#000', fontWeight: '900' },
  proximaNota: { color: '#805000', fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  cobroRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 11, backgroundColor: colors.neonOrangeAlpha },
  cobroText: { color: '#744600', fontSize: 12, fontWeight: '800' },
  faseConfirmacion: { marginTop: 1, alignSelf: 'flex-start' },
  paradaBotones: { flexDirection: 'row', gap: 8 },
  paradaBoton: { flex: 1 },
  boton: { paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neonOrange },
  botonText: { color: '#000', fontWeight: '900', fontSize: 13 },
  botonSec: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surfaceLight, borderWidth: 1, borderColor: colors.surfaceBorder },
  botonSecText: { color: '#59483A', fontWeight: '800', fontSize: 13 },
  botonOff: { opacity: 0.5 },
  errorBox: { padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,0,80,.12)', gap: 10 },
  errorText: { color: colors.neonPink },
  retry: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.neonPink },
  retryText: { color: '#000', fontWeight: '800' },
  modalFondo: { flex: 1, backgroundColor: colors.overlay },
  modalContenido: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  modalCaja: { width: '100%', borderRadius: 18, padding: 20, gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder },
  modalTitulo: { color: colors.textOnSurface, fontWeight: '800', fontSize: 17 },
  modalSub: { color: colors.textSecondary, fontSize: 13 },
  input: { minHeight: 72, borderRadius: 12, padding: 12, color: colors.textPrimary, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.surfaceBorder, textAlignVertical: 'top' },
  modalBotones: { flexDirection: 'row', gap: 10 },
  modalBoton: { flex: 1 },
});
