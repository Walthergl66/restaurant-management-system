/**
 * Estación Burger — Checkout
 *
 * Flujo RF-41 (idempotente, RF-24/25):
 *   1. (DOMICILIO) usa una dirección guardada sin cambios o POST /clientes/direcciones → direccionId
 *   2. POST /clientes/pedidos → pedido en BORRADOR
 *   3. POST /clientes/pedidos/{codigo}/confirmar (MISMA idempotencyKey)
 *
 * La idempotencyKey se genera UNA vez al entrar a la pantalla:
 * si falla la red y se reintenta, el backend devuelve el mismo
 * pedido en lugar de duplicarlo.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { useCart, claveLinea } from '@/features/carrito';
import { pedidosService } from '@/features/pedidos';
import {
  coordDesdeDireccion,
  direccionSinCambios,
  formDesdeDireccion,
  generarCodigoPedido,
  generarIdempotencyKey,
  opcionesDePago,
} from '@/features/pedidos';
import type { CondicionesEntrega, DireccionCliente, MetodoPago } from '@/features/pedidos';
import { CartItemRow } from '@/components/CartItemRow';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Header } from '@/components/Header';
import { SelectorUbicacion, type Coordenada } from '@/features/ubicacion';

const METODOS_ENTREGA = ['RETIRAR', 'DOMICILIO'] as const;

/** Teléfono de contacto opcional: 7-15 dígitos (admite espacios/guiones/+). */
const TELEFONO_REGEX = /^\+?[\d\s-]{7,15}$/;

