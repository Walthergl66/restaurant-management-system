/**
 * Estación Burger — Detalle de Producto
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { menuService } from '../api';
import { useCart } from '@/features/carrito';
import { useAuth } from '@/features/auth';
import { puedeAtenderMesas } from '@/features/auth';
import type { ExtraMenu, ProductoMenu } from '../types';
import { Button } from '@/components/ui/Button';

export default function ProductDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const heroHeight = Math.min(380, Math.max(280, Math.min(width * 0.92, height * 0.45)));
  const { id } = useLocalSearchParams<{ id: string }>();
  const { addItem } = useCart();
  const { usuario } = useAuth();

  const [producto, setProducto] = useState<ProductoMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedExtras, setSelectedExtras] = useState<ExtraMenu[]>([]);
  const [ingredientesRemovidos, setIngredientesRemovidos] = useState<string[]>([]);
  const [cantidad, setCantidad] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadProducto();
  }, [id]);

  const loadProducto = async () => {
    try {
      setLoading(true);
      setSelectedExtras([]);
      setIngredientesRemovidos([]);
      setCantidad(1);
      setError(null);
      const data = await menuService.getProducto(parseInt(id!, 10));
      setProducto(data);
    } catch (err: any) {
      setError(err.message || 'Error al cargar producto');
    } finally {
      setLoading(false);
    }
  };

  const toggleExtra = (extra: ExtraMenu) => {
    setSelectedExtras(prev =>
      prev.find(e => e.id === extra.id)
        ? prev.filter(e => e.id !== extra.id)
        : [...prev, extra]
    );
  };

  const handleAddToCart = () => {
    if (!producto) return;
    addItem(producto, cantidad, selectedExtras, ingredientesRemovidos);
    router.back();
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.neonOrange} />
      </View>
    );
  }

  if (error || !producto) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>{error || 'Producto no encontrado'}</Text>
        <Button title="Volver" onPress={() => router.back()} />
      </View>
    );
  }

  const extrasTotal = selectedExtras.reduce(
    (sum, e) => sum + e.precio,
    0
  );
  const unitPrice = producto.precio + extrasTotal;
  const totalPrice = unitPrice * cantidad;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { height: heroHeight + insets.top }]}>
          {producto.imagenUrl ? (
            <Image
              source={{ uri: producto.imagenUrl }}
              style={styles.image}
              resizeMode="contain"
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="fast-food-outline" size={88} color={colors.neonOrange} />
              <Text style={styles.placeholderText}>Estación Burger</Text>
            </View>
          )}
          <View style={[styles.heroControls, { paddingTop: insets.top + 10 }]}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Volver al menú"
            >
              <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
            <View style={styles.heroTag}>
              <Ionicons name="fast-food-outline" size={14} color={colors.neonOrange} />
              <Text style={styles.heroTagText}>DETALLE DEL MENÚ</Text>
            </View>
          </View>
        </View>

        <View style={styles.contentCard}>
          <Text style={styles.eyebrow}>PREPARADO PARA TI</Text>
          <Text style={styles.name}>{producto.nombre}</Text>

          <View style={styles.priceRow}>
            <View>
              <Text style={styles.priceLabel}>Precio base</Text>
              <Text style={styles.price}>${producto.precio.toFixed(2)}</Text>
            </View>
            <View style={styles.menuBadge}>
              <Ionicons name="checkmark-circle" size={16} color="#805000" />
              <Text style={styles.menuBadgeText}>Del menú</Text>
            </View>
          </View>

          <View style={styles.descriptionBlock}>
            <Text style={styles.sectionTitle}>Descripción</Text>
            <Text style={styles.description}>
              {producto.descripcion?.trim() || 'Aún no hay una descripción disponible para este producto.'}
            </Text>
          </View>

          {/* Extras */}
          {producto.extras && producto.extras.length > 0 && (
            <View style={styles.extrasSection}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>Personaliza tu pedido</Text>
                  <Text style={styles.helperText}>Elige los extras que quieras agregar.</Text>
                </View>
                <Ionicons name="options-outline" size={20} color="#805000" />
              </View>
              {producto.extras.map(extra => {
                const isSelected = selectedExtras.find(e => e.id === extra.id);
                return (
                  <TouchableOpacity
                    key={extra.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`${extra.nombre}, adicional $${extra.precio.toFixed(2)}`}
                    accessibilityState={{ checked: !!isSelected }}
                    onPress={() => toggleExtra(extra)}
                    style={[styles.extraRow, isSelected && styles.extraRowSelected]}
                  >
                    <View style={styles.extraLeft}>
                      <Text style={styles.extraName}>{extra.nombre}</Text>
                      {!!extra.descripcion?.trim() ? (
                        <Text style={styles.extraDesc}>{extra.descripcion}</Text>
                      ) : null}
                    </View>
                    <View style={styles.extraRight}>
                      <Text style={styles.extraPrice}>+${extra.precio.toFixed(2)}</Text>
                      <View
                        style={[
                          styles.checkbox,
                          isSelected && styles.checkboxSelected,
                        ]}
                      >
                        {isSelected && (
                          <Ionicons name="checkmark" size={14} color={colors.background} />
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {puedeAtenderMesas(usuario) && !!producto.ingredientes?.length && (
            <View style={styles.extrasSection}>
              <Text style={styles.sectionTitle}>Quitar ingredientes</Text>
              <Text style={styles.helperText}>Selecciona los ingredientes que no deseas. No cambia el precio.</Text>
              {producto.ingredientes.map(ingrediente => {
                const seleccionado = ingredientesRemovidos.includes(ingrediente);
                return (
                  <TouchableOpacity
                    key={ingrediente}
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Sin ${ingrediente}`}
                    accessibilityState={{ checked: seleccionado }}
                    aria-checked={seleccionado}
                    style={[styles.extraRow, seleccionado && styles.extraRowSelected]}
                    onPress={() => setIngredientesRemovidos(actual => seleccionado
                      ? actual.filter(nombre => nombre !== ingrediente)
                      : [...actual, ingrediente])}
                  >
                    <Text style={styles.extraName}>Sin {ingrediente}</Text>
                    <Ionicons name={seleccionado ? 'checkbox' : 'square-outline'} size={24} color={colors.neonOrange} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Cantidad */}
          <View style={styles.quantitySection}>
            <Text style={styles.sectionTitle}>Cantidad</Text>
            <View style={styles.quantityControls}>
              <TouchableOpacity
                onPress={() => setCantidad(Math.max(1, cantidad - 1))}
                style={styles.qtyBtn}
                accessibilityRole="button"
                accessibilityLabel="Quitar una unidad"
              >
                <Ionicons name="remove" size={20} color={colors.textOnSurface} />
              </TouchableOpacity>
              <Text style={styles.quantityText} accessibilityLabel={`Cantidad ${cantidad}`}>{cantidad}</Text>
              <TouchableOpacity
                onPress={() => setCantidad(cantidad + 1)}
                style={styles.qtyBtn}
                accessibilityRole="button"
                accessibilityLabel="Agregar una unidad"
              >
                <Ionicons name="add" size={20} color={colors.textOnSurface} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>${totalPrice.toFixed(2)}</Text>
        </View>
        <Button
          title="Agregar al carrito"
          onPress={handleAddToCart}
          size="lg"
          icon={<Ionicons name="bag-add" size={20} color={colors.background} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#202022',
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { width: '100%', backgroundColor: colors.surfaceLight, position: 'relative' },
  heroControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(24, 23, 22, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.18)',
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: 'rgba(24, 23, 22, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(248, 238, 226, 0.18)',
  },
  heroTagText: { color: colors.textPrimary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  scrollContent: { paddingBottom: 190 },
  image: { width: '100%', height: '100%', backgroundColor: colors.surfaceLight },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  placeholderText: { color: colors.textPrimary, fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  contentCard: {
    marginHorizontal: 12,
    marginTop: -22,
    padding: 20,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  eyebrow: { color: '#9A5E00', fontSize: 10, fontWeight: '900', letterSpacing: 1.1, marginBottom: 6 },
  name: { color: colors.textOnSurface, fontSize: 27, lineHeight: 33, fontWeight: '900' },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surfaceLight,
  },
  priceLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  price: { color: '#9A5E00', fontSize: 25, fontWeight: '900', marginTop: 2 },
  menuBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14, backgroundColor: 'rgba(245,166,35,0.18)' },
  menuBadgeText: { color: '#805000', fontSize: 11, fontWeight: '800' },
  descriptionBlock: { marginBottom: 22 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: colors.textOnSurface, fontSize: 17, fontWeight: '800', marginBottom: 4 },
  description: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
  helperText: { color: colors.textSecondary, fontSize: 12, lineHeight: 17, marginBottom: 10 },
  extrasSection: { marginBottom: 22 },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFCF7',
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 12,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  extraRowSelected: { borderColor: colors.neonOrange, backgroundColor: '#FFF0D4' },
  extraLeft: { flex: 1, paddingRight: 10 },
  extraName: { color: colors.textOnSurface, fontSize: 14, fontWeight: '700' },
  extraDesc: { color: colors.textSecondary, fontSize: 11, lineHeight: 15, marginTop: 3 },
  extraRight: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  extraPrice: { color: colors.neonPink, fontSize: 13, fontWeight: '800' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: { backgroundColor: colors.neonOrange, borderColor: colors.neonOrange },
  quantitySection: { marginBottom: 4 },
  quantityControls: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  qtyBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFCF7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  quantityText: {
    color: colors.textOnSurface,
    fontSize: 21,
    fontWeight: '900',
    minWidth: 32,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 12,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  totalLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  totalValue: { color: '#9A5E00', fontSize: 22, fontWeight: '900' },
  errorText: {
    color: colors.error,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 32,
  },
});
