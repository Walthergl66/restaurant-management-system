/**
 * Estación Burger — Contexto de autenticación
 *
 * Mantiene la sesión en memoria + AsyncStorage y expone
 * login/logout/refresh a toda la app vía useAuth().
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { authService } from './api';
import { authStorage } from '@/shared/storage/authStorage';
import { apiClient } from '@/shared/api/apiClient';
import { ApiError } from '@/shared/api/apiError';
import type { RegistroRequest, StoredAuth, UsuarioInfo } from './types';
import { registrarEnvioLocal } from './limiteEnvios';
import {
  cuentaCambio,
  INTERVALO_VERIFICACION_MS,
  motivoDeRechazo,
  MOTIVOS_CIERRE,
  puedeUsarMovil,
  type MotivoCierre,
} from './sesionCuenta';

/** Se lanza al iniciar sesión con una cuenta de la web (administrador, cajero). */
export class CuentaSoloWebError extends Error {
  constructor() {
    super(MOTIVOS_CIERRE.web);
    this.name = 'CuentaSoloWebError';
  }
}

interface AuthContextType {
  usuario: UsuarioInfo | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  registro: (datos: RegistroRequest) => Promise<void>;
  verificarEmail: (username: string, codigo: string) => Promise<void>;
  reenviarVerificacion: (username: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  /** Aviso de por qué se cerró la sesión sin que el usuario lo pidiera (se muestra en el login). */
  motivoCierre: string | null;
  limpiarMotivoCierre: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [motivoCierre, setMotivoCierre] = useState<string | null>(null);
  const usuarioRef = useRef<UsuarioInfo | null>(null);
  usuarioRef.current = usuario;
  /** Hay una sesión guardada que se está restaurando al abrir la app. */
  const restaurando = useRef(false);

  /** Cierra la sesión por una causa ajena al usuario y deja el aviso para el login. */
  const cerrarPorMotivo = useCallback(async (motivo: MotivoCierre) => {
    const stored = await authStorage.load().catch(() => null);
    if (stored?.refreshToken) {
      await authService.logout(stored.refreshToken).catch(() => {});
    }
    await authStorage.clear();
    apiClient.setAccessToken(null);
    setUsuario(null);
    setMotivoCierre(MOTIVOS_CIERRE[motivo]);
  }, []);

  useEffect(() => {
    apiClient.setOnSessionExpired((detalle) => {
      // Sesión expirada en caliente: limpiar almacenamiento y estado.
      void authStorage.clear();
      apiClient.setAccessToken(null);
      if (usuarioRef.current || restaurando.current) setMotivoCierre(MOTIVOS_CIERRE[motivoDeRechazo(detalle)]);
      setUsuario(null);
    });
    void restoreSession();
  }, []);

  /** Trae la cuenta del backend: aplica un cambio de rol/permisos o cierra si ya no puede usar el móvil. */
  const verificando = useRef(false);
  const verificarCuenta = useCallback(async () => {
    if (verificando.current || !usuarioRef.current) return;
    verificando.current = true;
    try {
      // Si el rol o los permisos cambiaron, el apiClient renueva el acceso y `me` ya trae los nuevos.
      const me = await authService.getMe();
      if (!puedeUsarMovil(me)) {
        await cerrarPorMotivo(me.activo ? 'web' : 'desactivada');
        return;
      }
      if (cuentaCambio(usuarioRef.current, me)) {
        setUsuario(me);
        const vigente = await authStorage.load();
        if (vigente) await authStorage.save({ ...vigente, usuario: me });
      }
    } catch {
      // Sin red o servidor caído: se reintenta en la próxima verificación. Un rechazo de la
      // sesión ya lo atendió el apiClient (onSessionExpired).
    } finally {
      verificando.current = false;
    }
  }, [cerrarPorMotivo]);

  // Mientras haya sesión: verificar cada pocos segundos y al volver la app al primer plano.
  const conSesion = !!usuario;
  useEffect(() => {
    if (!conSesion) return;
    const intervalo = setInterval(() => void verificarCuenta(), INTERVALO_VERIFICACION_MS);
    const suscripcion = AppState.addEventListener('change', estado => {
      if (estado === 'active') void verificarCuenta();
    });
    return () => {
      clearInterval(intervalo);
      suscripcion.remove();
    };
  }, [conSesion, verificarCuenta]);

  /** Restaura la sesión guardada al arrancar la app, validándola contra el backend. */
  const restoreSession = async () => {
    try {
      const stored = await authStorage.load();
      if (!stored) return;
      restaurando.current = true;

      apiClient.setAccessToken(stored.accessToken);
      try {
        // Valida el access token (y refresca internamente si hace falta).
        const me = await authService.getMe();
        if (!puedeUsarMovil(me)) {
          await cerrarPorMotivo(me.activo ? 'web' : 'desactivada');
          return;
        }
        setUsuario(me);
        // Si getMe renovó los tokens, hay que conservar los nuevos: releer el
        // almacenamiento en vez de reescribir los de antes (el refresh token
        // viejo ya está consumido y su reuso revoca toda la familia).
        const vigente = (await authStorage.load()) ?? stored;
        await authStorage.save({
          accessToken: vigente.accessToken,
          refreshToken: vigente.refreshToken,
          usuario: me,
        });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          // Token inválido/caducado y refresh falló: sesión no válida.
          await authStorage.clear();
          apiClient.setAccessToken(null);
          setUsuario(null);
        } else {
          // Error de red u otro: conservar la sesión para uso offline.
          setUsuario(stored.usuario);
        }
      }
    } catch {
      // Sesión corrupta: arrancar sin sesión
      await authStorage.clear().catch(() => {});
      apiClient.setAccessToken(null);
      setUsuario(null);
    } finally {
      restaurando.current = false;
      setLoading(false);
    }
  };

