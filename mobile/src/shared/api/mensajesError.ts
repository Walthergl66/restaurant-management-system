/**
 * Estación Burger — Mensajes de error para el usuario
 *
 * Traduce un error de la API a un texto que una persona sin conocimientos técnicos entienda.
 * Lógica pura (sin React ni red). El texto original del servidor se conserva en `ApiError.message`
 * para la lógica que lo necesita; esto solo decide qué se muestra en pantalla.
 */

export const MENSAJE_SIN_CONEXION =
  'No pudimos conectar con el servidor. Revisa tu conexión a internet e inténtalo de nuevo.';
export const MENSAJE_SESION_EXPIRADA = 'Tu sesión ha expirado. Inicia sesión de nuevo.';
export const MENSAJE_SIN_PERMISO = 'No tienes permiso para realizar esta acción.';
export const MENSAJE_DEMASIADOS_INTENTOS = 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
export const MENSAJE_SERVIDOR = 'Tuvimos un problema de nuestro lado. Inténtalo de nuevo en unos minutos.';
export const MENSAJE_DATOS_INVALIDOS = 'Revisa los datos ingresados e inténtalo de nuevo.';
export const MENSAJE_GENERICO = 'No se pudo completar la acción. Inténtalo de nuevo.';

/** Palabras que delatan un texto pensado para desarrolladores, no para clientes. */
const TECNICO = /\b(jwt|token|bearer|exception|stack|sql|constraint|null|undefined|json|http|urn|api|backend|endpoint|unauthorized|forbidden|bad request|internal server)\b|\bstatus\s*\d{3}\b|\berror\s*\d{3}\b/i;

export interface ErrorApiPlano {
  status: number;
  type: string;
  message: string;
  fieldErrors?: Record<string, string>;
}

function esTecnico(texto: string): boolean {
  return TECNICO.test(texto);
}

/** Mensaje apto para mostrar al usuario final. */
export function mensajeAmigable(error: ErrorApiPlano): string {
  const { status, type, message } = error;
  const texto = (message ?? '').trim();

  if (status === 0) return MENSAJE_SIN_CONEXION;
  // El backend usa el tipo "no-autenticado" también para credenciales incorrectas: solo se trata como
  // sesión vencida cuando el texto está vacío o es técnico.
  if (status === 401 && (texto === '' || esTecnico(texto))) {
    return MENSAJE_SESION_EXPIRADA;
  }
  if (status === 429) return MENSAJE_DEMASIADOS_INTENTOS;
  if (status >= 500) return MENSAJE_SERVIDOR;

  const primerCampo = Object.values(error.fieldErrors ?? {})[0];
  if (primerCampo && !esTecnico(primerCampo)) return primerCampo;

  if (texto !== '' && !esTecnico(texto)) return texto;

  if (status === 403) return MENSAJE_SIN_PERMISO;
  if (status === 400 || status === 422) return MENSAJE_DATOS_INVALIDOS;
  return MENSAJE_GENERICO;
}
