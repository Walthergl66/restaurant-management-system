import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ClientHeader } from '@/components/ClientHeader';
import { CartItemRow } from '@/components/CartItemRow';
import { useCart, claveLinea } from '@/features/carrito';

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, totalPrice, clearCart } = useCart();
  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <ClientHeader title="Tu carrito" />
    {items.length === 0 ? <View style={styles.empty}><Ionicons name="bag-outline" size={64} color="#B7AAA0" /><Text style={styles.emptyTitle}>Tu carrito está vacío</Text><Text style={styles.emptyText}>Agrega productos del menú</Text><Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)')} style={styles.emptyButton}><Text style={styles.buttonText}>Ver menú</Text></Pressable></View> : <>
      <View style={styles.actions}><Pressable accessibilityRole="button" onPress={clearCart} style={styles.clear}><Text style={styles.clearText}>Vaciar carrito</Text></Pressable></View>
      <FlatList data={items} renderItem={({ item }) => <CartItemRow item={item} />} keyExtractor={claveLinea} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} />
      <View style={styles.footer}><View style={styles.total}><Text style={styles.totalText}>Subtotal</Text><Text style={styles.totalText}>${totalPrice.toFixed(2)}</Text></View><Pressable accessibilityRole="button" onPress={() => router.push('/checkout')} style={styles.button}><Text style={styles.buttonText}>Continuar</Text></Pressable></View>
    </>}
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#202022' }, actions: { paddingHorizontal: 20, alignItems: 'flex-end' }, clear: { minHeight: 44, justifyContent: 'center' }, clearText: { color: '#F8EEE2', fontSize: 14, textDecorationLine: 'underline' }, list: { paddingHorizontal: 16, paddingBottom: 20 }, footer: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, backgroundColor: '#202022' }, total: { borderTopWidth: 1, borderTopColor: '#77716D', paddingTop: 20, paddingBottom: 22, flexDirection: 'row', justifyContent: 'space-between' }, totalText: { color: '#F8EEE2', fontSize: 20, fontWeight: '800' }, button: { minHeight: 56, borderRadius: 14, backgroundColor: '#FFA000', alignItems: 'center', justifyContent: 'center' }, buttonText: { color: '#171717', fontSize: 17, fontWeight: '800' }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }, emptyTitle: { color: '#F8EEE2', fontSize: 21, fontWeight: '800', marginTop: 20 }, emptyText: { color: '#E4D7CB', marginTop: 8, textAlign: 'center' }, emptyButton: { backgroundColor: '#FFA000', borderRadius: 14, paddingHorizontal: 32, paddingVertical: 15, marginTop: 24 } });
