import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, BackHandler } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth, PasswordStrength, esCedulaValida, esCelularValido, esCorreoValido, evaluarPassword } from '@/features/auth';
import { ApiError, firstFieldErrorMessage } from '@/shared/api/apiError';
import logo from '../../assets/login-logo-web.png';

export default function RegistroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { registro } = useAuth();
  const [paso, setPaso] = useState(1);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [cedula, setCedula] = useState('');
  const [celular, setCelular] = useState('');
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRegistro = async () => {
    if (
      !nombre.trim() ||
      !correo.trim() ||
      !cedula.trim() ||
      !celular.trim() ||
      !password
    ) {
      setError('Completa todos los campos');
      return;
    }
    if (!esCorreoValido(correo)) {
      setError('Ingresa un correo válido');
      return;
    }
    if (!esCedulaValida(cedula)) {
      setError('La cédula ecuatoriana no es válida');
      return;
    }
    if (!esCelularValido(celular)) {
      setError('El celular debe tener 10 dígitos y empezar con 09');
      return;
    }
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
      await registro({
        username: correo.trim().toLowerCase(),
        nombre: nombre.trim(),
        cedula: cedula.trim(),
        celular: celular.trim(),
        password,
      });
      router.replace({
        pathname: '/verificar',
        params: { correo: correo.trim().toLowerCase() },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(firstFieldErrorMessage(err.fieldErrors) ?? err.message);
      } else {
        setError('Error al crear la cuenta');
      }
    } finally {
      setLoading(false);
    }
  };

  const volver = React.useCallback(() => { if (paso === 2) { setPaso(1); setError(null); } else { router.back(); } }, [paso, router]);
  useFocusEffect(React.useCallback(() => { const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (paso === 2) { volver(); return true; } return false; }); return () => sub.remove(); }, [paso, volver]));
  const continuar = () => {
    if (!nombre.trim() || !cedula.trim() || !celular.trim()) { setError('Completa todos los campos'); return; }
    if (!esCedulaValida(cedula)) { setError('La cédula ecuatoriana no es válida'); return; }
    if (!esCelularValido(celular)) { setError('El celular debe tener 10 dígitos y empezar con 09'); return; }
    setError(null); setPaso(2);
  };
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
        <View style={styles.content}>
          <View style={styles.header}><TouchableOpacity onPress={volver} accessibilityRole="button" accessibilityLabel="Volver" style={styles.back}><Ionicons name="chevron-back" size={28} color="#FFF8EF" /></TouchableOpacity><Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Estación Burger" /></View>
          <Text style={styles.title}>Registro de cuenta</Text><Text style={styles.subtitle}>Crea tu cuenta en dos pasos.</Text>
          <View style={styles.progress} accessibilityLabel={`Paso ${paso} de 2`}><View style={styles.dot}><Text style={styles.dotText}>1</Text></View><View style={[styles.line, paso === 2 && styles.lineActive]} /><View style={[styles.dot, paso === 1 && styles.dotInactive]}><Text style={[styles.dotText, paso === 1 && styles.dotTextInactive]}>2</Text></View></View><Text style={styles.step}>{paso} de 2</Text>
          <View style={styles.panel}>
            <Text style={styles.panelTitle}>{paso === 1 ? 'Tus datos personales' : 'Datos de acceso'}</Text><Text style={styles.panelSubtitle}>{paso === 1 ? 'Ingresa la información básica para tu cuenta.' : 'Define tu correo y contraseña.'}</Text>
            {paso === 1 ? <>
              <Input placeholder="Nombre" accessibilityLabel="Nombre" value={nombre} onChangeText={setNombre} icon="person-outline" autoCapitalize="words" maxLength={100} />
              <Input placeholder="Cédula" accessibilityLabel="Cédula" value={cedula} onChangeText={setCedula} icon="card-outline" keyboardType="number-pad" maxLength={10} />
              <Input placeholder="Celular" accessibilityLabel="Celular" value={celular} onChangeText={setCelular} icon="call-outline" keyboardType="phone-pad" maxLength={10} />
            </> : <>
              <Input placeholder="Correo" accessibilityLabel="Correo" value={correo} onChangeText={setCorreo} icon="mail-outline" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={50} />
              <Input placeholder="Contraseña" accessibilityLabel="Contraseña" value={password} onChangeText={setPassword} icon="lock-closed-outline" isPassword autoComplete="new-password" maxLength={72} />
              <PasswordStrength password={password} compact />
              <Input placeholder="Confirmar contraseña" accessibilityLabel="Confirmar contraseña" value={confirmar} onChangeText={setConfirmar} icon="lock-closed-outline" isPassword maxLength={72} />
            </>}
            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <Button title={paso === 1 ? 'Continuar' : 'Crear cuenta'} onPress={paso === 1 ? continuar : handleRegistro} loading={loading} style={styles.button} textStyle={styles.buttonText} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#202022' }, scroll: { flexGrow: 1 }, content: { width: '100%', maxWidth: 480, alignSelf: 'center', flex: 1, overflow: 'hidden' }, header: { height: 90, justifyContent: 'center', alignItems: 'center' }, back: { position: 'absolute', left: 16, width: 48, height: 48, justifyContent: 'center', alignItems: 'center' }, logo: { width: 125, height: 82 }, title: { color: '#FFF8EF', fontSize: 26, fontWeight: '800', textAlign: 'center', marginTop: 12 }, subtitle: { color: '#FFF8EF', textAlign: 'center', fontSize: 16, marginTop: 8 }, progress: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', marginTop: 25 }, dot: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFA000', alignItems: 'center', justifyContent: 'center' }, dotInactive: { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#918981' }, dotText: { fontSize: 18, fontWeight: '800', color: '#181818' }, dotTextInactive: { color: '#BEB5AD' }, line: { width: 120, height: 3, backgroundColor: '#E5D1BE' }, lineActive: { backgroundColor: '#FFA000' }, step: { color: '#FFF8EF', textAlign: 'center', fontWeight: '700', fontSize: 16, marginTop: 6, marginBottom: 20 }, panel: { flex: 1, backgroundColor: '#F8EEE2', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 28 }, panelTitle: { color: '#1C1C1C', fontSize: 21, fontWeight: '800' }, panelSubtitle: { color: '#292522', fontSize: 15, marginTop: 8, marginBottom: 24 }, error: { color: '#A51D2D', marginBottom: 12 }, button: { minHeight: 56, borderRadius: 14, backgroundColor: '#FFA000', elevation: 0, shadowOpacity: 0, marginTop: 8 }, buttonText: { fontSize: 17, fontWeight: '800' },
});
