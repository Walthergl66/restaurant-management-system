import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import logo from '../../assets/estacion-burger-identidad.png';

export function ClientHeader({ title, showLogo = false, back = false }: { title?: string; showLogo?: boolean; back?: boolean }) {
  const router = useRouter();
  return <View style={styles.header}>
    {back ? <Pressable accessibilityRole="button" accessibilityLabel="Volver al menú" onPress={() => router.replace('/(tabs)')} style={styles.icon}><Ionicons name="arrow-back" size={24} color="#F8EEE2" /></Pressable> : null}
    {showLogo ? <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" /> : <Text style={styles.title}>{title}</Text>}
    {!back && <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" onPress={() => router.push('/profile')} style={styles.icon}><Ionicons name="person-circle-outline" size={32} color="#F8EEE2" /></Pressable>}
  </View>;
}
const styles = StyleSheet.create({
  header: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  logo: { width: 110, height: 54 }, title: { color: '#F8EEE2', fontSize: 25, fontWeight: '800', flex: 1 }, icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
