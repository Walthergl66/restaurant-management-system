/**
 * Estación Burger — Verificación de correo (RF-45)
 *
 * Segundo paso del registro: confirma el código de 6 dígitos enviado al
 * correo. Al validarlo el backend emite los tokens y la sesión inicia.
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme/colors';
import { useAuth, textoEspera, useLimiteEnvios } from '@/features/auth';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { mensajeDeError } from '@/shared/api/apiError';

export default function VerificarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { verificarEmail, reenviarVerificacion } = useAuth();
  const { correo } = useLocalSearchParams<{ correo?: string }>();
  const { segundos, registrar } = useLimiteEnvios('verificacion', correo ?? '');

  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (error) toast.mostrar({ mensaje: error });
  }, [error, toast]);

  useEffect(() => {
    if (aviso) toast.mostrar({ variante: 'exito', mensaje: aviso });
  }, [aviso, toast]);

  const handleVerificar = async () => {
    if (!correo) {
      setError('No se pudo identificar el correo; vuelve a registrarte');
      return;
    }
    if (!/^\d{6}$/.test(codigo)) {
      setError('El código debe tener 6 dígitos');
      return;
    }
    setError(null);
    setAviso(null);
    setLoading(true);
    try {
      await verificarEmail(correo, codigo);
      router.replace('/(tabs)');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo verificar el correo. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  const handleReenviar = async () => {
    if (!correo || segundos > 0) return;
    setError(null);
    setAviso(null);
    setReenviando(true);
    try {
      await reenviarVerificacion(correo);
      await registrar();
      setAviso('Si puedes recibir un código, lo enviaremos a tu correo.');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo reenviar el código. Inténtalo de nuevo.'));
    } finally {
      setReenviando(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
      >
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.replace('/login')}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <View style={styles.intro}>
          <View style={styles.iconCircle}>
            <Ionicons name="mail-unread-outline" size={40} color={colors.neonOrange} />
          </View>
          <Text style={styles.title}>VERIFICA TU CORREO</Text>
          <Text style={styles.subtitle}>
            Enviamos un código de 6 dígitos a{'\n'}
            <Text style={styles.correo}>{correo ?? 'tu correo'}</Text>
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label="CÓDIGO"
            placeholder="000000"
            value={codigo}
            onChangeText={(v) => setCodigo(v.replace(/\D/g, ''))}
            icon="keypad-outline"
            keyboardType="number-pad"
            maxLength={6}
            style={styles.codigoInput}
            textAlign="center"
          />

          <Button
            title="VERIFICAR"
            onPress={handleVerificar}
            loading={loading}
            size="lg"
            style={styles.submitButton}
          />

          <TouchableOpacity
            style={styles.resendButton}
            onPress={handleReenviar}
            disabled={reenviando || segundos > 0}
          >
            <Text style={styles.resendText}>
              {reenviando ? 'Enviando…' : segundos > 0 ? `Solicita otro código en ${textoEspera(segundos)}` : '¿No recibiste el código? Reenviar'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  intro: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.neonOrangeAlpha,
    borderWidth: 1,
    borderColor: colors.neonOrange,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    color: colors.neonOrange,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
    textShadowColor: colors.neonOrange,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  correo: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  form: {
    width: '100%',
  },
  codigoInput: {
    letterSpacing: 12,
    fontSize: 24,
    fontWeight: '700',
  },
  submitButton: {
    borderRadius: 14,
    marginTop: 8,
  },
  resendButton: {
    alignSelf: 'center',
    marginTop: 24,
  },
  resendText: {
    color: colors.neonPink,
    fontSize: 14,
    fontWeight: '600',
  },
});
