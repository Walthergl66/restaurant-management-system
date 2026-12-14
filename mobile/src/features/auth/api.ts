/**
 * Estación Burger — Servicio de autenticación
 * Contrato: POST /api/v1/auth/login | /refresh | /logout, GET /auth/me.
 */

import { apiClient } from '@/shared/api/apiClient';
import type {
  AuthResponse,
  LoginRequest,
  RefreshTokenRequest,
  ReenviarVerificacionRequest,
  RegistroPendienteResponse,
  RegistroRequest,
  RestablecerPasswordRequest,
  SolicitarRecuperacionRequest,
  SolicitarRecuperacionResponse,
  UsuarioInfo,
  VerificarEmailRequest,
} from './types';

const ENDPOINTS = {
  login: '/auth/login',
  refresh: '/auth/refresh',
  logout: '/auth/logout',
  me: '/auth/me',
  registro: '/auth/registro',
  verificarEmail: '/auth/verificar-email',
  reenviarVerificacion: '/auth/reenviar-verificacion',
  solicitarRecuperacion: '/auth/solicitar-recuperacion',
  verificarRecuperacion: '/auth/verificar-recuperacion',
  restablecerPassword: '/auth/restablecer-password',
} as const;

export const authService = {
  /** Inicia sesión y activa el access token en el cliente HTTP. */
  async login(credentials: LoginRequest): Promise<AuthResponse> {
    const auth = await apiClient.post<AuthResponse>(
      ENDPOINTS.login,
      credentials
    );
    apiClient.setAccessToken(auth.accessToken);
    return auth;
  },

  /**
   * Registro público de cliente (RF-45). Crea la cuenta con rol CLIENTE
   * pendiente de verificar el correo; NO inicia sesión (no hay tokens hasta
   * confirmar el código enviado al correo).
   */
  async registro(datos: RegistroRequest): Promise<RegistroPendienteResponse> {
    return apiClient.post<RegistroPendienteResponse>(ENDPOINTS.registro, datos);
  },

  /**
   * Verifica el correo con el código de 6 dígitos (RF-45). Si es válido el
   * backend devuelve tokens y la sesión queda iniciada.
   */
  async verificarEmail(
    username: string,
    codigo: string
  ): Promise<AuthResponse> {
    const body: VerificarEmailRequest = { username, codigo };
    const auth = await apiClient.post<AuthResponse>(
      ENDPOINTS.verificarEmail,
      body
    );
    apiClient.setAccessToken(auth.accessToken);
    return auth;
  },

  /** Reenvía el código de verificación al correo (responde 204). */
  async reenviarVerificacion(username: string): Promise<void> {
    const body: ReenviarVerificacionRequest = { username };
    await apiClient.post(ENDPOINTS.reenviarVerificacion, body);
  },

  /** Solicita recuperar la contraseña y devuelve si la cuenta existe. */
  async solicitarRecuperacion(email: string): Promise<SolicitarRecuperacionResponse> {
    const body: SolicitarRecuperacionRequest = { email };
    return apiClient.post<SolicitarRecuperacionResponse>(ENDPOINTS.solicitarRecuperacion, body);
  },

  /** Comprueba el código sin consumirlo. */
  async verificarRecuperacion(username: string, token: string): Promise<void> {
    await apiClient.post(ENDPOINTS.verificarRecuperacion, { username, token });
  },

  /** Restablece la contraseña con el token de un solo uso (RF-45). */
  async restablecerPassword(
    token: string,
    nuevaPassword: string
  ): Promise<void> {
    const body: RestablecerPasswordRequest = { token, nuevaPassword };
    await apiClient.post(ENDPOINTS.restablecerPassword, body);
  },

  /** Renueva el access token con el refresh token (rotación de familia). */
  async refresh(refreshToken: string): Promise<AuthResponse> {
    const request: RefreshTokenRequest = { refreshToken };
    const auth = await apiClient.post<AuthResponse>(
      ENDPOINTS.refresh,
      request
    );
    apiClient.setAccessToken(auth.accessToken);
    return auth;
  },

  /** Revoca el refresh token en el backend y limpia el token local. */
  async logout(refreshToken: string): Promise<void> {
    try {
      await apiClient.post(ENDPOINTS.logout, { refreshToken });
    } finally {
      apiClient.setAccessToken(null);
    }
  },

  /** Usuario autenticado actual con sus permisos. */
  async getMe(): Promise<UsuarioInfo> {
    return apiClient.get<UsuarioInfo>(ENDPOINTS.me);
  },
};
