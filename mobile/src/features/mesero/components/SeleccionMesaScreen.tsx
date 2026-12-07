import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PerfilSheet, useAuth, puedeAtenderMesas } from '@/features/auth';
import { useSondeo } from '@/shared/hooks/useSondeo';
import { colors } from '@/theme/colors';
import { meseroService } from '../api';
import { agruparMesasPorZona } from '../zonas';
import type { MesaMesero } from '../types';
import { MesaGrid } from './MesaGrid';
import { SelectorZonas } from './SelectorZonas';

const INTERVALO_SONDEO_MS = 30_000;

/** Paso 1 del mesero: elegir la mesa, agrupadas por zona, con las ocupadas marcadas. */
export default function SeleccionMesaScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { usuario } = useAuth();
  const [perfilVisible, setPerfilVisible] = useState(false);
  const [mesas, setMesas] = useState<MesaMesero[]>([]);
  const [zona, setZona] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autorizado = puedeAtenderMesas(usuario);

  const cargar = useCallback(async () => {
    if (!autorizado) return;
    try {
      setMesas(await meseroService.listarMesasHabilitadas());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las mesas');
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [autorizado]);

  useSondeo(cargar, INTERVALO_SONDEO_MS);

  const zonas = useMemo(() => agruparMesasPorZona(mesas), [mesas]);
  const zonaActiva = zonas.find(z => z.zona === zona) ?? zonas[0];
  const resumen = useMemo(() => {
    const lista = zonaActiva?.mesas ?? [];
    return {
      libres: lista.filter(mesa => mesa.estado === 'LIBRE').length,
      ocupadas: lista.filter(mesa => mesa.estado === 'OCUPADA').length,
      reservadas: lista.filter(mesa => mesa.estado === 'RESERVADA').length,
      total: lista.length,
    };
  }, [zonaActiva]);

  const abrirMesa = (mesa: MesaMesero) => router.push(`/(waiter)/mesa/${mesa.id}?numero=${mesa.numero}`);

  if (!autorizado) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>No tienes permisos de mesero.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <View style={styles.logoViewport}>
          <Image
            source={require('../../../../assets/estacion-burger-identidad.png')}
            style={styles.logo}
            resizeMode="stretch"
            accessibilityLabel="Estación Burger"
          />
        </View>
        <View style={styles.divisorHeader} />
        <View style={styles.saludo}>
          <Text style={styles.saludoTitulo}>Hola, equipo</Text>
          <Text style={styles.saludoSubtitulo}>Resumen del turno</Text>
        </View>
        <TouchableOpacity
          onPress={() => setPerfilVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          style={styles.botonPerfil}
        >
          <Ionicons name="person-circle-outline" size={29} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {cargando ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refrescando}
              onRefresh={() => {
                setRefrescando(true);
                void cargar();
              }}
              tintColor={colors.neonOrange}
            />
          }
        >
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.error}>{error}</Text>
              <TouchableOpacity onPress={() => void cargar()}>
                <Text style={styles.retry}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          )}

          {zonaActiva && (
            <View style={styles.resumenCard}>
              <View style={styles.resumenEncabezado}>
                <Text style={styles.resumenTitulo}>{zonaActiva.zona}</Text>
                <Text style={styles.totalMesas}>{resumen.total} {resumen.total === 1 ? 'mesa' : 'mesas'}</Text>
              </View>
              <View style={styles.estadisticas}>
                <EstadoResumen cantidad={resumen.libres} etiqueta="Libres" color="#398348" />
                <View style={styles.divisorEstadistica} />
                <EstadoResumen cantidad={resumen.ocupadas} etiqueta="Ocupadas" color="#A45A00" />
                <View style={styles.divisorEstadistica} />
                <EstadoResumen cantidad={resumen.reservadas} etiqueta="Reservadas" color={colors.neonPink} />
              </View>
            </View>
          )}

          {zonas.length > 0 && (
            <SelectorZonas zonas={zonas} seleccionada={zonaActiva?.zona ?? null} onSelect={setZona} />
          )}

          {zonaActiva ? (
            <MesaGrid mesas={zonaActiva.mesas} onSeleccionar={abrirMesa} />
          ) : (
            !error && (
              <View style={styles.vacioCard}>
                <Ionicons name="restaurant-outline" size={28} color={colors.neonOrange} />
                <Text style={styles.empty}>No hay mesas habilitadas. Pídele al administrador que cree o habilite mesas.</Text>
              </View>
            )
          )}
        </ScrollView>
      )}

      <PerfilSheet visible={perfilVisible} onClose={() => setPerfilVisible(false)} />
    </View>
  );
}

function EstadoResumen({ cantidad, etiqueta, color }: { cantidad: number; etiqueta: string; color: string }) {
  return (
    <View style={styles.estadoResumen}>
      <Text style={[styles.cantidadEstado, { color }]}>{cantidad}</Text>
      <Text style={styles.etiquetaEstado}>{etiqueta}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.waiterBackground },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.waiterBackground },
  header: { minHeight: 80, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 12 },
  logoViewport: { width: 76, height: 76, overflow: 'hidden', position: 'relative' },
  logo: { position: 'absolute', width: 110, height: 111, left: -18, top: -7 },
  divisorHeader: { width: 1, height: 40, backgroundColor: 'rgba(248, 238, 226, 0.35)' },
  saludo: { flex: 1, minWidth: 0, gap: 3 },
  saludoTitulo: { color: colors.textPrimary, fontSize: 18, fontWeight: '800' },
  saludoSubtitulo: { color: '#C3B9AF', fontSize: 13 },
  botonPerfil: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.24)',
    backgroundColor: 'rgba(248, 238, 226, 0.06)',
  },
  resumenCard: { marginHorizontal: 16, marginTop: 8, marginBottom: 4, padding: 14, borderRadius: 18, backgroundColor: colors.surface },
  resumenEncabezado: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  resumenTitulo: { color: colors.textOnSurface, fontSize: 15, fontWeight: '800' },
  totalMesas: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  estadisticas: { flexDirection: 'row', alignItems: 'center' },
  estadoResumen: { flex: 1, alignItems: 'center', gap: 2 },
  cantidadEstado: { fontSize: 19, fontWeight: '900' },
  etiquetaEstado: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  divisorEstadistica: { width: 1, height: 32, backgroundColor: colors.surfaceBorder },
  empty: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingTop: 12 },
  vacioCard: { alignItems: 'center', marginHorizontal: 16, marginTop: 8, padding: 24, borderRadius: 18, backgroundColor: colors.surface },
  errorBox: {
    margin: 20,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    gap: 8,
  },
  error: { color: colors.error, fontSize: 14 },
  retry: { color: colors.neonOrange, fontSize: 14, fontWeight: '700' },
});
