import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ClientHeader } from '@/components/ClientHeader';
import { ProductCard } from '@/components/ProductCard';
import { useAuth } from '@/features/auth';
import { menuService } from '@/features/menu';
import type { MenuDto, ProductoMenu } from '@/features/menu';

export default function MenuScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { usuario } = useAuth();
  const [menu, setMenu] = useState<MenuDto | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadMenu = useCallback(async () => {
    try { setError(null); setMenu(await menuService.getMenu()); }
    catch (err) { setError(err instanceof Error ? err.message : 'Error al cargar el menú'); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { void loadMenu(); }, [loadMenu]);
  const productos = menu?.categorias.flatMap(c => c.productos) ?? [];
  const filtered = selectedCategory === null ? productos : menu?.categorias.find(c => c.id === selectedCategory)?.productos ?? [];
  const destacado = selectedCategory === null ? (productos.find(p => p.imagenUrl) ?? productos[0]) : undefined;
  const grid = destacado ? filtered.filter(p => p.id !== destacado.id) : filtered;
  const open = (producto: ProductoMenu) => router.push(`/producto/${producto.id}`);
  return <View style={[styles.screen, { paddingTop: insets.top }]}>
    <ClientHeader showLogo />
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#FFA000" /></View> : error ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void loadMenu(); }} style={styles.retry}><Text style={styles.buttonText}>Reintentar</Text></Pressable></View> :
    <FlatList data={grid} numColumns={2} keyExtractor={p => String(p.id)} columnWrapperStyle={styles.row} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadMenu(); }} tintColor="#FFA000" />} renderItem={({ item }) => <ProductCard producto={item} onPress={() => open(item)} />} ListHeaderComponent={<>
      <Text style={styles.greeting}>{usuario?.nombre ? `Hola, ${usuario.nombre}` : 'Hola'}</Text>
      <Text style={styles.heading}>¿Qué te gustaría pedir?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedCategory === null }} onPress={() => setSelectedCategory(null)} style={[styles.chip, selectedCategory === null && styles.chipActive]}><Text style={styles.chipText}>Todos</Text></Pressable>
        {menu?.categorias.map(c => <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: selectedCategory === c.id }} onPress={() => setSelectedCategory(c.id)} style={[styles.chip, selectedCategory === c.id && styles.chipActive]}><Text style={styles.chipText}>{c.nombre}</Text></Pressable>)}
      </ScrollView>
      {destacado && <Pressable accessibilityRole="button" accessibilityLabel={`Ver ${destacado.nombre}`} onPress={() => open(destacado)} style={styles.featured}>
        <View style={styles.featuredImage}>{destacado.imagenUrl ? <Image source={{ uri: destacado.imagenUrl }} style={styles.image} resizeMode="cover" /> : <Ionicons name="fast-food-outline" size={48} color="#A87635" />}</View>
        <View style={styles.featuredDetails}><Text style={styles.featuredName} numberOfLines={3}>{destacado.nombre}</Text><Text style={styles.price}>${destacado.precio.toFixed(2)}</Text><View style={styles.featuredButton}><Text style={styles.buttonText}>Ver producto</Text></View></View>
      </Pressable>}
    </>} ListEmptyComponent={!destacado ? <Text style={styles.empty}>No hay productos disponibles.</Text> : undefined} />}
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }, error: { color: '#F8EEE2', textAlign: 'center' }, retry: { backgroundColor: '#FFA000', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 16 }, list: { paddingHorizontal: 16, paddingBottom: 24 }, greeting: { color: '#F8EEE2', fontSize: 20, fontWeight: '700', marginTop: 4 }, heading: { color: '#F8EEE2', fontSize: 24, fontWeight: '800', marginTop: 4 }, categories: { gap: 8, paddingVertical: 20 }, chip: { minHeight: 44, borderRadius: 24, backgroundColor: '#F8EEE2', justifyContent: 'center', paddingHorizontal: 18 }, chipActive: { backgroundColor: '#FFA000' }, chipText: { color: '#171717', fontSize: 14, fontWeight: '700' }, featured: { height: 176, maxHeight: 176, flexShrink: 0, borderRadius: 18, backgroundColor: '#F8EEE2', flexDirection: 'row', overflow: 'hidden', marginBottom: 14 }, featuredImage: { width: '50%', height: 176, flexGrow: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFE1D2' }, image: { width: '100%', height: '100%' }, featuredDetails: { width: '50%', height: 176, flexGrow: 0, minWidth: 0, padding: 12, justifyContent: 'center', gap: 8 }, featuredName: { color: '#171717', fontSize: 17, fontWeight: '800' }, price: { color: '#171717', fontSize: 16, fontWeight: '600' }, featuredButton: { backgroundColor: '#FFA000', paddingVertical: 9, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center' }, buttonText: { color: '#171717', fontSize: 14, fontWeight: '800' }, row: { gap: 12, marginBottom: 12 }, empty: { color: '#E8DDD0', textAlign: 'center', paddingVertical: 36 },
});
