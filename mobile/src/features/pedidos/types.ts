/**
 * Estación Burger — Tipos de pedidos del cliente
 * Contrato: ClientesController + SPI del backend (com.restaurante.clientes).
 *
 * - CrearPedidoClienteRequest / ConfirmarPedidoClienteRequest (requests)
 * - PedidoClienteSPI / CarritoClienteSPI / DireccionClienteSPI (respuestas)
 * - Page<T> de Spring Data (historial paginado)
 *
 * El backend serializa BigDecimal como número JSON (dinero siempre number).
 */

/** ExtraSPI — extra dentro de una línea de pedido. */
export interface ExtraLinea {
  extraId: number;
  nombre: string;
  precio: number;
}

/** LineaSPI — línea de pedido en la vista congelada. */
export interface LineaPedido {
  productoId: number;
  nombre: string;
  precio: number;
  cantidad: number;
  subtotal: number;
  extras: ExtraLinea[];
}

/**
 * PedidoClienteSPI — vista congelada del pedido.
 * Nunca expone idempotencyKey, clienteId ni direccionId.
 */
export interface PedidoCliente {
  codigo: string;
  estado: string;
  metodoPago: string;
  metodoEntrega: string;
  /** Suma de líneas (sin recargo de entrega). */
  subtotal: number;
  /** Recargo de entrega: $1.50 en DOMICILIO, 0 en RETIRAR. Congelado al confirmar. */
  costoEntrega: number;
  total: number;
  lineas: LineaPedido[];
  creadoAt: string;
  actualizadoAt: string;
  version: number;
}

/** CarritoClienteSPI — borradores del cliente con total congelado. */
export interface CarritoCliente {
  borradores: PedidoCliente[];
  total: number;
  totalItems: number;
}

/** ItemRequest — línea al crear el pedido. */
export interface ItemPedidoRequest {
  productoId: number;
  cantidad: number;
  extraIds?: number[];
  ingredientesRemovidos?: string[];
  observaciones?: string;
}

/** CrearPedidoClienteRequest — crear pedido en BORRADOR (idempotente). */
export interface CrearPedidoRequest {
  codigo: string;
  metodoPago: string;
  metodoEntrega: string;
  direccionId?: number | null;
  idempotencyKey: string;
  items: ItemPedidoRequest[];
}

/** ConfirmarPedidoClienteRequest — confirmar con la MISMA clave (RF-24/25). */
export interface ConfirmarPedidoRequest {
  idempotencyKey: string;
}

/** Fase logística de la entrega (recorrido del repartidor). */
export type FaseLogistica =
  | 'SIN_ASIGNAR'
  | 'ASIGNADO'
  | 'EN_CAMINO'
  | 'ENTREGADO_POR_REPARTIDOR'
  | 'FALLIDA';

/** Fase de la doble confirmación de entrega. */
/** PIN de entrega de un domicilio (solo para su dueño): `GET /clientes/pedidos/{codigo}/pin-entrega`. */
export interface PinEntrega {
  pin: string;
  /** El repartidor agotó los intentos: el restaurante debe restablecerlo. */
  bloqueado: boolean;
}

export type FaseConfirmacion =
  | 'SIN_CONFIRMAR'
  | 'PENDIENTE_CONFIRMACION_CLIENTE'
  | 'VERIFICADA'
  | 'FALLIDA';

/**
 * SeguimientoEntregaSPI — estado logístico y de doble confirmación de la
 * entrega de un pedido (espejo exacto del SPI del backend).
 * GET /api/v1/clientes/pedidos/{codigo}/seguimiento
 */
export interface SeguimientoEntrega {
  tieneEntrega: boolean;
  faseLogistica: FaseLogistica;
  faseConfirmacion: FaseConfirmacion;
  repartidorConfirmoAt: string | null;
  clienteConfirmoAt: string | null;
  entregaVerificada: boolean;
}

/** NuevaDireccionClienteRequest — alta de dirección para domicilio. */
export interface NuevaDireccionRequest {
  etiqueta: string;
  direccion: string;
  telefono?: string;
  observaciones?: string;
  referencia?: string;
  /** Coordenadas confirmadas del marcador (opcionales, A1). */
  lat?: number;
  lng?: number;
}

/** DireccionClienteSPI — dirección del cliente. */
export interface DireccionCliente {
  id: number;
  clienteId: number;
  etiqueta: string;
  direccion: string;
  telefono: string | null;
  observaciones: string | null;
  referencia: string | null;
  /** Coordenadas confirmadas del marcador (null en direcciones antiguas). */
  lat: number | null;
  lng: number | null;
  activa: boolean;
  creadoAt: string;
}

/** Condiciones de entrega a domicilio (`GET /clientes/entrega/condiciones`). */
export interface CondicionesEntrega {
  recargoDomicilio: number;
  tipoCobertura?: 'DESACTIVADA' | 'RADIO' | 'POLIGONO' | 'NO_CONFIGURADA';
  entregasHabilitadas?: boolean;
  radioKm?: number | null;
  origenLat?: number | null;
  origenLng?: number | null;
  zonasGeojson?: any;
  metodosPagoHabilitados?: string[];
}

/** Resultado de cobertura para un punto. */
export interface CoberturaPunto {
  available: boolean;
  reason: 'WITHIN_COVERAGE' | 'OUTSIDE_COVERAGE' | 'DELIVERY_DISABLED' | 'COVERAGE_NOT_CONFIGURED' | 'INVALID_LOCATION';
  message: string;
  dentro: boolean;
  distanciaKm?: number | null;
  radioKm?: number | null;
}

/** Ruta vial estimada para la pantalla de selección de domicilio. */
export interface RutaPreviaEntrega {
  geometria: string;
  distanciaM: number;
  duracionS: number;
  origenLat: number;
  origenLng: number;
}

/**
 * Candidato de geocoding para el mapa del checkout (descripción + coords).
 * Contrato: GET /api/v1/clientes/geocodificar?texto=... del backend, que
 * reutiliza ORS sin exponer la api-key al cliente.
 */
export interface CandidatoDireccion {
  descripcion: string;
  lat: number;
  lng: number;
}

/** MetodoPagoClienteSPI — método de pago guardado (solo metadata). */
export interface MetodoPagoCliente {
  id: number;
  clienteId: number;
  tipo: string;
  alias: string;
  ultimos4: string | null;
  predeterminado: boolean;
  creadoAt: string;
}

/** NuevoMetodoPagoClienteRequest — alta de un método de pago guardado. */
export interface NuevoMetodoPagoRequest {
  tipo: string;
  alias: string;
  ultimos4?: string;
  predeterminado?: boolean;
}

/** Page<T> de Spring Data (respuesta paginada del historial). */
export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}
