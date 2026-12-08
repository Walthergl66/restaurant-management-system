import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { mostrarDialogo } from '@/components/ui/dialogo';
import { ChipTabs } from '@/components/ChipTabs';
import { puedeDespachar, useAuth } from '@/features/auth';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { OperacionHeader } from '@/components/ui/OperacionHeader';
import { useSondeo } from '@/shared/hooks/useSondeo';
import { colors } from '@/theme/colors';
import { mostradorService } from '../api';
import type { OrigenMostrador, PedidoMostrador } from '../types';

const INTERVALO_SONDEO_MS = 15_000;

interface PedidosListosScreenProps {
  /** El mesero ve también los pedidos de sus mesas; la cocina, solo los de retiro. */
  incluirSalon: boolean;
}

/** Pedidos que ya están listos: se entregan a la mesa (salón) o al cliente (retiro en el local). */
export default function PedidosListosScreen({ incluirSalon }: PedidosListosScreenProps) {
  const insets = useSafeAreaInsets();
  const { usuario } = useAuth();
  // Cocina y mesero (con el permiso) también ven los domicilios para enviarlos a entrega.
  const incluirDomicilio = puedeDespachar(usuario);
  const [pedidos, setPedidos] = useState<PedidoMostrador[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState<Set<string>>(new Set());
  const [filtro, setFiltro] = useState<OrigenMostrador | null>(null);

  const cargar = useCallback(async () => {
    try {
      const resultado = await mostradorService.cargar({ incluirSalon, incluirDomicilio });
      setPedidos(resultado.pedidos);
      setAvisos(resultado.avisos);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los pedidos');
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [incluirSalon, incluirDomicilio]);

  const conteos = useMemo(() => ({
    SALON: pedidos.filter(pedido => pedido.origen === 'SALON').length,
    RETIRO: pedidos.filter(pedido => pedido.origen === 'RETIRO').length,
    DOMICILIO: pedidos.filter(pedido => pedido.origen === 'DOMICILIO').length,
  }), [pedidos]);
  const pedidosVisibles = useMemo(
    () => filtro ? pedidos.filter(pedido => pedido.origen === filtro) : pedidos,
    [filtro, pedidos],
  );

  useSondeo(cargar, INTERVALO_SONDEO_MS);

  const confirmarDespacho = (pedido: PedidoMostrador) => {
    mostrarDialogo('Enviar para entrega', `¿Enviar el pedido ${pedido.codigo} para entrega a domicilio? Los repartidores ya pueden tomarlo desde que está listo.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sí, enviar', onPress: () => void despachar(pedido) },
    ]);
  };

  const despachar = async (pedido: PedidoMostrador) => {
    setEnCurso(actual => new Set(actual).add(pedido.codigo));
    try {
      await mostradorService.despachar(pedido);
      await cargar();
    } catch (e) {
      mostrarDialogo('No se pudo enviar el pedido', e instanceof Error ? e.message : 'Inténtalo nuevamente');
    } finally {
      setEnCurso(actual => {
        const siguiente = new Set(actual);
        siguiente.delete(pedido.codigo);
        return siguiente;
      });
    }
  };

  const confirmarEntrega = (pedido: PedidoMostrador) => {
    const destino = pedido.origen === 'SALON' ? 'a la mesa' : 'al cliente';
    mostrarDialogo('Confirmar entrega', `¿Entregaste el pedido ${pedido.codigo} ${destino}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sí, entregado', onPress: () => void entregar(pedido) },
    ]);
  };

  const entregar = async (pedido: PedidoMostrador) => {
    setEnCurso(actual => new Set(actual).add(pedido.codigo));
    try {
      await mostradorService.entregar(pedido);
      await cargar();
    } catch (e) {
      // Si falla, la tarjeta no cambia: el backend es la fuente de verdad.
      mostrarDialogo('No se pudo registrar la entrega', e instanceof Error ? e.message : 'Inténtalo nuevamente');
    } finally {
      setEnCurso(actual => {
        const siguiente = new Set(actual);
        siguiente.delete(pedido.codigo);
        return siguiente;
      });
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }, incluirSalon && styles.screenMesero]}>
      <OperacionHeader
        icon="checkmark-done-circle-outline"
        title={incluirSalon ? 'Listos' : 'Mostrador'}
        subtitle="Pedidos preparados para entregar"
        badge={pedidos.length > 0 ? `${pedidos.length} listos` : undefined}
      />

      {cargando ? (
        <View style={styles.centro}>
          <ActivityIndicator color={colors.neonOrange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 24 }}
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
                <Text style={styles.reintentar}>Reintentar</Text>
              </TouchableOpacity>
            </View>
          )}
          {avisos.map(aviso => (
            <Text key={aviso} style={styles.aviso}>{aviso}</Text>
          ))}

          <ChipTabs<OrigenMostrador>
            opciones={[
              { id: 'SALON', etiqueta: 'Mesas', contador: conteos.SALON },
              { id: 'RETIRO', etiqueta: 'Recoger', contador: conteos.RETIRO },
              { id: 'DOMICILIO', etiqueta: 'Domicilio', contador: conteos.DOMICILIO },
            ]}
            seleccionado={filtro}
            onSelect={setFiltro}
            conTodas
            etiquetaTodas="Todos"
          />

          {!error && pedidosVisibles.length === 0 && (
            <View style={styles.vacioCard}>
              <Ionicons name="checkmark-done-circle-outline" size={30} color={colors.neonOrange} />
              <Text style={styles.vacio}>{filtro ? 'No hay pedidos en esta categoría.' : 'No hay pedidos listos para entregar.'}</Text>
            </View>
          )}

          {pedidosVisibles.map(pedido => (
            <Card
              key={`${pedido.origen}-${pedido.codigo}`}
              style={{
                ...styles.tarjeta,
                borderLeftColor: pedido.origen === 'SALON' ? colors.neonOrange : pedido.origen === 'DOMICILIO' ? colors.neonPink : colors.success,
              }}
            >
              <View style={styles.encabezado}>
                <View style={styles.identificacion}>
                  <View style={styles.origenTitulo}>
                    <Ionicons
                      name={pedido.origen === 'SALON' ? 'restaurant-outline' : pedido.origen === 'DOMICILIO' ? 'bicycle-outline' : 'bag-handle-outline'}
                      size={17}
                      color={pedido.origen === 'SALON' ? colors.neonOrange : pedido.origen === 'DOMICILIO' ? colors.neonPink : '#398348'}
                    />
                    <Text style={styles.destino} numberOfLines={1}>
                      {pedido.origen === 'SALON' ? `Mesa ${pedido.mesaNumero ?? ''}` : pedido.origen === 'RETIRO' ? 'Recoger en local' : 'Domicilio'}
                    </Text>
                  </View>
                  <Text style={styles.codigo}>Pedido {pedido.codigo}</Text>
                </View>
                <Badge
                  text={pedido.origen === 'SALON' ? 'Salón' : pedido.origen === 'DOMICILIO' ? (pedido.enviado ? 'Enviado' : 'Domicilio') : 'Retiro'}
                  variant={pedido.origen === 'SALON' ? 'orange' : pedido.origen === 'DOMICILIO' ? 'pink' : 'success'}
                />
              </View>
              <View style={styles.lineas}>
                {pedido.lineas.map((linea, i) => (
                  <Text key={`${linea.nombreProducto}-${i}`} style={styles.linea}>
                    {linea.cantidad}× {linea.nombreProducto}
                  </Text>
                ))}
              </View>
              {pedido.origen === 'DOMICILIO' ? (
                pedido.enviado ? (
                  <View style={styles.estadoInformativo}>
                    <Ionicons name="bicycle-outline" size={16} color={colors.textSecondary} />
                    <Text style={styles.enviado}>Enviado para entrega · esperando al repartidor</Text>
                  </View>
                ) : (
                  <Button
                    title="Enviar para entrega"
                    onPress={() => confirmarDespacho(pedido)}
                    disabled={enCurso.has(pedido.codigo)}
                    loading={enCurso.has(pedido.codigo)}
                    size="md"
                  />
                )
              ) : pedido.origen === 'RETIRO' && !pedido.pagado ? (
                <View style={styles.pendientePago}>
                  <Ionicons name="information-circle-outline" size={17} color="#9A5A00" />
                  <Text style={styles.porCobrar}>Pendiente de pago en caja antes de entregar.</Text>
                </View>
              ) : (
                <Button
                  title={pedido.origen === 'SALON' ? 'Entregar a la mesa' : 'Entregar al cliente'}
                  onPress={() => confirmarEntrega(pedido)}
                  disabled={enCurso.has(pedido.codigo)}
                  loading={enCurso.has(pedido.codigo)}
                  size="md"
                />
              )}
            </Card>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  screenMesero: { backgroundColor: colors.waiterBackground },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  enviado: { flex: 1, color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  porCobrar: { flex: 1, color: '#8A4B00', fontSize: 12, fontWeight: '800' },
  tarjeta: { padding: 15, marginHorizontal: 16, marginBottom: 12, gap: 10, borderLeftWidth: 4 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  identificacion: { flex: 1, minWidth: 0, gap: 3 },
  origenTitulo: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  destino: { color: colors.textOnSurface, fontSize: 17, fontWeight: '900', flexShrink: 1 },
  codigo: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  lineas: { gap: 4 },
  linea: { color: colors.textOnSurface, fontSize: 14, fontWeight: '600' },
  vacio: { color: colors.textSecondary, textAlign: 'center', paddingTop: 12, fontSize: 14, lineHeight: 20 },
  vacioCard: { alignItems: 'center', marginHorizontal: 16, marginTop: 8, padding: 24, borderRadius: 18, backgroundColor: colors.surface },
  aviso: { color: colors.warning, fontSize: 13, marginHorizontal: 16, marginBottom: 8 },
  estadoInformativo: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.surfaceLight },
  pendientePago: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 10, borderRadius: 10, backgroundColor: '#FFF0D6' },
  errorBox: {
    margin: 16,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    gap: 8,
  },
  error: { color: colors.error, fontSize: 14 },
  reintentar: { color: colors.neonOrange, fontSize: 14, fontWeight: '700' },
});
