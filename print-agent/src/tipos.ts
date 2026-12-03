/** Línea de una orden de impresión (espejo de ComandaResponse.ComandaLineaResponse). */
export interface LineaImpresion {
  productoId: number;
  nombreProducto: string;
  cantidad: number;
  /** Uno o varios extras unidos por \u001F (el backend los guarda ordenados). */
  extras?: string | null;
  /** Uno o varios ingredientes removidos unidos por \u001F. */
  ingredientes?: string | null;
  observaciones?: string | null;
  orden: number;
}

/** Espejo del JSON de ImpresionResponse del backend (los campos nulos se omiten). */
export interface OrdenImpresion {
  id: number;
  pedidoCodigo: string;
  numeroComanda: number;
  areaId: number;
  areaNombre: string;
  evento: string;
  intentos: number;
  /** Instante ISO-8601. */
  creadaAt: string;
  /** Ausente si la comanda ya no existe (el backend omite los campos nulos). */
  tipo?: 'ORDEN' | 'CANCELACION';
  canal?: 'SALON' | 'APP';
  mesaNumero?: number;
  entrega?: 'RETIRAR' | 'DOMICILIO';
  reimpresion: boolean;
  lineas?: LineaImpresion[];
}
