import { construirTicket } from './ticket.ts';
import type { ApiBackend } from './api.ts';
import type { Impresora } from './printers.ts';
import type { OrdenImpresion } from './tipos.ts';
import { conTimeout } from './tiempo.ts';

export type { ApiBackend } from './api.ts';

export interface DepsAgente {
  api: ApiBackend;
  /** Clave = areaNombre tal como llega del backend. */
  impresoras: Record<string, Impresora>;
  /** Impresora general para las áreas sin entrada en `impresoras`. */
  impresoraPorDefecto?: Impresora;
  reintentoMs: number;
  /** Tope de cada impresión: una impresora colgada no debe bloquear el ciclo (por defecto 15 s). */
  impresionTimeoutMs?: number;
  ahora?: () => number;
  log?: (mensaje: string) => void;
}

/** Resumen legible de una orden para el log: qué es (nueva, reimpresión, cancelación), de qué comanda y para quién. */
export function describirOrden(o: OrdenImpresion): string {
  const clase = !o.tipo ? 'SIN DETALLE' : o.tipo === 'CANCELACION' ? 'CANCELACIÓN' : o.reimpresion ? 'REIMPRESIÓN' : 'NUEVA';
  const destino =
    o.canal === 'SALON' && o.mesaNumero !== undefined ? `Mesa ${o.mesaNumero}`
    : o.entrega === 'DOMICILIO' ? 'Domicilio'
    : o.entrega === 'RETIRAR' ? 'Retiro'
    : null;
  const pedido = o.pedidoCodigo.length <= 8 ? o.pedidoCodigo : o.pedidoCodigo.slice(-6);
  return [clase, `comanda #${o.numeroComanda}`, o.areaNombre, destino, `pedido ${pedido}`].filter(Boolean).join(' · ');
}

function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function crearAgente(deps: DepsAgente): { ciclo(): Promise<void> } {
  const ahora = deps.ahora ?? Date.now;
  const log = deps.log ?? (() => {});
  /** Órdenes con error: no se reintentan localmente hasta esta marca de tiempo. */
  const esperaHasta = new Map<number, number>();
  /** Órdenes ya impresas cuyo `enviado` aún no se pudo confirmar (no se reimprimen). */
  const impresasSinConfirmar = new Set<number>();

  async function reportarError(id: number, motivo: string): Promise<void> {
    esperaHasta.set(id, ahora() + deps.reintentoMs);
    log(`Orden ${id}: ${motivo}`);
    try {
      await deps.api.marcarError(id, motivo);
    } catch (e) {
      log(`Orden ${id}: no se pudo reportar el error al backend (${mensaje(e)})`);
    }
  }

  async function procesar(o: OrdenImpresion): Promise<void> {
    if (!impresasSinConfirmar.has(o.id)) {
      const impresora = deps.impresoras[o.areaNombre] ?? deps.impresoraPorDefecto;
      if (!impresora) {
        await reportarError(o.id, `No hay impresora configurada para el área "${o.areaNombre}"`);
        return;
      }
      try {
        const tope = deps.impresionTimeoutMs ?? 15_000;
        await conTimeout(impresora.imprimir(construirTicket(o)), tope, `La impresora no respondió en ${tope} ms`);
      } catch (e) {
        await reportarError(o.id, `Falló la impresión: ${mensaje(e)}`);
        return;
      }
      impresasSinConfirmar.add(o.id);
    }
    try {
      await deps.api.marcarEnviado(o.id);
      impresasSinConfirmar.delete(o.id);
      esperaHasta.delete(o.id);
      log(`Orden ${o.id} impresa: ${describirOrden(o)}`);
    } catch (e) {
      log(`Orden ${o.id}: impresa, pero no se pudo confirmar al backend (${mensaje(e)}); se confirmará en el siguiente ciclo`);
    }
  }

  return {
    async ciclo() {
      let pendientes: OrdenImpresion[];
      try {
        pendientes = await deps.api.listarPendientes();
      } catch (e) {
        log(`No se pudo consultar el backend: ${mensaje(e)}`);
        return;
      }
      const vigentes = new Set(pendientes.map((o) => o.id));
      for (const id of [...esperaHasta.keys()]) if (!vigentes.has(id)) esperaHasta.delete(id);
      for (const id of [...impresasSinConfirmar]) if (!vigentes.has(id)) impresasSinConfirmar.delete(id);
      // El backend las entrega de la más antigua a la más reciente; se imprime en ese orden.
      for (const o of pendientes) {
        if ((esperaHasta.get(o.id) ?? 0) > ahora()) continue;
        await procesar(o);
      }
    },
  };
}
