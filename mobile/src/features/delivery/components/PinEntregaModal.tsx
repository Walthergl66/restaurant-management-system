import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { colors } from '@/theme/colors';
import { textoACobrar } from '../efectivo';
import { esPinValido, limpiarPin, LONGITUD_PIN } from '../pin';

interface PinEntregaModalProps {
  visible: boolean;
  /** true mientras se verifica el PIN con el servidor. */
  cargando: boolean;
  /** Mensaje del servidor ("PIN incorrecto. Te quedan 4 intentos"...), si lo hay. */
  error: string | null;
  onConfirmar: (pin: string) => void;
  onCerrar: () => void;
  /** Efectivo que debe cobrar al cliente al entregar (domicilio en efectivo); null si ya está pagado. */
  montoACobrar?: number | null;
}

/**
 * Pide al repartidor el PIN de 4 dígitos que le dice el cliente al recibir su pedido. La verificación y el
 * límite de intentos son del backend: aquí solo se teclea y se muestra su respuesta.
 */
export default function PinEntregaModal({ visible, cargando, error, onConfirmar, onCerrar, montoACobrar }: PinEntregaModalProps) {
  const [pin, setPin] = useState('');

  // Cada vez que se abre, empieza en blanco.
  useEffect(() => {
    if (visible) setPin('');
  }, [visible]);

  const bloqueado = !!error && /bloqueado/i.test(error);
  const cobro = textoACobrar(montoACobrar);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
      <KeyboardAvoidingView style={styles.wrapper} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel="Cerrar" />
        <View style={styles.hoja}>
          <View style={styles.asa} />
          <Text style={styles.titulo}>Código de entrega</Text>
          <Text style={styles.texto}>Pídele al cliente su código de {LONGITUD_PIN} dígitos y escríbelo para confirmar la entrega.</Text>

          {cobro && (
            <Text style={styles.cobro} accessibilityLiveRegion="polite">
              {cobro}. Al confirmar la entrega quedas con ese efectivo por rendir al cajero.
            </Text>
          )}

          <TextInput
            style={styles.campo}
            value={pin}
            onChangeText={texto => setPin(limpiarPin(texto))}
            keyboardType="number-pad"
            maxLength={LONGITUD_PIN}
            placeholder="••••"
            placeholderTextColor={colors.textMuted}
            autoFocus
            accessibilityLabel="Código de entrega del cliente"
          />

          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          {bloqueado && (
            <Text style={styles.ayuda}>Si el cliente no puede darte el código, registra una incidencia en la parada.</Text>
          )}

          <Button
            title="Confirmar entrega"
            onPress={() => onConfirmar(pin)}
            disabled={!esPinValido(pin) || bloqueado}
            loading={cargando}
            size="lg"
          />
          <Button title="Cancelar" onPress={onCerrar} variant="ghost" disabled={cargando} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, justifyContent: 'flex-end' },
  fondo: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  hoja: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 32,
    gap: 14,
  },
  asa: { alignSelf: 'center', width: 44, height: 4, borderRadius: 2, backgroundColor: colors.surfaceBorder },
  titulo: { color: colors.textOnSurface, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  texto: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  campo: {
    backgroundColor: colors.surfaceLight,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    color: colors.textOnSurface,
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: 14,
    textAlign: 'center',
    paddingVertical: 14,
  },
  cobro: { color: colors.neonOrange, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  error: { color: colors.neonPink, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  ayuda: { color: colors.textSecondary, fontSize: 12, textAlign: 'center' },
});
