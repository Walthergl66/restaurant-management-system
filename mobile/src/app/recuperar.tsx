/**
 * Estación Burger — Recuperar contraseña (RF-45)
 *
 * Dos pasos:
 *   1. Solicitar: envía el usuario para generar un token de un solo uso.
 *   2. Restablecer: el usuario ingresa el código recibido + nueva contraseña.
 *
 * El backend responde igual exista o no el usuario (no filtra existencia).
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
  Image,
  TextInput,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { authService } from '@/features/auth';
import { useToast } from '@/components/ui/Toast';
import { mensajeDeError } from '@/shared/api/apiError';
import logo from '../../assets/estacion-burger-identidad.png';

type Paso = 'solicitar' | 'restablecer';

export default function RecuperarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [paso, setPaso] = useState<Paso>('solicitar');
  const [username, setUsername] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (error) toast.mostrar({ mensaje: error });
  }, [error, toast]);
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  const handleSolicitar = async () => {
    if (!username.trim()) {
      setError('Ingresa tu usuario');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authService.solicitarRecuperacion(username.trim());
      setAviso(
        'Si el usuario existe, se generó un código de recuperación. Ingrésalo aquí abajo.'
      );
      setPaso('restablecer');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo solicitar la recuperación. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRestablecer = async () => {
    if (!token.trim()) {
      setError('Ingresa el código de recuperación');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (password !== confirmar) {
      setError('Las contraseñas no coinciden');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authService.restablecerPassword(token.trim(), password);
      setAviso(null);
      router.replace('/login');
    } catch (err) {
      setError(mensajeDeError(err, 'El código es inválido o ya expiró.'));
    } finally {
      setLoading(false);
    }
  };

  const volver = () => {
    if (paso === 'restablecer') {
      setPaso('solicitar');
      setError(null);
      setAviso(null);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
        <View style={styles.content}>
          <TouchableOpacity onPress={volver} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Volver">
            <Ionicons name="arrow-back" size={26} color="#FFF8EF" />
          </TouchableOpacity>
          <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" />
          <Text style={styles.title}>{paso === 'solicitar' ? 'Recuperar contraseña' : 'Restablecer contraseña'}</Text>
          <Text style={styles.subtitle}>{paso === 'solicitar' ? 'Ingresa tu correo o usuario.' : aviso}</Text>
          <View style={styles.form}>
            {paso === 'solicitar' ? (
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Correo o usuario" placeholder="Correo o usuario" placeholderTextColor="#45413D" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" maxLength={50} />
              </View>
            ) : <>
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Código de recuperación" placeholder="Código de recuperación" placeholderTextColor="#45413D" value={token} onChangeText={value => setToken(value.replace(/[^0-9]/g, '').slice(0, 8))} keyboardType="number-pad" maxLength={8} autoCorrect={false} />
              </View>
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Nueva contraseña" placeholder="Nueva contraseña" placeholderTextColor="#45413D" value={password} onChangeText={setPassword} secureTextEntry={!mostrarPassword} autoComplete="new-password" maxLength={72} />
                <TouchableOpacity style={styles.eye} accessibilityRole="button" accessibilityLabel={mostrarPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'} onPress={() => setMostrarPassword(!mostrarPassword)}><Ionicons name={mostrarPassword ? 'eye-outline' : 'eye-off-outline'} size={22} color="#171717" /></TouchableOpacity>
              </View>
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Confirmar contraseña" placeholder="Confirmar contraseña" placeholderTextColor="#45413D" value={confirmar} onChangeText={setConfirmar} secureTextEntry={!mostrarConfirmar} autoComplete="new-password" maxLength={72} />
                <TouchableOpacity style={styles.eye} accessibilityRole="button" accessibilityLabel={mostrarConfirmar ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'} onPress={() => setMostrarConfirmar(!mostrarConfirmar)}><Ionicons name={mostrarConfirmar ? 'eye-outline' : 'eye-off-outline'} size={22} color="#171717" /></TouchableOpacity>
              </View>
            </>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading, busy: loading }} disabled={loading} onPress={paso === 'solicitar' ? handleSolicitar : handleRestablecer} style={[styles.button, loading && styles.disabled]}>
              {loading ? <ActivityIndicator color="#171717" /> : <Text style={styles.buttonText}>{paso === 'solicitar' ? 'Enviar código' : 'Restablecer'}</Text>}
            </Pressable>
            {paso === 'restablecer' && <TouchableOpacity style={styles.secondaryLink} accessibilityRole="button" onPress={() => { setPaso('solicitar'); setError(null); setAviso(null); }}><Text style={styles.secondaryLinkText}>Solicitar otro código</Text></TouchableOpacity>}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#202022' },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  backButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 190, height: 180, alignSelf: 'center', marginBottom: 12 },
  title: { color: '#FFF8EF', textAlign: 'center', fontSize: 27, fontWeight: '800', lineHeight: 33 },
  subtitle: { color: '#FFF8EF', textAlign: 'center', fontSize: 15, lineHeight: 22, marginTop: 12, marginBottom: 28 },
  form: { width: '100%' },
  field: { minHeight: 56, borderRadius: 14, backgroundColor: '#F8EEE2', flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  input: { color: '#171717', fontSize: 16, flex: 1, minWidth: 0, paddingHorizontal: 16, paddingVertical: 12 },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#FFB4A9', fontSize: 14, marginBottom: 8 },
  button: { minHeight: 56, borderRadius: 14, backgroundColor: '#FFA000', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonText: { color: '#171717', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.7 },
  secondaryLink: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', marginTop: 8 },
  secondaryLinkText: { color: '#FFF8EF', fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
});
