/**
 * Estación Burger — Alertas flotantes (toasts)
 *
 * `ToastProvider` se monta una vez en el layout raíz; cualquier pantalla usa `useToast()`
 * para mostrar un aviso que flota sobre el contenido, se cierra solo y no desplaza el formulario.
 * Un aviso nuevo reemplaza al anterior.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Alerta, type VarianteAlerta } from './Alerta';

export interface OpcionesToast {
  mensaje: string;
  variante?: VarianteAlerta;
  titulo?: string;
}

interface ToastActivo extends OpcionesToast {
  id: number;
}

interface ToastContextType {
  mostrar: (opciones: OpcionesToast) => void;
  ocultar: () => void;
}

/** Los errores se leen con más calma que una confirmación. */
const DURACION_MS: Record<VarianteAlerta, number> = { error: 5500, aviso: 4500, exito: 3500 };

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastActivo | null>(null);
  const contador = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarTemporizador = () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
  };

  const ocultar = useCallback(() => {
    limpiarTemporizador();
    setToast(null);
  }, []);

  const mostrar = useCallback((opciones: OpcionesToast) => {
    limpiarTemporizador();
    contador.current += 1;
    setToast({ ...opciones, id: contador.current });
    temporizador.current = setTimeout(() => setToast(null), DURACION_MS[opciones.variante ?? 'error']);
  }, []);

  useEffect(() => limpiarTemporizador, []);

  const valor = useMemo(() => ({ mostrar, ocultar }), [mostrar, ocultar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      {toast && (
        <View pointerEvents="box-none" style={[styles.capa, { top: insets.top + 8 }]}>
          <Alerta
            key={toast.id}
            flotante
            mensaje={toast.mensaje}
            variante={toast.variante}
            titulo={toast.titulo}
            onCerrar={ocultar}
            style={styles.tarjeta}
          />
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  capa: { position: 'absolute', left: 16, right: 16, zIndex: 1000, alignItems: 'center' },
  tarjeta: { width: '100%', maxWidth: 480, marginBottom: 0 },
});
