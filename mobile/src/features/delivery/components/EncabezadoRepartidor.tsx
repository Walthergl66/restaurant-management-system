import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PerfilSheet, useAuth } from '@/features/auth';

export default function EncabezadoRepartidor({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  const insets = useSafeAreaInsets();
  const { usuario } = useAuth();
  const [perfilVisible, setPerfilVisible] = useState(false);
  return <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
    <View style={styles.top}>
      <Image source={require('../../../../assets/login-logo-web.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" />
      <TouchableOpacity onPress={() => setPerfilVisible(true)} accessibilityRole="button" accessibilityLabel="Abrir perfil" style={styles.profile}>
        <Ionicons name="person-circle-outline" size={32} color="#F8EEE2" />
      </TouchableOpacity>
    </View>
    {titulo === 'Mis entregas' && <Text style={styles.greeting}>{usuario?.nombre ? `Hola, ${usuario.nombre}` : 'Hola'}</Text>}
    <Text style={styles.title}>{titulo}</Text>
    <Text style={styles.subtitle}>{subtitulo}</Text>
    <PerfilSheet visible={perfilVisible} onClose={() => setPerfilVisible(false)} />
  </View>;
}
const styles = StyleSheet.create({
  header: { backgroundColor: '#202022', paddingHorizontal: 20, paddingBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 60 },
  logo: { width: 110, height: 54 }, profile: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  greeting: { color: '#F8EEE2', fontSize: 17, fontWeight: '700', marginTop: 6 },
  title: { color: '#F8EEE2', fontSize: 25, fontWeight: '800', marginTop: 4 },
  subtitle: { color: '#E2D5C9', fontSize: 14, marginTop: 5 },
});
