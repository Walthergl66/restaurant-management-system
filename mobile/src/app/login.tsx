import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Image, TextInput, TouchableOpacity, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/features/auth';
import { ApiError, mensajeDeError } from '@/shared/api/apiError';
import { useToast } from '@/components/ui/Toast';
import logo from '../../assets/estacion-burger-identidad.png';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (error) toast.mostrar({ titulo: 'No pudimos iniciar sesión', mensaje: error });
  }, [error, toast]);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError('Ingresa usuario y contraseña');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await login(username.trim(), password);
      router.replace('/(tabs)');
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.type === 'urn:problem:restaurante:correo-no-verificado'
      ) {
        // La cuenta existe pero falta verificar el correo: llevar al paso 2.
        router.push({
          pathname: '/verificar',
          params: { correo: username.trim().toLowerCase() },
        });
        return;
      }
      setError(mensajeDeError(err, 'No se pudo iniciar sesión. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
          <View style={styles.content}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ayuda" onPress={() => router.push('/ayuda')} style={styles.help}><Ionicons name="help-circle-outline" size={22} color="#FFF8EF" /><Text style={styles.helpText}>¿Ayuda?</Text></TouchableOpacity>
            <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" />
            <Text style={styles.title}>Bienvenido</Text>
            <Text style={styles.subtitle}>Inicia sesión para pedir y seguir tus pedidos.</Text>
            <View style={[styles.field, !!error && styles.fieldError]}><Ionicons name="mail-outline" size={24} color="#171717" /><TextInput accessibilityLabel="Correo o usuario" style={styles.input} placeholder="Correo o usuario" placeholderTextColor="#45413D" value={username} onChangeText={(t) => { setUsername(t); if (error) setError(null); }} autoCapitalize="none" autoCorrect={false} autoComplete="username" /></View>
            <View style={[styles.field, !!error && styles.fieldError]}><Ionicons name="lock-closed-outline" size={24} color="#171717" /><TextInput accessibilityLabel="Contraseña" style={styles.input} placeholder="Contraseña" placeholderTextColor="#45413D" value={password} onChangeText={(t) => { setPassword(t); if (error) setError(null); }} secureTextEntry={!showPassword} autoComplete="current-password" /><TouchableOpacity accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setShowPassword(!showPassword)} style={styles.eye}><Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={23} color="#171717" /></TouchableOpacity></View>
            <TouchableOpacity onPress={() => router.push('/recuperar')} style={styles.forgot}><Text style={styles.helpText}>¿Olvidaste tu contraseña?</Text></TouchableOpacity>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading, busy: loading }} disabled={loading} onPress={handleLogin} style={styles.button}>{loading ? <ActivityIndicator color="#171717" /> : <Text style={styles.buttonText}>Iniciar sesión</Text>}</Pressable>
            <View style={styles.footer}><Text style={styles.helpText}>¿Aún no tienes cuenta?</Text><TouchableOpacity onPress={() => router.push('/registro')} style={styles.linkButton}><Text style={styles.link}>Regístrate</Text></TouchableOpacity></View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' }, scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 24 }, content: { width: '100%', maxWidth: 420, alignSelf: 'center', flex: 1 },
  help: { alignSelf: 'flex-end', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5 }, helpText: { color: '#FFF8EF', fontSize: 15 }, logo: { width: 225, height: 210, alignSelf: 'center', marginVertical: 12 }, title: { fontSize: 27, fontWeight: '800', color: '#FFF8EF', textAlign: 'center' }, subtitle: { color: '#FFF8EF', fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 8, marginBottom: 26 }, field: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8EEE2', borderRadius: 14, paddingLeft: 16, minHeight: 56, marginBottom: 14, borderWidth: 1.5, borderColor: 'transparent' }, fieldError: { borderColor: '#FF8A7A' }, input: { flex: 1, color: '#171717', fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 }, eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, error: { color: '#FFB4A9', marginBottom: 8 }, forgot: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center' }, button: { backgroundColor: '#FFA000', borderRadius: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, buttonText: { color: '#111', fontSize: 17, fontWeight: '800' }, footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: 10 }, linkButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }, link: { color: '#FFAA00', fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
});
