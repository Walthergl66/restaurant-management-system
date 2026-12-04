/**
 * Estación Burger — Servicio de pedidos del cliente
 * Contrato: ClientesController (/api/v1/clientes, autenticado).
 */

import { apiClient } from '@/shared/api/apiClient';
import type {
  CandidatoDireccion,
  CarritoCliente,
  CoberturaPunto,
  CondicionesEntrega,
  ConfirmarPedidoRequest,
  CrearPedidoRequest,
  DireccionCliente,
  MetodoPagoCliente,
  NuevaDireccionRequest,
  NuevoMetodoPagoRequest,
  Page,
  PedidoCliente,
  PinEntrega,
  RutaPreviaEntrega,
  SeguimientoEntrega,
} from './types';

const ENDPOINTS = {
  carrito: '/clientes/carrito',
  pedidos: '/clientes/pedidos',
  pedido: (codigo: string) => `/clientes/pedidos/${codigo}`,
  confirmar: (codigo: string) => `/clientes/pedidos/${codigo}/confirmar`,
  pinEntrega: (codigo: string) => `/clientes/pedidos/${codigo}/pin-entrega`,
  seguimiento: (codigo: string) =>
    `/clientes/pedidos/${codigo}/seguimiento`,
  confirmarRecepcion: (codigo: string) =>
    `/clientes/pedidos/${codigo}/confirmar-recepcion`,
  historial: '/clientes/historial',
  direcciones: '/clientes/direcciones',
  geocodificar: '/clientes/geocodificar',
  condicionesEntrega: '/clientes/entrega/condiciones',
  cobertura: (lat: number, lng: number) => `/clientes/entrega/cobertura?lat=${lat}&lng=${lng}`,
  rutaEntrega: '/clientes/entrega/ruta',
  metodosPago: '/clientes/metodos-pago',
  metodoPago: (id: number) => `/clientes/metodos-pago/${id}`,
} as const;

export const pedidosService = {
  /** Carrito del cliente: borradores (BORRADOR) con total congelado. */
  async getCarrito(): Promise<CarritoCliente> {
    return apiClient.get<CarritoCliente>(ENDPOINTS.carrito);
  },

  /**
   * Crea un pedido en BORRADOR. Idempotente: misma (codigo +
   * idempotencyKey) devuelve el mismo pedido; clave distinta → 409.
   */
  async crearPedido(pedido: CrearPedidoRequest): Promise<PedidoCliente> {
    return apiClient.post<PedidoCliente>(ENDPOINTS.pedidos, pedido);
  },

  /**
   * Confirma el pedido (BORRADOR → CONFIRMADO) congelando el total.
   * Requiere la MISMA idempotencyKey con la que se creó.
   */
  async confirmarPedido(
    codigo: string,
    idempotencyKey: string
  ): Promise<PedidoCliente> {
    const body: ConfirmarPedidoRequest = { idempotencyKey };
    return apiClient.post<PedidoCliente>(ENDPOINTS.confirmar(codigo), body);
  },

  /** Snapshot del estado de un pedido propio (el push en vivo es vía WebSocket). */
  async getPedido(codigo: string): Promise<PedidoCliente> {
    return apiClient.get<PedidoCliente>(ENDPOINTS.pedido(codigo));
  },

  /**
   * PIN que el cliente le dice al repartidor al recibir un domicilio. Solo el dueño y solo mientras el pedido
   * está en curso (404 en otro caso). No se guarda ni se registra.
   */
  async getPinEntrega(codigo: string): Promise<PinEntrega> {
    return apiClient.get<PinEntrega>(ENDPOINTS.pinEntrega(codigo));
  },

  /**
   * Seguimiento logístico y de doble confirmación de un pedido propio.
   * Consulta ligera de respaldo del estado en vivo del socket.
   */
  async getSeguimiento(codigo: string): Promise<SeguimientoEntrega> {
    return apiClient.get<SeguimientoEntrega>(ENDPOINTS.seguimiento(codigo));
  },

  /**
   * Confirma la recepción del pedido por parte del cliente (2.ª de las
   * dos confirmaciones). Idempotente vía header Idempotency-Key: un
   * reintento con la misma clave no duplica la confirmación.
   * 403 si el pedido es ajeno, 422 si el repartidor aún no entregó.
   */
  async confirmarRecepcion(
    codigo: string,
    idempotencyKey: string
  ): Promise<SeguimientoEntrega> {
    return apiClient.request<SeguimientoEntrega>(
      ENDPOINTS.confirmarRecepcion(codigo),
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
      }
    );
  },

  /**
   * Historial paginado del cliente (últimos primeros).
   * El backend limita size a [1, 100].
   */
  async getHistorial(page = 0, size = 20): Promise<Page<PedidoCliente>> {
    return apiClient.get<Page<PedidoCliente>>(
      `${ENDPOINTS.historial}?page=${page}&size=${size}`
    );
  },

  /** Registra una nueva dirección para domicilio. */
  async agregarDireccion(
    direccion: NuevaDireccionRequest
  ): Promise<DireccionCliente> {
    return apiClient.post<DireccionCliente>(
      ENDPOINTS.direcciones,
      direccion
    );
  },

  /** Direcciones activas del cliente (RF-42). */
  async getDirecciones(): Promise<DireccionCliente[]> {
    return apiClient.get<DireccionCliente[]>(ENDPOINTS.direcciones);
  },

  /**
   * Busca candidatos de dirección por texto (geocoding) para el mapa del
   * checkout. El backend reutiliza ORS; la api-key nunca viaja al cliente.
   * Devuelve lista vacía si no hay resultados (se ajusta el marcador a mano).
   */
  async geocodificar(texto: string): Promise<CandidatoDireccion[]> {
    const t = texto.trim();
    if (!t) return [];
    return apiClient.get<CandidatoDireccion[]>(
      `${ENDPOINTS.geocodificar}?texto=${encodeURIComponent(t)}`
    );
  },

  /** Recargo de domicilio y, si el administrador definió una zona, su radio y el punto desde el que se mide. */
  async getCondicionesEntrega(): Promise<CondicionesEntrega> {
    return apiClient.get<CondicionesEntrega>(ENDPOINTS.condicionesEntrega);
  },

  /** ¿Se entrega en este punto del mapa? El backend decide; la app solo lo presenta. */
  async evaluarCobertura(lat: number, lng: number): Promise<CoberturaPunto> {
    return apiClient.get<CoberturaPunto>(ENDPOINTS.cobertura(lat, lng));
  },

  /** Ruta vial estimada del restaurante al punto elegido; la clave de ORS permanece en backend. */
  async previsualizarRutaEntrega(lat: number, lng: number): Promise<RutaPreviaEntrega> {
    return apiClient.post<RutaPreviaEntrega>(ENDPOINTS.rutaEntrega, { lat, lng });
  },

  /** Métodos de pago guardados del cliente (RF-45). */
  async getMetodosPago(): Promise<MetodoPagoCliente[]> {
    return apiClient.get<MetodoPagoCliente[]>(ENDPOINTS.metodosPago);
  },

  /** Guarda un método de pago (solo metadata, nunca PAN/CVV). */
  async agregarMetodoPago(
    metodo: NuevoMetodoPagoRequest
  ): Promise<MetodoPagoCliente> {
    return apiClient.post<MetodoPagoCliente>(ENDPOINTS.metodosPago, metodo);
  },

  /** Elimina (baja lógica) un método de pago guardado. */
  async eliminarMetodoPago(id: number): Promise<void> {
    await apiClient.delete(ENDPOINTS.metodoPago(id));
  },
};
