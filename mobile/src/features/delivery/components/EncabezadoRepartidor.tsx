import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PerfilSheet } from '@/features/auth';
import { colors } from '@/theme/colors';

/**
 * Cabecera común de las pestañas del repartidor: logo, título y el ícono de perfil, que abre el panel con los
 * datos de la cuenta y *Cerrar sesión* (el mismo que usan el mesero y la cocina).
 */
export default function EncabezadoRepartidor({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  const insets = useSafeAreaInsets();
  const [perfilVisible, setPerfilVisible] = useState(false);
  const [fontsLoaded] = useFonts({
    KaushanScript: require('../../../../assets/KaushanScript-Regular.ttf'),
  });

  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.headerLeft}>
        <Image
          source={require('../../../../public/Estacion-Burger-Logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Estación Burger"
        />
        <View style={styles.headerTitles}>
          <Text style={[styles.title, fontsLoaded && styles.titleFont]}>{titulo}</Text>
          <Text style={styles.subtitle}>{subtitulo}</Text>
        </View>
      </View>
      <TouchableOpacity
        onPress={() => setPerfilVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Abrir perfil"
        hitSlop={10}
      >
        <Ionicons name="person-circle-outline" size={32} color={colors.textPrimary} />
      </TouchableOpacity>
      <PerfilSheet visible={perfilVisible} onClose={() => setPerfilVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
    backgroundColor: colors.background,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  logo: { width: 38, height: 38 },
  headerTitles: { flex: 1, minWidth: 0 },
  title: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },
  titleFont: { fontFamily: 'KaushanScript' },
  subtitle: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
});