type MetodoEntrega = (typeof METODOS_ENTREGA)[number];

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, totalPrice, clearCart } = useCart();

  const [metodoPago, setMetodoPago] = useState<MetodoPago>('EFECTIVO');
  const [metodoEntrega, setMetodoEntrega] =
    useState<MetodoEntrega>('RETIRAR');
  const [direccion, setDireccion] = useState({
    etiqueta: 'Casa',
    direccion: '',
    telefono: '',
    referencia: '',
  });
  const [ubicacion, setUbicacion] = useState<Coordenada | null>(null);
  // Condiciones de entrega (recargo y zona) que define el backend; direcciones ya registradas del cliente.
  const [condiciones, setCondiciones] = useState<CondicionesEntrega | null>(null);
  const [guardadas, setGuardadas] = useState<DireccionCliente[]>([]);
  const [guardadaId, setGuardadaId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Idempotencia: una clave y un código por visita a esta pantalla
  const idempotencyKey = useRef(generarIdempotencyKey());
  const codigoPedido = useRef(generarCodigoPedido());

  const esDomicilio = metodoEntrega === 'DOMICILIO';
  // Los métodos de pago los decide el backend: la app muestra los habilitados y la tarjeta como "Próximamente".
  const opcionesPago = opcionesDePago(condiciones?.metodosPagoHabilitados);

  useEffect(() => {
    pedidosService.getCondicionesEntrega().then(setCondiciones).catch(() => setCondiciones(null));
  }, []);

  useEffect(() => {
    if (!esDomicilio) return;
    pedidosService.getDirecciones().then(setGuardadas).catch(() => setGuardadas([]));
  }, [esDomicilio]);

  const zona =
    condiciones?.radioKm != null && condiciones.origenLat != null && condiciones.origenLng != null
      ? { radioKm: condiciones.radioKm, origen: { latitude: condiciones.origenLat, longitude: condiciones.origenLng } }
      : null;

  const elegirGuardada = (d: DireccionCliente) => {
    setGuardadaId(d.id);
    setDireccion(formDesdeDireccion(d));
    setUbicacion(coordDesdeDireccion(d));
  };
  const telefonoValido =
    direccion.telefono.trim().length === 0 ||
    TELEFONO_REGEX.test(direccion.telefono.trim());
  const direccionValida =
    direccion.etiqueta.trim().length > 0 &&
    direccion.direccion.trim().length > 0 &&
    ubicacion != null &&
    telefonoValido;

  // Desglose proyectado para el checkout (antes de confirmar). El recargo lo informa el backend (que también
  // lo congela al confirmar DOMICILIO): la app no lo conoce de antemano ni lo duplica.
  const subtotal = totalPrice;
  const costoEntrega = esDomicilio ? (condiciones?.recargoDomicilio ?? null) : 0;
  const totalConEntrega = subtotal + (costoEntrega ?? 0);

  const handleConfirmar = async () => {
    if (items.length === 0) {
      router.back();
      return;
    }

    if (esDomicilio) {
      if (
        direccion.etiqueta.trim().length === 0 ||
        direccion.direccion.trim().length === 0
      ) {
        setError('Para domicilio completa etiqueta y dirección');
        return;
      }
      if (!ubicacion) {
        setError('Marca tu ubicación en el mapa para la entrega');
        return;
      }
      if (!telefonoValido) {
        setError('Revisa el teléfono de contacto (7 a 15 dígitos)');
        return;
      }
    }

    setError(null);
    setLoading(true);
    try {
      let direccionId: number | null = null;
      const guardada = guardadas.find(g => g.id === guardadaId);
      if (esDomicilio && guardada && direccionSinCambios(guardada, direccion, ubicacion)) {
        // Dirección ya registrada y sin cambios: se reutiliza en lugar de crear otra por pedido.
        direccionId = guardada.id;
      } else if (esDomicilio) {
        const nueva = await pedidosService.agregarDireccion({
          etiqueta: direccion.etiqueta.trim(),
          direccion: direccion.direccion.trim(),
          telefono: direccion.telefono.trim() || undefined,
          referencia: direccion.referencia.trim() || undefined,
          lat: ubicacion?.latitude,
          lng: ubicacion?.longitude,
        });
        direccionId = nueva.id;
      }

      // 1) Crear BORRADOR (idempotente)
      const pedido = await pedidosService.crearPedido({
        codigo: codigoPedido.current,
        metodoPago,
        metodoEntrega,
        direccionId,
        idempotencyKey: idempotencyKey.current,
          items: items.map(item => ({
            productoId: item.producto.id,
            cantidad: item.cantidad,
            extraIds: item.extras.map(extra => extra.id),
            observaciones: item.observaciones,
          })),
      });

      // 2) Confirmar con la MISMA clave (congela el total)
      const confirmado = await pedidosService.confirmarPedido(
        pedido.codigo,
        idempotencyKey.current
      );

      clearCart();
      router.replace({
        pathname: '/(tabs)/orders',
        params: { nuevo: confirmado.codigo },
      });
    } catch (err: any) {
      setError(err.message || 'Error al confirmar el pedido');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={{ paddingTop: insets.top }}>
        <Header
          title="Checkout"
          right={
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          }
        />
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="bag-outline"
            size={72}
            color={colors.textMuted}
          />
          <Text style={styles.emptyTitle}>Carrito vacío</Text>
          <Text style={styles.emptySubtitle}>
            Agrega productos antes de confirmar
          </Text>
          <Button
            title="Volver al menú"
            onPress={() => router.back()}
            style={styles.emptyButton}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          nestedScrollEnabled
        >
          {/* Resumen */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Tu pedido</Text>
            {items.map(item => (
              <CartItemRow
                key={claveLinea(item)}
                item={item}
              />
            ))}
          </View>

          {/* Método de pago */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Método de pago</Text>
            <View style={styles.opcionesRow}>
              {opcionesPago.map(opcion => (
                <Opcion
                  key={opcion.metodo}
                  label={opcion.label}
                  icon={
                    opcion.metodo === 'EFECTIVO'
                      ? 'cash-outline'
                      : opcion.metodo === 'TRANSFERENCIA'
                        ? 'swap-horizontal-outline'
                        : 'card-outline'
                  }
                  seleccionado={metodoPago === opcion.metodo}
                  deshabilitado={!opcion.habilitado}
                  nota={opcion.nota}
                  onPress={() => setMetodoPago(opcion.metodo)}
                />
              ))}
            </View>
          </View>

          {/* Método de entrega */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Entrega</Text>
            <View style={styles.opcionesRow}>
              {METODOS_ENTREGA.map(opcion => (
                <Opcion
                  key={opcion}
                  label={opcion === 'RETIRAR' ? 'RECOGER' : 'DOMICILIO'}
                  icon={
                    opcion === 'RETIRAR'
                      ? 'walk-outline'
                      : 'bicycle-outline'
                  }
                  seleccionado={metodoEntrega === opcion}
                  onPress={() => setMetodoEntrega(opcion)}
                />
              ))}
            </View>
          </View>

          {/* Dirección y ubicación (solo domicilio) */}
          {esDomicilio && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>¿Dónde te lo llevamos?</Text>
              {guardadas.length > 0 && (
                <View style={styles.guardadas}>
                  <Text style={styles.subLabel}>MIS DIRECCIONES</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.guardadasFila}>
                    {guardadas.map(g => (
                      <TouchableOpacity
                        key={g.id}
                        onPress={() => elegirGuardada(g)}
                        style={[styles.guardada, guardadaId === g.id && styles.guardadaActiva]}
                        accessibilityLabel={`Usar la dirección ${g.etiqueta}`}
                      >
                        <Ionicons name="location" size={14} color={guardadaId === g.id ? colors.background : colors.neonOrange} />
                        <Text style={[styles.guardadaTexto, guardadaId === g.id && styles.guardadaTextoActiva]} numberOfLines={1}>
                          {g.etiqueta}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
              <Input
                label="ETIQUETA"
                placeholder="Casa, oficina..."
                value={direccion.etiqueta}
                onChangeText={text =>
                  setDireccion(prev => ({ ...prev, etiqueta: text }))
                }
                icon="bookmark-outline"
                maxLength={40}
              />

              {/* Selector de ubicación: mapa + GPS + búsqueda + marcador */}
              <Text style={styles.subLabel}>UBICACIÓN EN EL MAPA</Text>
              <SelectorUbicacion
                valor={ubicacion}
                zona={zona}
                onCambio={setUbicacion}
                onDescripcion={desc =>
                  setDireccion(prev =>
                    prev.direccion.trim().length === 0
                      ? { ...prev, direccion: desc }
                      : prev
                  )
                }
              />

              <View style={{ height: 12 }} />
              <Input
                label="DIRECCIÓN (DESCRIPCIÓN)"
                placeholder="Calle, número, colonia, referencias..."
                value={direccion.direccion}
                onChangeText={text =>
                  setDireccion(prev => ({ ...prev, direccion: text }))
                }
                icon="location-outline"
                maxLength={200}
              />
              <Input
                label="REFERENCIA (OPCIONAL)"
                placeholder="Casa blanca, portón negro..."
                value={direccion.referencia}
                onChangeText={text =>
                  setDireccion(prev => ({ ...prev, referencia: text }))
                }
                icon="home-outline"
                maxLength={200}
              />
          <Input
                label="TELÉFONO DE CONTACTO (OPCIONAL)"
                placeholder="Para coordinar la entrega"
                value={direccion.telefono}
                onChangeText={text =>
                  setDireccion(prev => ({ ...prev, telefono: text }))
                }
                icon="call-outline"
                keyboardType="phone-pad"
                maxLength={20}
                error={telefonoValido ? undefined : 'Teléfono no válido'}
              />
            </View>
          )}

          {error && (
            <View style={styles.errorContainer}>
              <Ionicons
                name="alert-circle"
                size={16}
                color={colors.error}
              />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Footer */}
      {items.length > 0 && (
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}
        >
          <View style={styles.desgloseRow}>
            <Text style={styles.desgloseLabel}>Subtotal</Text>
            <Text style={styles.desgloseValue}>${subtotal.toFixed(2)}</Text>
          </View>
          <View style={styles.desgloseRow}>
            <Text style={styles.desgloseLabel}>Costo de entrega</Text>
            <Text style={styles.desgloseValue}>
              {!esDomicilio ? 'Gratis' : costoEntrega != null ? `$${costoEntrega.toFixed(2)}` : 'Se calcula al confirmar'}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>
              ${totalConEntrega.toFixed(2)}
            </Text>
          </View>
          <Button
            title={
              loading
                ? 'Confirmando...'
                : `Confirmar pedido · ${items.reduce(
                    (sum, i) => sum + i.cantidad,
                    0
                  )}`
            }
            onPress={handleConfirmar}
            loading={loading}
            size="lg"
            icon={
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={colors.background}
              />
            }
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function Opcion({
  label,
  icon,
  seleccionado,
  onPress,
  deshabilitado = false,
  nota,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  seleccionado: boolean;
  onPress: () => void;
  /** Opción no disponible: no se puede elegir (por ejemplo la tarjeta, hasta que haya pasarela de pago). */
  deshabilitado?: boolean;
  nota?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={deshabilitado}
      style={[styles.opcion, seleccionado && styles.opcionSeleccionada, deshabilitado && styles.opcionDeshabilitada]}
      activeOpacity={0.8}
      accessibilityState={{ disabled: deshabilitado, selected: seleccionado }}
    >
      <Ionicons
        name={icon}
        size={20}
        color={seleccionado ? colors.background : colors.textOnSurface}
      />
      <Text
        style={[
          styles.opcionText,
          seleccionado && styles.opcionTextSeleccionado,
        ]}
      >
        {label}
      </Text>
      {!!nota && <Text style={styles.opcionNota}>{nota}</Text>}
      {seleccionado && (
        <Ionicons
          name="checkmark-circle"
          size={16}
          color={colors.background}
        />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  closeButton: {
    padding: 8,
  },
  content: {
    padding: 16,
    paddingBottom: 140,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  subLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  opcionDeshabilitada: { opacity: 0.45 },
  opcionNota: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  guardadas: { marginBottom: 12 },
  guardadasFila: { gap: 8 },
  guardada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.neonOrange,
    backgroundColor: colors.surface,
  },
  guardadaActiva: { backgroundColor: colors.neonOrange },
  guardadaTexto: { color: colors.textOnSurface, fontSize: 13, fontWeight: '700', maxWidth: 140 },
  guardadaTextoActiva: { color: colors.background },
  opcionesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  opcion: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  opcionSeleccionada: {
    backgroundColor: colors.neonOrange,
    borderColor: colors.neonOrange,
  },
  opcionText: {
    color: colors.textOnSurface,
    fontSize: 13,
    fontWeight: '700',
  },
  opcionTextSeleccionado: {
    color: colors.background,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  errorText: {
    color: colors.error,
    fontSize: 13,
    flex: 1,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  desgloseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  desgloseLabel: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  desgloseValue: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  totalLabel: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  totalValue: {
    color: colors.neonOrange,
    fontSize: 28,
    fontWeight: '800',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 48,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 24,
    marginBottom: 8,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 32,
  },
  emptyButton: {
    paddingHorizontal: 32,
  },
});
