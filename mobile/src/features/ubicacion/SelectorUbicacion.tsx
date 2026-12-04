/**
 * Estación Burger — Selector de ubicación del checkout
 *
 * Mapa Mapbox GL dentro de WebView, compatible con Expo Go.
 * El punto solo se confirma cuando el usuario pulsa "Confirmar ubicación".
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { Input } from '@/components/ui/Input';
import { pedidosService } from '@/features/pedidos';
import type { CandidatoDireccion, CoberturaPunto, RutaPreviaEntrega } from '@/features/pedidos';
import { mensajeCobertura, puedeConfirmarPunto } from './cobertura';
import { crearMapaHtml } from './mapboxHtml';
import { useUbicacionActual, type Coordenada } from './useUbicacionActual';

interface SelectorUbicacionProps {
  valor: Coordenada | null;
  onCambio: (coord: Coordenada) => void;
  onDescripcion?: (descripcion: string) => void;
  /** Zona de entrega que definió el administrador: se dibuja como un círculo y se valida cada punto. */
  zona?: { radioKm: number; origen: Coordenada } | null;
}

const CENTRO_INICIAL: Coordenada = { latitude: -0.9580285, longitude: -80.6384797 };

export function SelectorUbicacion({ valor, onCambio, onDescripcion, zona = null }: SelectorUbicacionProps) {
  const webViewRef = useRef<WebView<{}>>(null);
  const solicitudRutaRef = useRef(0);
  const { estado: estadoGps, error: errorGps, solicitar } = useUbicacionActual();
  const [texto, setTexto] = useState('');
  const [candidatos, setCandidatos] = useState<CandidatoDireccion[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<Coordenada | null>(valor);
  const [cargado, setCargado] = useState(false);
  const [cobertura, setCobertura] = useState<CoberturaPunto | null>(null);
  const [ruta, setRuta] = useState<RutaPreviaEntrega | null>(null);
  const [calculandoRuta, setCalculandoRuta] = useState(false);
  const [errorRuta, setErrorRuta] = useState<string | null>(null);
  const [vista3d, setVista3d] = useState(true);
  const pendienteRef = useRef<Coordenada | null>(valor);

  const actualizarPendiente = useCallback((coord: Coordenada | null) => {
    pendienteRef.current = coord;
    setPendiente(coord);
  }, []);

  useEffect(() => {
    if (valor?.latitude === pendienteRef.current?.latitude && valor?.longitude === pendienteRef.current?.longitude) return;
    solicitudRutaRef.current += 1;
    actualizarPendiente(valor);
    setRuta(null);
    setCalculandoRuta(false);
    setErrorRuta(null);
  }, [valor, actualizarPendiente]);

  const centrar = useCallback((coord: Coordenada) => {
    webViewRef.current?.injectJavaScript(
      `if (window.mapa) { window.mapa.flyTo({ center: [${coord.longitude}, ${coord.latitude}], zoom: 16, duration: 500 }); } true;`
    );
  }, []);

  const fijarPendiente = useCallback((coord: Coordenada) => {
    solicitudRutaRef.current += 1;
    actualizarPendiente(coord);
    setRuta(null);
    setCalculandoRuta(false);
    setErrorRuta(null);
    webViewRef.current?.injectJavaScript(
      `if (window.limpiarRuta) { window.limpiarRuta(); } if (window.fijarMarcador) { window.fijarMarcador(${coord.latitude}, ${coord.longitude}); } true;`
    );
  }, [actualizarPendiente]);

  const cambiarVista = useCallback((activar3d: boolean) => {
    setVista3d(activar3d);
    webViewRef.current?.injectJavaScript(
      `if (window.cambiarVista3d) { window.cambiarVista3d(${activar3d}); } true;`
    );
  }, []);

  const calcularRuta = useCallback(async () => {
    if (!pendiente || !puedeConfirmarPunto(cobertura)) return;
    const solicitud = ++solicitudRutaRef.current;
    setCalculandoRuta(true);
    setErrorRuta(null);
    try {
      const estimada = await pedidosService.previsualizarRutaEntrega(pendiente.latitude, pendiente.longitude);
      if (solicitud !== solicitudRutaRef.current) return;
      setRuta(estimada);
    } catch {
      if (solicitud !== solicitudRutaRef.current) return;
      setRuta(null);
      setErrorRuta('No se pudo calcular la ruta ahora. Puedes confirmar la ubicación y continuar.');
    } finally {
      if (solicitud === solicitudRutaRef.current) setCalculandoRuta(false);
    }
  }, [pendiente, cobertura]);

  const usarMiUbicacion = useCallback(async () => {
    const coord = await solicitar();
    if (coord) {
      fijarPendiente(coord);
      centrar(coord);
    }
  }, [solicitar, fijarPendiente, centrar]);

  const buscar = useCallback(async () => {
    const t = texto.trim();
    if (!t) return;
    setBuscando(true);
    setErrorBusqueda(null);
    try {
      const resultados = await pedidosService.geocodificar(t);
      setCandidatos(resultados);
      if (resultados.length === 0) {
        setErrorBusqueda('Sin resultados. Ajusta el marcador en el mapa manualmente.');
      }
    } catch {
      setErrorBusqueda('No se pudo buscar ahora. Ajusta el marcador en el mapa manualmente.');
    } finally {
      setBuscando(false);
    }
  }, [texto]);

  const elegirCandidato = useCallback(
    (c: CandidatoDireccion) => {
      const coord = { latitude: c.lat, longitude: c.lng };
      fijarPendiente(coord);
      centrar(coord);
      setCandidatos([]);
      setTexto(c.descripcion);
      onDescripcion?.(c.descripcion);
    },
    [fijarPendiente, centrar, onDescripcion]
  );

  // Con zona activa, cada vez que se mueve el marcador se pregunta al backend si ese punto se atiende.
  useEffect(() => {
    if (!zona || !pendiente) {
      setCobertura(null);
      return;
    }
    let cancelado = false;
    const timer = setTimeout(() => {
      pedidosService
        .evaluarCobertura(pendiente.latitude, pendiente.longitude)
        .then(c => {
          if (!cancelado) setCobertura(c);
        })
        .catch(() => {
          // Sin respuesta no se bloquea: el backend vuelve a validar al confirmar el pedido.
          if (!cancelado) setCobertura(null);
        });
    }, 250);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [zona, pendiente]);

  const mensaje = mensajeCobertura(cobertura);
  const puedeConfirmar = !!pendiente && puedeConfirmarPunto(cobertura);

  const confirmar = useCallback(() => {
    if (pendiente && puedeConfirmarPunto(cobertura)) onCambio(pendiente);
  }, [pendiente, cobertura, onCambio]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (texto.trim().length >= 3) void buscar();
    }, 450);
    return () => clearTimeout(timer);
  }, [texto, buscar]);

  const token =
    Constants.expoConfig?.extra?.mapboxToken ??
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN ??
    '';

  const html = crearMapaHtml({
    token,
    initial: valor ?? CENTRO_INICIAL,
    zona: zona ? { lat: zona.origen.latitude, lng: zona.origen.longitude, radio: zona.radioKm * 1000 } : null,
    tieneValor: valor != null,
  });

  useEffect(() => {
    if (!ruta || !pendiente || !cargado) return;
    webViewRef.current?.injectJavaScript(
      `if (window.dibujarRuta) { window.dibujarRuta(${JSON.stringify(ruta.geometria)}, ${ruta.origenLat}, ${ruta.origenLng}, ${pendiente.longitude}, ${pendiente.latitude}); } true;`
    );
  }, [ruta, pendiente, cargado]);
  const onMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type: string; lat?: number; lng?: number };
      if (data.type === 'select') {
        if (data.lat == null || data.lng == null) return;
        solicitudRutaRef.current += 1;
        actualizarPendiente({ latitude: data.lat, longitude: data.lng });
        setRuta(null);
        setCalculandoRuta(false);
        setErrorRuta(null);
      } else if (data.type === 'loaded') {
        setCargado(true);
      } else if (data.type === 'map-error') {
        setCargado(true);
        setErrorBusqueda('No se pudo cargar el mapa. Verifica la conexión y el token de Mapbox.');
      }
    } catch {
      // Ignorar mensajes malformados.
    }
  };

  return (
    <View>
      <View style={styles.buscadorRow}>
        <View style={styles.buscadorInput}>
          <Input
            placeholder="Buscar dirección o lugar..."
            value={texto}
            onChangeText={setTexto}
            icon="search-outline"
            onSubmitEditing={buscar}
            returnKeyType="search"
            compact
            autoCorrect={false}
          />
        </View>
        <TouchableOpacity
          style={styles.buscarBtn}
          onPress={buscar}
          disabled={buscando || texto.trim().length === 0}
          accessibilityLabel="Buscar dirección"
        >
          {buscando ? (
            <ActivityIndicator size="small" color={colors.background} />
          ) : (
            <Ionicons name="search" size={20} color={colors.background} />
          )}
        </TouchableOpacity>
      </View>

      {candidatos.length > 0 && (
        <View style={styles.candidatos}>
          {candidatos.map((c, i) => (
            <TouchableOpacity
              key={`${c.lat},${c.lng},${i}`}
              style={styles.candidato}
              onPress={() => elegirCandidato(c)}
              accessibilityLabel={`Elegir ${c.descripcion}`}
            >
              <Ionicons name="location-outline" size={16} color={colors.neonOrange} />
              <Text style={styles.candidatoText} numberOfLines={2}>
                {c.descripcion}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {errorBusqueda && <Text style={styles.aviso}>{errorBusqueda}</Text>}

      <View style={styles.mapaContenedor}>
        <WebView<{}>
          ref={webViewRef}
          source={{ html }}
          style={styles.mapa}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          mixedContentMode="always"
          scrollEnabled={false}
          nestedScrollEnabled
          overScrollMode="never"
          onMessage={onMessage}
          onError={() => {
            setCargado(true);
            setErrorBusqueda('No se pudo cargar el mapa. Verifica la conexión y el token de Mapbox.');
          }}
        />
        {!cargado && (
          <View pointerEvents="none" style={styles.mapaCargando}>
            <ActivityIndicator size="small" color={colors.neonOrange} />
            <Text style={styles.mapaCargandoText}>Cargando mapa…</Text>
          </View>
        )}
        <View style={styles.controlesMapa}>
          <TouchableOpacity
            style={styles.controlMapa}
            disabled={!cargado}
            onPress={() => webViewRef.current?.injectJavaScript('if(window.centrarMapa){window.centrarMapa()} true;')}
            accessibilityLabel="Centrar mapa en la dirección"
          >
            <Ionicons name="navigate-outline" size={18} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.selectorVista}>
            {[false, true].map(es3d => (
              <TouchableOpacity
                key={es3d ? '3d' : '2d'}
                disabled={!cargado}
                onPress={() => cambiarVista(es3d)}
                style={[styles.selectorVistaOpcion, vista3d === es3d && styles.selectorVistaActiva]}
                accessibilityState={{ selected: vista3d === es3d }}
              >
                <Text style={[styles.selectorVistaTexto, vista3d === es3d && styles.selectorVistaTextoActivo]}>
                  {es3d ? '3D' : '2D'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        {ruta && (
          <View pointerEvents="none" style={styles.resumenRutaMapa}>
            <View style={styles.puntoRuta} />
            <Text style={styles.resumenRutaTexto}>Ruta de entrega</Text>
            <Text style={styles.resumenRutaValor}>{formatearDistancia(ruta.distanciaM)}</Text>
          </View>
        )}
      </View>

      <TouchableOpacity
        style={[styles.rutaBtn, (!pendiente || !puedeConfirmar || calculandoRuta) && styles.rutaBtnDisabled]}
        onPress={calcularRuta}
        disabled={!pendiente || !puedeConfirmar || calculandoRuta}
        accessibilityLabel="Calcular ruta estimada desde el restaurante"
      >
        {calculandoRuta ? (
          <ActivityIndicator size="small" color={colors.neonOrange} />
        ) : (
          <Ionicons name="trail-sign-outline" size={18} color={colors.neonOrange} />
        )}
        <Text style={styles.rutaBtnTexto}>
          {calculandoRuta ? 'Calculando ruta…' : 'Ver ruta desde el restaurante'}
        </Text>
        {!calculandoRuta && <Ionicons name="arrow-forward" size={16} color={colors.neonOrange} />}
      </TouchableOpacity>
      {ruta && (
        <View style={styles.rutaDetalle}>
          <View style={styles.rutaDetalleDato}>
            <Ionicons name="time-outline" size={16} color={colors.neonOrange} />
            <Text style={styles.rutaDetalleTexto}>{formatearDuracion(ruta.duracionS)} estimados</Text>
          </View>
          <View style={styles.rutaDetalleDato}>
            <Ionicons name="navigate-outline" size={16} color={colors.neonOrange} />
            <Text style={styles.rutaDetalleTexto}>{formatearDistancia(ruta.distanciaM)} por calles</Text>
          </View>
        </View>
      )}
      {errorRuta && <Text style={styles.aviso}>{errorRuta}</Text>}

      <TouchableOpacity
        style={styles.gpsBtn}
        onPress={usarMiUbicacion}
        disabled={estadoGps === 'cargando'}
        accessibilityLabel="Usar mi ubicación actual"
      >
        {estadoGps === 'cargando' ? (
          <ActivityIndicator size="small" color={colors.neonOrange} />
        ) : (
          <Ionicons name="navigate" size={18} color={colors.neonOrange} />
        )}
        <Text style={styles.gpsText}>Usar mi ubicación actual</Text>
      </TouchableOpacity>

      {estadoGps === 'denegado' && (
        <Text style={styles.aviso}>
          {errorGps ?? 'Permiso de ubicación denegado. Puedes ajustar el marcador en el mapa manualmente.'}
        </Text>
      )}

      {mensaje && (
        <Text
          style={[styles.cobertura, mensaje.tipo === 'fuera' && styles.coberturaFuera]}
          accessibilityLiveRegion="polite"
        >
          {mensaje.texto}
        </Text>
      )}

      {pendiente && (
        <Text style={styles.coords}>
          Punto fijado: {pendiente.latitude.toFixed(5)}, {pendiente.longitude.toFixed(5)}
        </Text>
      )}

      <TouchableOpacity
        style={[styles.confirmarBtn, !puedeConfirmar && styles.confirmarBtnDisabled]}
        onPress={confirmar}
        disabled={!puedeConfirmar}
        accessibilityLabel="Confirmar ubicación"
      >
        <Text style={styles.confirmarText}>Confirmar ubicación</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  buscadorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  buscadorInput: { flex: 1 },
  buscarBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.neonOrange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  candidatos: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    marginBottom: 10,
    overflow: 'hidden',
  },
  candidato: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  candidatoText: { flex: 1, color: colors.textPrimary, fontSize: 13 },
  mapaContenedor: {
    height: 248,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#514b44',
    backgroundColor: '#202022',
    marginBottom: 10,
  },
  mapa: { flex: 1, backgroundColor: '#202022' },
  mapaCargando: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#202022' },
  mapaCargandoText: { color: colors.textPrimary, fontSize: 12, fontWeight: '600' },
  controlesMapa: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  controlMapa: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(29,28,27,.92)', borderWidth: 1, borderColor: 'rgba(248,238,226,.18)' },
  selectorVista: { flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: 'rgba(29,28,27,.92)', borderWidth: 1, borderColor: 'rgba(248,238,226,.18)' },
  selectorVistaOpcion: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 11, minWidth: 40, alignItems: 'center' },
  selectorVistaActiva: { backgroundColor: colors.neonOrange },
  selectorVistaTexto: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  selectorVistaTextoActivo: { color: colors.background },
  resumenRutaMapa: { position: 'absolute', left: 10, right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 14, backgroundColor: 'rgba(29,28,27,.94)', borderWidth: 1, borderColor: 'rgba(248,238,226,.16)' },
  puntoRuta: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.neonOrange },
  resumenRutaTexto: { flex: 1, color: colors.surface, fontSize: 13, fontWeight: '600' },
  resumenRutaValor: { color: colors.neonOrange, fontSize: 13, fontWeight: '800' },
  rutaBtn: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 12, marginBottom: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.neonOrange, backgroundColor: colors.surface },
  rutaBtnDisabled: { opacity: 0.5 },
  rutaBtnTexto: { color: colors.neonOrange, fontSize: 13, fontWeight: '700', flex: 1, textAlign: 'center' },
  rutaDetalle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 },
  rutaDetalleDato: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rutaDetalleTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.neonOrange,
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  gpsText: { color: colors.neonOrange, fontSize: 14, fontWeight: '700' },
  aviso: { color: colors.textSecondary, fontSize: 12, marginTop: 8 },
  coords: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
  cobertura: { color: colors.success, fontSize: 13, fontWeight: '700', marginTop: 8 },
  coberturaFuera: { color: colors.error },
  confirmarBtn: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: colors.neonOrange,
  },
  confirmarBtnDisabled: { opacity: 0.5 },
  confirmarText: { color: colors.background, fontWeight: '800', fontSize: 14 },
});

function formatearDistancia(metros: number): string {
  return metros >= 1000 ? `${(metros / 1000).toFixed(1).replace('.', ',')} km` : `${metros} m`;
}

function formatearDuracion(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
}
