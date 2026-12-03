import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProductoMenu } from '@/features/menu';
import { useCart } from '@/features/carrito';

export function ProductCard({ producto, onPress }: { producto: ProductoMenu; onPress: () => void }) {
  const { addItem, getItemQuantity } = useCart();
  const quantity = getItemQuantity(producto.id);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${producto.nombre}`} onPress={onPress} style={styles.card}>
    <View style={styles.imageWrap}>{producto.imagenUrl ? <Image source={{ uri: producto.imagenUrl }} style={styles.image} resizeMode="cover" /> : <Ionicons name="fast-food-outline" size={36} color="#A87635" />}{quantity > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{quantity}</Text></View>}</View>
    <View style={styles.content}><Text style={styles.name} numberOfLines={2}>{producto.nombre}</Text><View style={styles.footer}><Text style={styles.price}>${producto.precio.toFixed(2)}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Agregar ${producto.nombre} al carrito`} onPress={e => { e.stopPropagation(); addItem(producto); }} style={styles.add}><Ionicons name="add" size={22} color="#171717" /></Pressable></View></View>
  </Pressable>;
}
const styles = StyleSheet.create({ card: { flex: 1, minWidth: 0, backgroundColor: '#F8EEE2', borderRadius: 16, overflow: 'hidden' }, imageWrap: { height: 125, backgroundColor: '#EFE1D2', alignItems: 'center', justifyContent: 'center' }, image: { width: '100%', height: '100%' }, badge: { position: 'absolute', top: 8, right: 8, minWidth: 24, height: 24, borderRadius: 12, backgroundColor: '#FFA000', alignItems: 'center', justifyContent: 'center' }, badgeText: { color: '#171717', fontWeight: '800', fontSize: 12 }, content: { padding: 12, flex: 1, justifyContent: 'space-between' }, name: { color: '#171717', fontSize: 15, fontWeight: '800' }, footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginTop: 6 }, price: { color: '#171717', fontSize: 15, fontWeight: '600', flexShrink: 1 }, add: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#FFA000', justifyContent: 'center', alignItems: 'center' } });
