import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductoMenu } from '@/features/menu';
import { useCart } from '@/features/carrito';

export function ProductCard({ producto, onPress }: { producto: ProductoMenu; onPress: () => void }) {
  const { addItem, getItemQuantity } = useCart();
  const quantity = getItemQuantity(producto.id);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ver detalle de ${producto.nombre}`}
        onPress={onPress}
      >
        <View style={styles.imageWrap}>
          {producto.imagenUrl ? (
            <Image source={{ uri: producto.imagenUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <Ionicons name="fast-food-outline" size={36} color="#A87635" />
          )}
          {quantity > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{quantity}</Text>
            </View>
          )}
        </View>
        <View style={styles.content}>
          <Text style={styles.name} numberOfLines={2}>{producto.nombre}</Text>
          {!!producto.descripcion?.trim() && (
          <Text style={styles.description} numberOfLines={1}>{producto.descripcion.trim()}</Text>
          )}
        </View>
      </Pressable>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver detalle de ${producto.nombre}`}
          accessibilityHint="Abre la ficha con la imagen, descripción y opciones del producto"
          onPress={onPress}
          style={styles.pricePressable}
        >
          <View>
            <Text style={styles.price}>${producto.precio.toFixed(2)}</Text>
            <Text style={styles.detailHint}>Ver detalle</Text>
          </View>
          <Ionicons name="chevron-forward" size={15} color="#805000" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Agregar ${producto.nombre} al carrito`}
          accessibilityHint="Agrega una unidad sin abrir el detalle del producto"
          onPress={() => addItem(producto)}
          hitSlop={4}
          style={({ pressed }) => [styles.add, pressed && styles.addPressed]}
        >
          <Ionicons name="add" size={22} color="#171717" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#F8EEE2',
    borderRadius: 16,
    overflow: 'hidden',
  },
  imageWrap: {
    height: 104,
    backgroundColor: '#EFE1D2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFA000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#171717', fontWeight: '800', fontSize: 12 },
  content: { paddingHorizontal: 10, paddingTop: 9, gap: 4 },
  name: { color: '#171717', fontSize: 14, lineHeight: 18, fontWeight: '800' },
  description: { color: '#6F625A', fontSize: 11, lineHeight: 14 },
  footer: {
    minHeight: 48,
    paddingHorizontal: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  pricePressable: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 5 },
  price: { color: '#171717', fontSize: 14, fontWeight: '700', flexShrink: 1 },
  detailHint: { color: '#805000', fontSize: 10, fontWeight: '800', marginTop: 1 },
  add: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFA000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});