  const login = useCallback(async (username: string, password: string) => {
    const auth = await authService.login({ username, password });
    if (!puedeUsarMovil(auth.usuario)) {
      // Cuenta de la web: se revoca la sesión recién abierta y no se guarda.
      await authService.logout(auth.refreshToken).catch(() => {});
      throw new CuentaSoloWebError();
    }
    setMotivoCierre(null);
    await authStorage.save({
      accessToken: auth.accessToken,
      refreshToken: auth.refreshToken,
      usuario: auth.usuario,
    });
    setUsuario(auth.usuario);
  }, []);

  /**
   * Registro público (RF-45): crea la cuenta pendiente de verificar el correo.
   * No inicia sesión; hay que confirmar el código en la pantalla de verificación.
   */
  const registro = useCallback(async (datos: RegistroRequest) => {
    await authService.registro(datos);
    await registrarEnvioLocal('verificacion', datos.username);
  }, []);

  /** Verifica el correo con el código de 6 dígitos e inicia la sesión (RF-45). */
  const verificarEmail = useCallback(
    async (username: string, codigo: string) => {
      const auth = await authService.verificarEmail(username, codigo);
      await authStorage.save({
        accessToken: auth.accessToken,
        refreshToken: auth.refreshToken,
        usuario: auth.usuario,
      });
      setUsuario(auth.usuario);
    },
    []
  );

  /** Reenvía el código de verificación al correo. */
  const reenviarVerificacion = useCallback(async (username: string) => {
    await authService.reenviarVerificacion(username);
  }, []);

  const logout = useCallback(async () => {
    let stored: StoredAuth | null = null;
    try {
      stored = await authStorage.load();
      if (stored?.refreshToken) {
        await authService.logout(stored.refreshToken);
      }
    } catch {
      // El backend puede no estar disponible: se limpia la sesión local igualmente.
    } finally {
      await authStorage.clear();
      apiClient.setAccessToken(null);
      setUsuario(null);
    }
  }, []);

  const refreshSession = useCallback(async (): Promise<boolean> => {
    const stored = await authStorage.load();
    if (!stored) return false;

    try {
      const auth = await authService.refresh(stored.refreshToken);
      await authStorage.save({
        accessToken: auth.accessToken,
        refreshToken: auth.refreshToken,
        usuario: auth.usuario,
      });
      setUsuario(auth.usuario);
      return true;
    } catch {
      await authStorage.clear();
      setUsuario(null);
      return false;
    }
  }, []);

  // Memoizado: sin esto el value es un objeto nuevo en cada render y
  // re-renderiza a todos los consumidores (login/registro) de forma innecesaria.
  const value = useMemo(
    () => ({
      usuario,
      loading,
      isAuthenticated: !!usuario,
      login,
      registro,
      verificarEmail,
      reenviarVerificacion,
      logout,
      refreshSession,
      motivoCierre,
      limpiarMotivoCierre: () => setMotivoCierre(null),
    }),
    [usuario, loading, login, registro, verificarEmail, reenviarVerificacion, logout, refreshSession, motivoCierre]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
