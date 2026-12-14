import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Image, TextInput, TouchableOpacity, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CuentaSoloWebError, useAuth } from '@/features/auth';
import { Alerta } from '@/components/ui/Alerta';
import { ApiError, mensajeDeError } from '@/shared/api/apiError';
import { useToast } from '@/components/ui/Toast';
import logo from '../../assets/estacion-burger-identidad.png';
import saludo from '../../assets/bienvenido-arco.png';

export default function LoginScreen() {
  const router = useRouter();
  const { login, motivoCierre, limpiarMotivoCierre } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const [campoActivo, setCampoActivo] = useState<'usuario' | 'password' | null>(null);

  useEffect(() => {
    if (error) toast.mostrar({ titulo: 'No pudimos iniciar sesión', mensaje: error });
  }, [error, toast]);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      setError('Ingresa usuario y contraseña');
      return;
    }
    setError(null);
    limpiarMotivoCierre();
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
      setError(err instanceof CuentaSoloWebError ? err.message : mensajeDeError(err, 'No se pudo iniciar sesión. Inténtalo de nuevo.'));
    } finally {
      setLoading(false);
    }
  };

  // En pantallas bajas el saludo y el logo se encogen para que todo quepa sin desplazar.
  const { width, height } = useWindowDimensions();
  const escala = Math.min(1, Math.max(0.5, (height - 500) / 300));
  const tamanoLogo = Math.round(TAMANO_LOGO * escala);
  // «Bienvenido» ocupa el mismo ancho que los campos: contenido (máx. 420) menos el relleno y borde de la tarjeta.
  const anchoSaludo = Math.min(width - 48, 420) - 2 * 18 - 2;

  const estiloCampo = (campo: 'usuario' | 'password') => [
    styles.field,
    campoActivo === campo && styles.fieldActivo,
    !!error && styles.fieldError,
  ];

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ayuda" onPress={() => router.push('/ayuda')} style={styles.help}>
            <Ionicons name="help-circle-outline" size={22} color="#FFF8EF" />
            <Text style={styles.helpText}>¿Ayuda?</Text>
          </TouchableOpacity>

          <View style={styles.content}>
            {/* Saludo en arco sobre el logo, en el naranja del pan de la hamburguesa. Es una imagen
                (assets/bienvenido-arco.png, generada con la fuente Kaushan Script) para que se vea igual en
                iOS, Android y web: curvar texto en tiempo real recortaba letras en los teléfonos. */}
            <Image
              source={saludo}
              style={{ width: anchoSaludo, height: anchoSaludo * PROPORCION_SALUDO, marginBottom: 4 * escala }}
              resizeMode="contain"
              accessibilityLabel="Bienvenido"
            />
            <Image source={logo} style={[styles.logo, { width: tamanoLogo, height: tamanoLogo }]} resizeMode="contain" accessibilityLabel="Estación Burger" />

            <View style={styles.card}>
              {motivoCierre ? (
                <Alerta variante="aviso" titulo="Se cerró tu sesión" mensaje={motivoCierre} onCerrar={limpiarMotivoCierre} />
              ) : null}
              <Text style={styles.subtitle}>Inicia sesión para pedir y seguir tus pedidos.</Text>
              <View style={estiloCampo('usuario')}>
                <Ionicons name="mail-outline" size={22} color="#171717" />
                <TextInput
                  accessibilityLabel="Correo o usuario"
                  style={styles.input}
                  placeholder="Correo o usuario"
                  placeholderTextColor="#6F625A"
                  value={username}
                  onChangeText={(t) => { setUsername(t); if (error) setError(null); }}
                  onFocus={() => setCampoActivo('usuario')}
                  onBlur={() => setCampoActivo(null)}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                />
              </View>
              <View style={estiloCampo('password')}>
                <Ionicons name="lock-closed-outline" size={22} color="#171717" />
                <TextInput
                  accessibilityLabel="Contraseña"
                  style={styles.input}
                  placeholder="Contraseña"
                  placeholderTextColor="#6F625A"
                  value={password}
                  onChangeText={(t) => { setPassword(t); if (error) setError(null); }}
                  onFocus={() => setCampoActivo('password')}
                  onBlur={() => setCampoActivo(null)}
                  onSubmitEditing={handleLogin}
                  returnKeyType="go"
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                />
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} onPress={() => setShowPassword(!showPassword)} style={styles.eye}>
                  <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={22} color="#171717" />
                </TouchableOpacity>
              </View>
              <TouchableOpacity accessibilityRole="link" onPress={() => router.push('/recuperar')} style={styles.forgot}>
                <Text style={styles.link}>¿Olvidaste tu contraseña?</Text>
              </TouchableOpacity>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: loading, busy: loading }}
                disabled={loading}
                onPress={handleLogin}
                style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
              >
                {loading ? <ActivityIndicator color="#171717" /> : <Text style={styles.buttonText}>Iniciar sesión</Text>}
              </Pressable>
            </View>

            <View style={styles.footer}>
              <Text style={styles.helpText}>¿Aún no tienes cuenta?</Text>
              <TouchableOpacity accessibilityRole="link" onPress={() => router.push('/registro')} style={styles.linkButton}>
                <Text style={styles.link}>Regístrate</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const TAMANO_LOGO = 170;
/** Alto/ancho de bienvenido-arco.png (generada a alta resolución para verse nítida al ancho de los campos). */
const PROPORCION_SALUDO = 321 / 1234;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 24 },
  help: { alignSelf: 'flex-end', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5 },
  helpText: { color: '#FFF8EF', fontSize: 15 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center', flex: 1, justifyContent: 'center', alignItems: 'center' },
  logo: { marginBottom: 6 },
  card: {
    width: '100%',
    backgroundColor: '#2B2B2E',
    borderWidth: 1,
    borderColor: '#3A3A3E',
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 20,
  },
  subtitle: { color: '#D8CFC4', fontSize: 15, lineHeight: 22, textAlign: 'center', marginBottom: 18 },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8EEE2', borderRadius: 14, paddingLeft: 16, minHeight: 54, marginBottom: 12, borderWidth: 2, borderColor: 'transparent' },
  fieldActivo: { borderColor: '#FFA000' },
  fieldError: { borderColor: '#FF8A7A' },
  input: { flex: 1, color: '#171717', fontSize: 16, paddingHorizontal: 12, paddingVertical: 12, outlineWidth: 0, minWidth: 0 },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  forgot: { alignSelf: 'flex-end', minHeight: 40, justifyContent: 'center' },
  link: { color: '#FFAA00', fontSize: 15, fontWeight: '700' },
  button: { backgroundColor: '#FFA000', borderRadius: 14, minHeight: 54, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  buttonPressed: { backgroundColor: '#E89200' },
  buttonText: { color: '#111', fontSize: 17, fontWeight: '800' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: 16 },
  linkButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 6 },
});
