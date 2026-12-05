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
import type { CoberturaPunto, CondicionesEntrega, DireccionCliente, MetodoPago } from '@/features/pedidos';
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

  const [paso, setPaso] = useState<1 | 2 | 3>(1);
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
  const [cargandoCondiciones, setCargandoCondiciones] = useState(true);
  const [errorCondiciones, setErrorCondiciones] = useState(false);
  const [guardadas, setGuardadas] = useState<DireccionCliente[]>([]);
  const [guardadaId, setGuardadaId] = useState<number | null>(null);
  const [cobertura, setCobertura] = useState<CoberturaPunto | null>(null);
  const [cargandoCobertura, setCargandoCobertura] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Idempotencia: una clave y un código por visita a esta pantalla
  const idempotencyKey = useRef(generarIdempotencyKey());
  const codigoPedido = useRef(generarCodigoPedido());

  const esDomicilio = metodoEntrega === 'DOMICILIO';
  // Los métodos de pago los decide el backend: la app muestra los habilitados y la tarjeta como "Próximamente".
  const opcionesPago = opcionesDePago(condiciones?.metodosPagoHabilitados);

  useEffect(() => {
    pedidosService.getCondicionesEntrega()
      .then(respuesta => { setCondiciones(respuesta); setErrorCondiciones(false); })
      .catch(() => { setCondiciones(null); setErrorCondiciones(true); })
      .finally(() => setCargandoCondiciones(false));
  }, []);

  useEffect(() => {
    if (!esDomicilio) return;
    pedidosService.getDirecciones().then(setGuardadas).catch(() => setGuardadas([]));
  }, [esDomicilio]);

  const zona =
    condiciones?.tipoCobertura === 'RADIO' && condiciones.radioKm != null && condiciones.origenLat != null && condiciones.origenLng != null
      ? { radioKm: condiciones.radioKm, origen: { latitude: condiciones.origenLat, longitude: condiciones.origenLng } }
      : null;

  const [errorCobertura, setErrorCobertura] = useState(false);
  const [intentoCobertura, setIntentoCobertura] = useState(0);
  useEffect(() => {
    if (!ubicacion) {
      setCobertura(null);
      setCargandoCobertura(false);
      setErrorCobertura(false);
      return;
    }
    let cancelado = false;
    setCargandoCobertura(true);
    setErrorCobertura(false);
    const timer = setTimeout(() => {
      pedidosService.evaluarCobertura(ubicacion.latitude, ubicacion.longitude)
        .then(c => { if (!cancelado) { setCobertura(c); setErrorCobertura(false); } })
        .catch(() => { if (!cancelado) { setCobertura(null); setErrorCobertura(true); } })
        .finally(() => { if (!cancelado) setCargandoCobertura(false); });
    }, 250);
    return () => { cancelado = true; clearTimeout(timer); };
  }, [ubicacion, intentoCobertura]);

  const domicilioDisponible = cobertura?.available === true;
  const domicilioHabilitado = condiciones?.entregasHabilitadas === true;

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

  const avanzar = () => {
    setError(null);
    if (paso === 1) {
      setPaso(2);
      return;
    }
    if (paso === 2) {
      if (esDomicilio && !domicilioHabilitado) {
        setError('El servicio a domicilio no está habilitado en este momento. Puedes elegir recoger en el local.');
        return;
      }
      if (esDomicilio && !direccionValida) {
        setError(
          !direccion.etiqueta.trim() || !direccion.direccion.trim()
            ? 'Completa el nombre y la descripción de tu dirección.'
            : !ubicacion
              ? 'Confirma en el mapa el punto donde recibirás tu pedido.'
              : 'Revisa el teléfono de contacto (7 a 15 dígitos).'
        );
        return;
      }
      if (esDomicilio && !domicilioDisponible) {
        setError(cargandoCobertura
          ? 'Espera a que terminemos de verificar la cobertura.'
          : errorCobertura
            ? 'No pudimos verificar la cobertura. Reintenta la comprobación.'
            : cobertura?.message || 'Selecciona un punto dentro de la zona de entrega.');
        return;
      }
      setPaso(3);
      return;
    }
    void handleConfirmar();
  };

  const cantidadTotal = items.reduce((sum, item) => sum + item.cantidad, 0);
  const etiquetaPaso = paso === 1 ? 'Revisa tu pedido' : paso === 2 ? 'Entrega' : 'Pago y confirmación';
  const detallePaso = paso === 1
    ? 'Confirma los productos y sus cantidades.'
    : paso === 2
      ? 'Elige cómo quieres recibirlo.'
      : 'Revisa el total y elige cómo pagar.';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View>
        <Header
          title="Checkout"
          right={
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.closeButton}
              accessibilityLabel="Cerrar checkout"
            >
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          }
        />
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="bag-outline" size={72} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Carrito vacío</Text>
          <Text style={styles.emptySubtitle}>Agrega productos antes de confirmar</Text>
          <Button title="Volver al menú" onPress={() => router.back()} style={styles.emptyButton} />
        </View>
      ) : (
        <>
          <View style={styles.progress}>
            {[
              { n: 1, label: 'Pedido' },
              { n: 2, label: 'Entrega' },
              { n: 3, label: 'Pago' },
            ].map((item, index) => (
              <View key={item.n} style={styles.progressCell}>
                <TouchableOpacity
                  style={styles.progressStep}
                  onPress={() => {
                    if (item.n < paso) {
                      setError(null);
                      setPaso(item.n as 1 | 2 | 3);
                    }
                  }}
                  disabled={item.n > paso}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.n === paso, disabled: item.n > paso }}
                >
                  <View style={[
                    styles.progressCircle,
                    item.n <= paso && styles.progressCircleActivo,
                    item.n < paso && styles.progressCircleCompletado,
                  ]}>
                    {item.n < paso
                      ? <Ionicons name="checkmark" size={15} color={colors.background} />
                      : <Text style={[styles.progressNumber, item.n <= paso && styles.progressNumberActivo]}>{item.n}</Text>}
                  </View>
                  <Text style={[styles.progressLabel, item.n === paso && styles.progressLabelActivo]}>{item.label}</Text>
                </TouchableOpacity>
                {index < 2 && <View style={[styles.progressLine, item.n < paso && styles.progressLineActiva]} />}
              </View>
            ))}
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            nestedScrollEnabled
          >
            <Text style={styles.stepEyebrow}>PASO {paso} DE 3</Text>
            <Text style={styles.stepTitle}>{etiquetaPaso}</Text>
            <Text style={styles.stepSubtitle}>{detallePaso}</Text>

            {paso === 1 && (
              <View style={styles.section}>
                <View style={styles.orderHint}>
                  <Ionicons name="receipt-outline" size={18} color={colors.neonOrange} />
                  <Text style={styles.orderHintText}>
                    {cantidadTotal} {cantidadTotal === 1 ? 'producto' : 'productos'} en tu pedido
                  </Text>
                </View>
                {items.map(item => (
                  <CartItemRow key={claveLinea(item)} item={item} />
                ))}
                <View style={styles.sectionDivider} />
                <View style={styles.subtotalInline}>
                  <Text style={styles.subtotalInlineLabel}>Subtotal de productos</Text>
                  <Text style={styles.subtotalInlineValue}>${subtotal.toFixed(2)}</Text>
                </View>
              </View>
            )}

            {paso === 2 && (
              <>
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>¿Cómo prefieres recibirlo?</Text>
                  <View style={styles.opcionesGrid}>
                    <Opcion
                      label="Recoger en local"
                      icon="walk-outline"
                      seleccionado={metodoEntrega === 'RETIRAR'}
                      onPress={() => { setMetodoEntrega('RETIRAR'); setError(null); }}
                      enCuadricula
                    />
                    <Opcion
                      label="A domicilio"
                      icon="bicycle-outline"
                      seleccionado={metodoEntrega === 'DOMICILIO'}
                      deshabilitado={cargandoCondiciones || !domicilioHabilitado}
                      nota={cargandoCondiciones
                        ? 'Verificando'
                        : errorCondiciones
                          ? 'No disponible'
                          : !domicilioHabilitado
                            ? 'Temporalmente no disponible'
                            : cargandoCobertura
                              ? 'Verificando cobertura'
                              : ubicacion && cobertura?.available
                                ? `Entrega $${(condiciones?.recargoDomicilio ?? 0).toFixed(2)}`
                                : 'Confirma tu ubicación'}
                      onPress={() => { setMetodoEntrega('DOMICILIO'); setError(null); }}
                      enCuadricula
                    />
                  </View>
                  {!domicilioDisponible && (
                    <View style={styles.coverageNote}>
                      <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={styles.coverageNoteText}>
                          {cargandoCondiciones
                            ? 'Comprobando si hay servicio a domicilio…'
                            : errorCondiciones
                              ? 'No pudimos consultar las opciones de entrega. Comprueba tu conexión e inténtalo de nuevo.'
                              : !domicilioHabilitado
                                ? 'Las entregas a domicilio están desactivadas o no configuradas por el restaurante.'
                                : cargandoCobertura
                            ? 'Verificando cobertura…'
                            : errorCobertura
                              ? 'No pudimos verificar la cobertura. Comprueba tu conexión e inténtalo de nuevo.'
                              : cobertura?.reason === 'OUTSIDE_COVERAGE'
                                ? 'Por el momento, no realizamos entregas a esta dirección. Puedes seleccionar otra dirección o retirar tu pedido.'
                                : cobertura?.reason === 'DELIVERY_DISABLED' || condiciones?.tipoCobertura === 'DESACTIVADA'
                                  ? 'Las entregas a domicilio están desactivadas por el momento. Puedes retirar tu pedido en el local.'
                                  : cobertura?.reason === 'COVERAGE_NOT_CONFIGURED' || condiciones?.tipoCobertura === 'NO_CONFIGURADA'
                                    ? 'La cobertura a domicilio no está configurada por el momento. Puedes retirar tu pedido en el local.'
                                    : 'Selecciona una dirección para verificar si podemos entregarte a domicilio.'}
                        </Text>
                        {errorCobertura && !cargandoCobertura && (
                          <TouchableOpacity onPress={() => setIntentoCobertura(n => n + 1)}>
                            <Text style={{ color: colors.neonOrange, fontSize: 12, fontWeight: '600' }}>Reintentar</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  )}
                </View>
                {esDomicilio ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>¿A dónde lo llevamos?</Text>
                    <Text style={styles.sectionHint}>Busca tu dirección, marca el punto y confirma la ubicación.</Text>
                    {guardadas.length > 0 && (
                      <View style={styles.guardadas}>
                        <Text style={styles.subLabel}>MIS DIRECCIONES</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.guardadasFila}>
                          {guardadas.map(d => (
                            <TouchableOpacity
                              key={d.id}
                              onPress={() => elegirGuardada(d)}
                              style={[styles.guardada, guardadaId === d.id && styles.guardadaActiva]}
                              accessibilityLabel={`Usar la dirección ${d.etiqueta}`}
                            >
                              <Ionicons name="location" size={14} color={guardadaId === d.id ? colors.background : colors.neonOrange} />
                              <Text style={[styles.guardadaTexto, guardadaId === d.id && styles.guardadaTextoActiva]} numberOfLines={1}>
                                {d.etiqueta}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                    <Input
                      label="NOMBRE DE LA DIRECCIÓN"
                      placeholder="Casa, oficina..."
                      value={direccion.etiqueta}
                      onChangeText={text => {
                        setDireccion(prev => ({ ...prev, etiqueta: text }));
                        setGuardadaId(null);
                      }}
                      icon="bookmark-outline"
                      maxLength={40}
                    />
                    <Text style={styles.subLabel}>UBICACIÓN Y RUTA</Text>
                    <SelectorUbicacion
                      valor={ubicacion}
                      zona={zona}
                      onCambio={setUbicacion}
                      onDescripcion={descripcion =>
                        setDireccion(prev =>
                          prev.direccion.trim().length === 0
                            ? { ...prev, direccion: descripcion }
                            : prev
                        )
                      }
                    />
                    <View style={{ height: 12 }} />
                    <Input
                      label="DIRECCIÓN (DESCRIPCIÓN)"
                      placeholder="Calle, número, barrio..."
                      value={direccion.direccion}
                      onChangeText={text => {
                        setDireccion(prev => ({ ...prev, direccion: text }));
                        setGuardadaId(null);
                      }}
                      icon="location-outline"
                      maxLength={200}
                    />
                    <Input
                      label="REFERENCIA (OPCIONAL)"
                      placeholder="Casa blanca, portón negro..."
                      value={direccion.referencia}
                      onChangeText={text => {
                        setDireccion(prev => ({ ...prev, referencia: text }));
                        setGuardadaId(null);
                      }}
                      icon="home-outline"
                      maxLength={200}
                    />
                    <Input
                      label="TELÉFONO DE CONTACTO (OPCIONAL)"
                      placeholder="Para coordinar la entrega"
                      value={direccion.telefono}
                      onChangeText={text => {
                        setDireccion(prev => ({ ...prev, telefono: text }));
                        setGuardadaId(null);
                      }}
                      icon="call-outline"
                      keyboardType="phone-pad"
                      maxLength={20}
                      error={telefonoValido ? undefined : 'Teléfono no válido'}
                    />
                  </View>
                ) : (
                  <View style={styles.pickupCard}>
                    <View style={styles.pickupIcon}>
                      <Ionicons name="storefront-outline" size={22} color={colors.neonOrange} />
                    </View>
                    <View style={styles.pickupTextWrap}>
                      <Text style={styles.pickupTitle}>Recoge tu pedido en el local</Text>
                      <Text style={styles.pickupDescription}>Te mostraremos el estado del pedido en la sección Pedidos.</Text>
                    </View>
                  </View>
                )}
              </>
            )}

            {paso === 3 && (
              <>
                <View style={styles.section}>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.sectionTitle}>Resumen del pedido</Text>
                    <TouchableOpacity onPress={() => setPaso(1)} accessibilityLabel="Editar productos">
                      <Text style={styles.editLink}>Editar</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.reviewCard}>
                    {items.map(item => {
                      const unitPrice = item.producto.precio + item.extras.reduce((sum, extra) => sum + extra.precio, 0);
                      return (
                        <View key={claveLinea(item)} style={styles.reviewLine}>
                          <View style={styles.reviewProductWrap}>
                            <Text style={styles.reviewProduct} numberOfLines={2}>{item.cantidad} × {item.producto.nombre}</Text>
                            {item.extras.length > 0 && (
                              <Text style={styles.reviewDetails} numberOfLines={2}>
                                + {item.extras.map(extra => extra.nombre).join(', ')}
                              </Text>
                            )}
                            {item.ingredientesRemovidos.length > 0 && (
                              <Text style={styles.reviewDetails} numberOfLines={2}>
                                Sin: {item.ingredientesRemovidos.join(', ')}
                              </Text>
                            )}
                          </View>
                          <Text style={styles.reviewPrice}>${(unitPrice * item.cantidad).toFixed(2)}</Text>
                        </View>
                      );
                    })}
                    <View style={styles.reviewDivider} />
                    <View style={styles.reviewLine}>
                      <Text style={styles.reviewMeta}>Entrega</Text>
                      <Text style={styles.reviewMetaValue}>{esDomicilio ? 'A domicilio' : 'Recoger en local'}</Text>
                    </View>
                    {esDomicilio && (
                      <View style={styles.addressReview}>
                        <Ionicons name="location-outline" size={16} color={colors.neonOrange} />
                        <Text style={styles.addressReviewText} numberOfLines={3}>
                          {direccion.etiqueta}: {direccion.direccion}
                        </Text>
                      </View>
                    )}
                    {esDomicilio && !!direccion.referencia.trim() && (
                      <Text style={styles.reviewDetails}>Referencia: {direccion.referencia}</Text>
                    )}
                    <TouchableOpacity onPress={() => setPaso(2)} style={styles.editDelivery}>
                      <Text style={styles.editLink}>Cambiar entrega</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>¿Cómo quieres pagar?</Text>
                  <View style={styles.opcionesGrid}>
                    {opcionesPago.map(opcion => (
                      <Opcion
                        key={opcion.metodo}
                        enCuadricula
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

                <View style={styles.secureNote}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={colors.neonOrange} />
                  <Text style={styles.secureNoteText}>El total se confirma con los precios y condiciones vigentes.</Text>
                </View>
              </>
            )}

            {!!error && (
              <View style={styles.errorContainer}>
                <Ionicons name="alert-circle" size={16} color={colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            {paso === 3 && (
              <View style={styles.desgloseRow}>
                <Text style={styles.desgloseLabel}>Subtotal</Text>
                <Text style={styles.desgloseValue}>${subtotal.toFixed(2)}</Text>
              </View>
            )}
            {paso > 1 && (
              <View style={styles.desgloseRow}>
                <Text style={styles.desgloseLabel}>Costo de entrega</Text>
                <Text style={styles.desgloseValue}>
                  {!esDomicilio ? 'Gratis' : costoEntrega != null ? `$${costoEntrega.toFixed(2)}` : 'Se calcula al confirmar'}
                </Text>
              </View>
            )}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{paso === 1 ? 'Subtotal' : paso === 2 ? 'Total estimado' : 'Total'}</Text>
              <Text style={styles.totalValue}>{paso === 1 ? '$' + subtotal.toFixed(2) : '$' + totalConEntrega.toFixed(2)}</Text>
            </View>
            <Button
              title={
                loading
                  ? 'Confirmando…'
                  : paso === 3
                    ? `Confirmar pedido · ${cantidadTotal}`
                    : paso === 1
                      ? 'Continuar a la entrega'
                      : 'Continuar al pago'
              }
              onPress={avanzar}
              loading={loading}
              size="lg"
              icon={
                <Ionicons
                  name={paso === 3 ? 'checkmark-circle' : 'arrow-forward-circle'}
                  size={20}
                  color={colors.background}
                />
              }
            />
          </View>
        </>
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
  enCuadricula = false,
  nota,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  seleccionado: boolean;
  onPress: () => void;
  /** Opción no disponible: no se puede elegir (por ejemplo la tarjeta, hasta que haya pasarela de pago). */
  deshabilitado?: boolean;
  enCuadricula?: boolean;
  nota?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={deshabilitado}
      style={[styles.opcion, enCuadricula && styles.opcionGrid, seleccionado && styles.opcionSeleccionada, deshabilitado && styles.opcionDeshabilitada]}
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
    paddingBottom: 235,
  },
  progress: { flexDirection: 'row', paddingHorizontal: 25, paddingTop: 12, paddingBottom: 8, backgroundColor: colors.background },
  progressCell: { flex: 1, alignItems: 'center', position: 'relative' },
  progressStep: { alignItems: 'center', gap: 4, zIndex: 1 },
  progressCircle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#29292B', borderWidth: 1.5, borderColor: '#716d69' },
  progressCircleActivo: { backgroundColor: colors.neonOrange, borderColor: colors.neonOrange },
  progressCircleCompletado: { backgroundColor: colors.neonOrange, borderColor: colors.neonOrange },
  progressNumber: { color: colors.textSecondary, fontSize: 13, fontWeight: '800' },
  progressNumberActivo: { color: colors.background },
  progressLabel: { color: '#8b8580', fontSize: 11, fontWeight: '600' },
  progressLabelActivo: { color: colors.textPrimary, fontWeight: '800' },
  progressLine: { position: 'absolute', left: '58%', right: '-42%', top: 14, height: 2, backgroundColor: '#494643' },
  progressLineActiva: { backgroundColor: colors.neonOrange },
  stepEyebrow: { color: colors.neonOrange, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 5 },
  stepTitle: { color: colors.textPrimary, fontSize: 23, lineHeight: 29, fontWeight: '800' },
  stepSubtitle: { color: '#c5beb6', fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 18 },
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
    color: '#c1b9af',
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
  sectionHint: { color: '#aaa39c', fontSize: 13, lineHeight: 19, marginTop: -5, marginBottom: 12 },
  orderHint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, paddingHorizontal: 2 },
  orderHintText: { color: '#c7c0b8', fontSize: 13, fontWeight: '600' },
  sectionDivider: { height: 1, backgroundColor: 'rgba(248,238,226,.16)', marginTop: 4, marginBottom: 12 },
  subtotalInline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  subtotalInlineLabel: { color: '#c5beb6', fontSize: 14, fontWeight: '600' },
  subtotalInlineValue: { color: colors.textPrimary, fontSize: 16, fontWeight: '800' },
  pickupCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(245,166,35,.42)', backgroundColor: 'rgba(245,166,35,.08)' },
  pickupIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,166,35,.14)' },
  pickupTextWrap: { flex: 1 },
  pickupTitle: { color: colors.textPrimary, fontSize: 14, fontWeight: '800' },
  pickupDescription: { color: '#aaa39c', fontSize: 12, lineHeight: 17, marginTop: 4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editLink: { color: colors.neonOrange, fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
  reviewCard: { borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceBorder, padding: 15 },
  reviewLine: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 11 },
  reviewProductWrap: { flex: 1 },
  reviewProduct: { flex: 1, color: colors.textOnSurface, fontSize: 14, fontWeight: '700', lineHeight: 19 },
  reviewDetails: { color: colors.textSecondary, fontSize: 11, lineHeight: 16, marginTop: 2 },
  reviewPrice: { color: colors.textOnSurface, fontSize: 14, fontWeight: '800' },
  reviewDivider: { height: 1, backgroundColor: colors.surfaceBorder, marginTop: 2, marginBottom: 13 },
  reviewMeta: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  reviewMetaValue: { color: colors.textOnSurface, fontSize: 13, fontWeight: '800' },
  addressReview: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginTop: 2, marginBottom: 5 },
  addressReviewText: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  editDelivery: { alignItems: 'flex-start', marginTop: 3, paddingVertical: 4 },
  secureNote: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 2, marginTop: -4, marginBottom: 15 },
  secureNoteText: { color: '#aaa39c', fontSize: 12, lineHeight: 17, flex: 1 },
  coverageNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  coverageNoteText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    flex: 1,
  },
  opcionesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  opcionesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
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
  opcionGrid: { flex: 0, flexBasis: '48%', flexGrow: 1, maxWidth: '49%', minHeight: 70, justifyContent: 'flex-start', paddingHorizontal: 10, flexWrap: 'wrap' },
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
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  desgloseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  desgloseLabel: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  desgloseValue: {
    color: colors.textOnSurface,
    fontSize: 14,
    fontWeight: '600',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
    marginBottom: 10,
  },
  totalLabel: {
    color: colors.textOnSurface,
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
