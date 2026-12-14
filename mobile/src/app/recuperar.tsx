/**
 * Estación Burger — Recuperar contraseña (RF-45)
 *
 * Tres etapas:
 *   1. Solicitar: envía el correo para generar un token de un solo uso.
 *   2. Verificar el código recibido.
 *   3. Restablecer la contraseña.
 *
 * El backend informa si encontró una cuenta para el correo ingresado.
 */

import React, { useEffect, useRef, useState } from 'react';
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
  type TextInputInstance,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { authService, evaluarPassword, PasswordStrength, textoEspera, useLimiteEnvios } from '@/features/auth';
import { useToast } from '@/components/ui/Toast';
import { mensajeDeError } from '@/shared/api/apiError';
import logo from '../../assets/estacion-burger-identidad.png';

type Paso = 'solicitar' | 'verificar' | 'restablecer';

export default function RecuperarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [paso, setPaso] = useState<Paso>('solicitar');
  const [correo, setCorreo] = useState('');
  const { segundos, registrar } = useLimiteEnvios('recuperacion', correo);
  const [token, setToken] = useState('');
  const codigoRef = useRef<TextInputInstance | null>(null);
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (error) toast.mostrar({ mensaje: error });
  }, [error, toast]);

  useEffect(() => {
    if (paso !== 'verificar') return;

    // La transición del Stack en Android puede terminar después del render.
    // Enfocar tras la animación evita que el teclado se abra y pierda el foco.
    const timeout = setTimeout(() => codigoRef.current?.focus(), 350);
    return () => clearTimeout(timeout);
  }, [paso]);

  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);

  const handleSolicitar = async () => {
    const email = correo.trim();
    if (!email) {
      setError('Ingresa tu correo electrónico');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Ingresa un correo electrónico válido');
      return;
    }
    if (segundos > 0) return;
    setError(null);
    setLoading(true);
    try {
      const resultado = await authService.solicitarRecuperacion(email);
      if (!resultado.usuarioEncontrado) {
        toast.mostrar({
          titulo: 'Correo no registrado',
          mensaje: 'No encontramos una cuenta con ese correo. Revisa que esté escrito correctamente.',
        });
        return;
      }
      await registrar();
      setAviso(
        'Si eres cliente o repartidor y tu cuenta puede recibir un código, lo enviaremos a tu correo. Para las demás cuentas, contacta al administrador.'
      );
      setToken('');
      setPaso('verificar');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo solicitar la recuperación. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerificar = async () => {
    if (!/^\d{6}$/.test(token)) {
      setError('Ingresa el código de 6 dígitos');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authService.verificarRecuperacion(correo.trim(), token);
      setAviso(null);
      setPaso('restablecer');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo verificar el código.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRestablecer = async () => {
    if (!evaluarPassword(password).cumple) {
      setError('La contraseña no cumple los requisitos de seguridad');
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
      setError(mensajeDeError(err, 'No se pudo restablecer la contraseña. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  const volver = () => {
    if (loading) return;
    if (paso === 'restablecer') {
      setPaso('verificar');
      setError(null);
      setAviso(null);
      setPassword('');
      setConfirmar('');
    } else if (paso === 'verificar') {
      setPaso('solicitar');
      setError(null);
      setAviso(null);
      setToken('');
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 104 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
        <TouchableOpacity onPress={volver} style={[styles.backButton, { top: insets.top + 8 }]} accessibilityRole="button" accessibilityLabel="Volver">
          <Ionicons name="arrow-back" size={26} color="#FFF8EF" />
        </TouchableOpacity>
        <View style={styles.content}>
          <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" />
          <Text style={styles.title}>{paso === 'solicitar' ? 'Recuperar contraseña' : paso === 'verificar' ? 'Verificar código' : 'Restablecer contraseña'}</Text>
          <Text style={styles.subtitle}>{paso === 'solicitar' ? 'Clientes y repartidores pueden recuperar su contraseña por correo. Para las demás cuentas, contacta al administrador.' : paso === 'verificar' ? aviso || 'Ingresa el código recibido en tu correo.' : 'Ingresa tu nueva contraseña.'}</Text>
          <View style={styles.form}>
            {paso === 'solicitar' ? (
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Correo electrónico" placeholder="Correo electrónico" placeholderTextColor="#45413D" value={correo} onChangeText={setCorreo} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" maxLength={50} />
              </View>
            ) : paso === 'verificar' ? (
              <Pressable
                style={styles.codeInputContainer}
                onPress={() => codigoRef.current?.focus()}
                accessibilityRole="button"
                accessibilityLabel="Ingresar código de recuperación"
              >
                <View style={styles.codeBoxes} pointerEvents="none">
                  {Array.from({ length: 6 }, (_, index) => (
                    <View
                      key={index}
                      style={[styles.codeBox, index === Math.min(token.length, 5) && styles.codeBoxActive]}
                    >
                      <Text style={styles.codeDigit}>{token[index] ?? ''}</Text>
                    </View>
                  ))}
                </View>
                <TextInput
                  ref={codigoRef}
                  style={styles.codeInputOverlay}
                  accessibilityLabel="Código de recuperación, 6 dígitos"
                  accessibilityHint="Ingresa los seis dígitos del código recibido por correo"
                  value={token}
                  onChangeText={value => setToken(value.replace(/[^0-9]/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoCorrect={false}
                  caretHidden
                  underlineColorAndroid="transparent"
                  textContentType="oneTimeCode"
                  selectionColor="transparent"
                />
              </Pressable>
            ) : <>
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Nueva contraseña" placeholder="Nueva contraseña" placeholderTextColor="#45413D" value={password} onChangeText={setPassword} secureTextEntry={!mostrarPassword} autoComplete="new-password" maxLength={72} />
                <TouchableOpacity style={styles.eye} accessibilityRole="button" accessibilityLabel={mostrarPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'} onPress={() => setMostrarPassword(!mostrarPassword)}><Ionicons name={mostrarPassword ? 'eye-outline' : 'eye-off-outline'} size={22} color="#171717" /></TouchableOpacity>
              </View>
              <PasswordStrength password={password} compact />
              <View style={styles.field}>
                <TextInput style={styles.input} accessibilityLabel="Confirmar contraseña" placeholder="Confirmar contraseña" placeholderTextColor="#45413D" value={confirmar} onChangeText={setConfirmar} secureTextEntry={!mostrarConfirmar} autoComplete="new-password" maxLength={72} />
                <TouchableOpacity style={styles.eye} accessibilityRole="button" accessibilityLabel={mostrarConfirmar ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'} onPress={() => setMostrarConfirmar(!mostrarConfirmar)}><Ionicons name={mostrarConfirmar ? 'eye-outline' : 'eye-off-outline'} size={22} color="#171717" /></TouchableOpacity>
              </View>
            </>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading || (paso === 'solicitar' && segundos > 0), busy: loading }} disabled={loading || (paso === 'solicitar' && segundos > 0)} onPress={paso === 'solicitar' ? handleSolicitar : paso === 'verificar' ? handleVerificar : handleRestablecer} style={[styles.button, (loading || (paso === 'solicitar' && segundos > 0)) && styles.disabled]}>
              {loading ? <ActivityIndicator color="#171717" /> : <Text style={styles.buttonText}>{paso === 'solicitar' ? segundos > 0 ? `Solicitar en ${textoEspera(segundos)}` : 'Enviar código' : paso === 'verificar' ? 'Verificar código' : 'Restablecer'}</Text>}
            </Pressable>
            {paso === 'verificar' && <TouchableOpacity style={styles.secondaryLink} accessibilityRole="button" disabled={loading || segundos > 0} onPress={() => { setPaso('solicitar'); setToken(''); setError(null); setAviso(null); }}><Text style={styles.secondaryLinkText}>{segundos > 0 ? `Solicita otro código en ${textoEspera(segundos)}` : 'Solicitar otro código'}</Text></TouchableOpacity>}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#202022' },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'center' },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  backButton: { position: 'absolute', left: 24, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 190, height: 180, alignSelf: 'center', marginBottom: 12 },
  title: { color: '#FFF8EF', textAlign: 'center', fontSize: 27, fontWeight: '800', lineHeight: 33 },
  subtitle: { color: '#FFF8EF', textAlign: 'center', fontSize: 15, lineHeight: 22, marginTop: 12, marginBottom: 28 },
  form: { width: '100%' },
  field: { minHeight: 56, borderRadius: 14, backgroundColor: '#F8EEE2', flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  input: { color: '#171717', fontSize: 16, flex: 1, minWidth: 0, paddingHorizontal: 16, paddingVertical: 12 },
  codeInputContainer: { height: 58, marginBottom: 14, position: 'relative', justifyContent: 'center' },
  codeBoxes: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  codeBox: { flex: 1, maxWidth: 44, height: 50, borderRadius: 10, backgroundColor: '#F8EEE2', borderWidth: 1.5, borderColor: '#655D56', alignItems: 'center', justifyContent: 'center' },
  codeBoxActive: { borderColor: '#FFA000' },
  codeDigit: { color: '#171717', fontSize: 23, fontWeight: '800' },
  codeInputOverlay: { ...StyleSheet.absoluteFill, zIndex: 1, opacity: 0, color: 'transparent', backgroundColor: 'transparent', padding: 0, textAlign: 'center' },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  error: { color: '#FFB4A9', fontSize: 14, marginBottom: 8 },
  button: { minHeight: 56, borderRadius: 14, backgroundColor: '#FFA000', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonText: { color: '#171717', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.7 },
  secondaryLink: { alignSelf: 'center', minHeight: 48, justifyContent: 'center', marginTop: 8 },
  secondaryLinkText: { color: '#FFF8EF', fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
});
