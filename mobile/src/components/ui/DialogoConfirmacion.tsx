/**
 * Estación Burger — Diálogo de confirmación
 *
 * Misma ventana emergente que los avisos (`Toast`): tarjeta crema centrada con el icono de color
 * que sobresale arriba, más los botones de la confirmación. `DialogoProvider` se monta una vez en
 * el layout raíz y atiende las llamadas a `mostrarDialogo` (ver `dialogo.ts`).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { AlertButton } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { VarianteAlerta } from './Alerta';
import { registrarDialogo, type OpcionesDialogo } from './dialogo';

interface DialogoActivo {
  titulo: string;
  mensaje?: string;
  botones: AlertButton[];
  opciones: OpcionesDialogo;
}

const PALETA: Record<VarianteAlerta, { icono: keyof typeof Ionicons.glyphMap; acento: string }> = {
  error: { icono: 'alert', acento: '#E5484D' },
  aviso: { icono: 'information', acento: '#F5A623' },
  exito: { icono: 'checkmark', acento: '#22A06B' },
};

/** Variante por defecto: una acción destructiva se marca en rojo; lo demás es un aviso. */
export function varianteDialogo(botones: AlertButton[], opciones: OpcionesDialogo): VarianteAlerta {
  if (opciones.variante) return opciones.variante;
  return botones.some(b => b.style === 'destructive') ? 'error' : 'aviso';
}

export function DialogoProvider({ children }: { children: React.ReactNode }) {
  const [dialogo, setDialogo] = useState<DialogoActivo | null>(null);

  useEffect(
    () =>
      registrarDialogo((titulo, mensaje, botones, opciones) =>
        setDialogo({ titulo, mensaje, botones: botones?.length ? botones : [{ text: 'Aceptar' }], opciones: opciones ?? {} }),
      ),
    [],
  );

  return (
    <>
      {children}
      {dialogo && <Ventana {...dialogo} onCerrar={() => setDialogo(null)} />}
    </>
  );
}

function Ventana({ titulo, mensaje, botones, opciones, onCerrar }: DialogoActivo & { onCerrar: () => void }) {
  const variante = varianteDialogo(botones, opciones);
  const paleta = PALETA[variante];
  const progreso = useRef(new Animated.Value(0)).current;
  const cerrando = useRef(false);

  useEffect(() => {
    Animated.spring(progreso, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }).start();
  }, [progreso]);

  const elegir = useCallback(
    (boton?: AlertButton) => {
      if (cerrando.current) return;
      cerrando.current = true;
      Animated.timing(progreso, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => {
        onCerrar();
        boton?.onPress?.();
      });
    },
    [progreso, onCerrar],
  );

  const cancelar = botones.find(b => b.style === 'cancel');
  // Con tres o más botones se apilan; con dos van lado a lado (cancelar a la izquierda).
  const apilados = botones.length > 2;
  const ordenados = apilados ? botones : [...botones].sort((a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel'));

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={() => elegir(cancelar)}>
      <Animated.View style={[styles.capa, { opacity: progreso }]}>
        {/* Tocar fuera equivale a cancelar; sin botón de cancelar no se cierra. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={cancelar ? () => elegir(cancelar) : undefined}
          accessibilityLabel={cancelar ? 'Cancelar' : undefined}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.tarjeta, { transform: [{ scale: progreso.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }]}
        >
          <View style={[styles.icono, { backgroundColor: paleta.acento }]}>
            <Ionicons name={opciones.icono ?? paleta.icono} size={34} color="#FFFFFF" />
          </View>
          <View style={styles.cuerpo}>
            <Text style={styles.titulo}>{titulo}</Text>
            {mensaje ? <Text style={styles.mensaje}>{mensaje}</Text> : null}
          </View>
          <View style={[styles.botones, apilados && styles.botonesApilados]}>
            {ordenados.map((boton, i) => {
              const esCancelar = boton.style === 'cancel';
              const fondo = esCancelar ? 'transparent' : boton.style === 'destructive' ? PALETA.error.acento : paleta.acento;
              return (
                <Pressable
                  key={`${boton.text ?? ''}-${i}`}
                  accessibilityRole="button"
                  onPress={() => elegir(boton)}
                  style={({ pressed }) => [
                    styles.boton,
                    !apilados && styles.botonFila,
                    { backgroundColor: fondo },
                    esCancelar && styles.botonCancelar,
                    pressed && styles.presionado,
                  ]}
                >
                  {/* Sobre el naranja el texto blanco no se lee: va oscuro. */}
                  <Text style={[styles.textoBoton, fondo === PALETA.aviso.acento && styles.textoSobreNaranja, esCancelar && styles.textoCancelar]}>
                    {boton.text ?? 'Aceptar'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const TAMANO_ICONO = 68;

const styles = StyleSheet.create({
  capa: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: 'rgba(10, 10, 10, 0.62)',
  },
  tarjeta: {
    width: '100%',
    maxWidth: 340,
    marginTop: TAMANO_ICONO / 2,
    backgroundColor: '#F8EEE2',
    borderRadius: 26,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 14,
  },
  icono: {
    position: 'absolute',
    top: -TAMANO_ICONO / 2,
    alignSelf: 'center',
    width: TAMANO_ICONO,
    height: TAMANO_ICONO,
    borderRadius: TAMANO_ICONO / 2,
    borderWidth: 6,
    borderColor: '#F8EEE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cuerpo: { alignItems: 'center', paddingHorizontal: 24, paddingTop: TAMANO_ICONO / 2 + 12, paddingBottom: 18 },
  titulo: { color: '#211D1B', fontSize: 19, fontWeight: '800', textAlign: 'center', marginBottom: 6 },
  mensaje: { color: '#5C5048', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  botones: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingBottom: 18 },
  botonesApilados: { flexDirection: 'column' },
  boton: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  botonFila: { flex: 1 },
  botonCancelar: { borderWidth: 1.5, borderColor: '#D4C1AE' },
  presionado: { opacity: 0.8 },
  textoBoton: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', textAlign: 'center' },
  textoSobreNaranja: { color: '#211D1B' },
  textoCancelar: { color: '#5C5048' },
});
