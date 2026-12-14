export { AuthProvider, CuentaSoloWebError, useAuth } from './AuthContext'
export { authService } from './api'
export { puedeAtenderMesas, puedeDespachar, puedeOperarCocina, puedeRepartir, puedeVerEfectivoRepartidores } from './permisos'
export { grupoInicio } from './rutaInicial'
export { etiquetaRol, iniciales } from './perfil'
export { PerfilSheet } from './components/PerfilSheet'
export { confirmarCierreSesion } from './confirmarCierreSesion'
export type { GrupoInicio } from './rutaInicial'
export { PasswordStrength } from './PasswordStrength'
export {
  esCedulaValida,
  esCelularValido,
  esCorreoValido,
  evaluarPassword,
  etiquetaNivel,
} from './validation'
export type { CriteriosPassword, EvaluacionPassword, NivelPassword } from './validation'
export type {
  AuthResponse,
  LoginRequest,
  ReenviarVerificacionRequest,
  RefreshTokenRequest,
  RegistroPendienteResponse,
  RegistroRequest,
  RestablecerPasswordRequest,
  SolicitarRecuperacionRequest,
  StoredAuth,
  UsuarioInfo,
  VerificarEmailRequest,
} from './types'
export { textoEspera, useLimiteEnvios } from './limiteEnvios';
