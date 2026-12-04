export type EstadoCaja = 'ABIERTA' | 'CERRADA'

export interface CajaResponse {
  id: number; estado: EstadoCaja; aperturaInicial: number
  cierreEsperado?: number | null; cierreReal?: number | null; diferencia?: number | null
  version?: number | null; abiertaPor?: string | null; cerradaPor?: string | null
  abiertaAt: string; cerradaAt?: string | null
  retiroRecaudacion?: number | null; fondoRestante?: number | null
  fondoSugerido?: number | null; fondoOrigen?: string | null; turnoAnteriorId?: number | null
  ajusteAperturaMontoSugerido?: number | null; ajusteAperturaMotivo?: string | null
}

export interface MovimientoResponse {
  id: number; cajaId: number; tipo: 'INGRESO' | 'EGRESO'; concepto: string
  monto: number; metodo?: string | null; pagoId?: number | null; afectaEfectivo?: boolean | null; created_at: string
}

export interface FondoSugeridoResponse {
  montoSugerido: number | null
  origen: 'TURNO_ANTERIOR' | 'PREDETERMINADO' | 'MANUAL' | string
  turnoAnteriorId: number | null
  fondoPredeterminado: number | null
  cierreAnteriorAt: string | null
  permiteAjuste: boolean
}
