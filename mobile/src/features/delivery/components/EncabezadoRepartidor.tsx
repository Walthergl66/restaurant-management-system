import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PerfilSheet, useAuth } from '@/features/auth';

export default function EncabezadoRepartidor({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  const insets = useSafeAreaInsets();
  const { usuario } = useAuth();
  const [perfilVisible, setPerfilVisible] = useState(false);
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <Image
          source={require('../../../../assets/estacion-burger-identidad.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Estación Burger"
        />
        <TouchableOpacity
          onPress={() => setPerfilVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          style={styles.profile}
        >
          <Ionicons name="person-circle-outline" size={32} color="#F8EEE2" />
        </TouchableOpacity>
      </View>
      {titulo === 'Mis entregas' && (
        <Text style={styles.greeting} numberOfLines={1}>
          {usuario?.nombre ? `Hola, ${usuario.nombre}` : 'Hola'}
        </Text>
      )}
      <Text style={styles.title}>{titulo}</Text>
      <Text style={styles.subtitle}>{subtitulo}</Text>
      <PerfilSheet visible={perfilVisible} onClose={() => setPerfilVisible(false)} />
    </View>
  );
}
const styles = StyleSheet.create({
  header: { backgroundColor: '#202022', paddingHorizontal: 18, paddingBottom: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50 },
  logo: { width: 92, height: 46 },
  profile: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  greeting: { color: '#E2D5C9', fontSize: 15, fontWeight: '600', marginTop: 4 },
  title: { color: '#F8EEE2', fontSize: 23, fontWeight: '800', marginTop: 2 },
  subtitle: { color: '#BEB1A7', fontSize: 13, marginTop: 3 },
});
