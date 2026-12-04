import React, { type ComponentProps, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/colors';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface OperacionHeaderProps {
  icon: IconName;
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'orange' | 'pink';
  right?: ReactNode;
}

/** Cabecera compacta para las pantallas de operación del restaurante. */
export function OperacionHeader({ icon, title, subtitle, badge, badgeTone = 'orange', right }: OperacionHeaderProps) {
  return (
    <View style={styles.container}>
      <View style={styles.icono}>
        <Ionicons name={icon} size={25} color={colors.neonOrange} />
      </View>
      <View style={styles.textos}>
        <Text style={styles.titulo} numberOfLines={1}>{title}</Text>
        <Text style={styles.subtitulo} numberOfLines={1}>{subtitle}</Text>
      </View>
      {badge ? (
        <View style={[styles.badge, badgeTone === 'pink' ? styles.badgePink : styles.badgeOrange]}>
          {badgeTone === 'pink' && <Ionicons name="notifications-outline" size={13} color={colors.neonPink} />}
          <Text style={[styles.badgeTexto, badgeTone === 'pink' ? styles.badgeTextoPink : styles.badgeTextoOrange]} numberOfLines={1}>
            {badge}
          </Text>
        </View>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  icono: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.neonOrangeAlpha,
    borderWidth: 1,
    borderColor: 'rgba(245, 166, 35, 0.35)',
  },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { color: colors.textPrimary, fontSize: 20, fontWeight: '800' },
  subtitulo: { color: '#C3B9AF', fontSize: 12, fontWeight: '500' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    maxWidth: 106,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 14,
  },
  badgeOrange: { backgroundColor: colors.neonOrangeAlpha },
  badgePink: { backgroundColor: colors.neonPinkAlpha },
  badgeTexto: { fontSize: 11, fontWeight: '800' },
  badgeTextoOrange: { color: colors.neonOrange },
  badgeTextoPink: { color: colors.neonPink },
});
