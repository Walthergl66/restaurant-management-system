import iconv from 'iconv-lite';
import type { OrdenImpresion } from './tipos.ts';

const ANCHO = 32; // POS58C3: 58 mm, 32 columnas en tamaÃ±o normal
const SEP = '\u001F'; // separador con que el backend une varios extras/ingredientes

// Comandos ESC/POS
const ESC = 0x1b;
const GS = 0x1d;
const INICIAR = [ESC, 0x40]; // ESC @
const TABLA_CP858 = [ESC, 0x74, 19]; // ESC t 19 (PC858)
const alinear = (n: 0 | 1) => [ESC, 0x61, n]; // ESC a
const negrita = (on: boolean) => [ESC, 0x45, on ? 1 : 0]; // ESC E
const tamano = (n: 0x00 | 0x01 | 0x11) => [GS, 0x21, n]; // GS !
const CORTE = [GS, 0x56, 0x00]; // GS V 0

/**
 * Parte un texto en lÃ­neas de como mÃ¡ximo `ancho` columnas sin partir palabras
 * (una palabra mÃ¡s larga que la lÃ­nea se corta). Las lÃ­neas de continuaciÃ³n
 * llevan `sangria` espacios al inicio, contados dentro del ancho.
 */
export function partirLinea(texto: string, ancho = ANCHO, sangria = 0): string[] {
  const lineas: string[] = [];
  let actual = '';
  const margen = () => (lineas.length === 0 ? '' : ' '.repeat(sangria));
  const disponible = () => Math.max(1, ancho - margen().length);

  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let resto = palabra;
    while (resto.length > disponible()) {
      if (actual) {
        lineas.push(margen() + actual);
        actual = '';
      }
      lineas.push(margen() + resto.slice(0, disponible()));
      resto = resto.slice(disponible());
    }
    if (!actual) actual = resto;
    else if (actual.length + 1 + resto.length <= disponible()) actual += ' ' + resto;
    else {
      lineas.push(margen() + actual);
      actual = resto;
    }
  }
  if (actual || lineas.length === 0) lineas.push(margen() + actual);
  return lineas;
}

const dosDigitos = (n: number) => String(n).padStart(2, '0');

/** dd/MM/yyyy HH:mm en la zona horaria del equipo. */
function formatearFecha(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${dosDigitos(d.getDate())}/${dosDigitos(d.getMonth() + 1)}/${d.getFullYear()} `
    + `${dosDigitos(d.getHours())}:${dosDigitos(d.getMinutes())}`;
}

/** Quita caracteres de control para que un texto del pedido no inyecte comandos. */
const limpiar = (s: string) => s.replace(/[\u0000-\u001F\u007F]/g, ' ');

/** Divide "a\u001Fb" en ["a", "b"] sin vacÃ­os. */
const partes = (s?: string | null) =>
  (s ?? '').split(SEP).map((p) => limpiar(p).trim()).filter(Boolean);

/** Construye los bytes ESC/POS del ticket (sin precios) para una orden de impresi��n. */
export function construirTicket(orden: OrdenImpresion): Uint8Array {
  const trozos: Uint8Array[] = [];
  const bytes = (...b: number[][]) => trozos.push(Uint8Array.from(b.flat()));
  // iconv sustituye por '?' lo que CP858 no puede representar; nunca lanza.
  const texto = (s: string) => trozos.push(iconv.encode(s, 'cp858'));
  const linea = (s = '') => texto(s + '\n');

  bytes(INICIAR, TABLA_CP858);

  bytes(alinear(1), negrita(true));
  linea('ESTACION BURGER');
  linea('COMANDA DE COCINA');
  bytes(negrita(false));

  // Encabezado: ǭrea y nǧmero en doble tama��o (16 columnas efectivas)
  bytes(alinear(1), negrita(true), tamano(0x11));
  for (const l of partirLinea(limpiar(orden.areaNombre).toUpperCase(), ANCHO / 2)) linea(l);
  linea(`#${String(orden.numeroComanda).padStart(4, '0')}`);
  bytes(tamano(0x00));

  if (orden.tipo === 'CANCELACION') {
    bytes(tamano(0x01)); // doble alto: 17 caracteres caben en 32 columnas
    linea('*** CANCELADO ***');
    bytes(tamano(0x00));
  }
  if (orden.reimpresion) {
    bytes(negrita(true));
    linea('** REIMPRESION **');
    bytes(negrita(false));
  }
  bytes(negrita(false), alinear(0));

  const destino = orden.canal === 'APP'
    ? (orden.entrega === 'DOMICILIO' ? 'Domicilio' : orden.entrega === 'RETIRAR' ? 'Retirar' : 'App')
    : orden.canal === 'SALON' ? `Mesa ${orden.mesaNumero ?? '-'}` : null;
  if (destino) {
    bytes(negrita(true));
    linea(destino);
    bytes(negrita(false));
  }
  linea(`Pedido ${limpiar(orden.pedidoCodigo)}`);
  linea(`Recibida: ${formatearFecha(orden.creadaAt)}`);
  if (orden.reimpresion) linea(`Reimpresa: ${formatearFecha(new Date().toISOString())}`);
  linea('-'.repeat(ANCHO));

  if (!orden.lineas) for (const t of partirLinea('SIN DETALLE: la comanda ya no existe')) linea(t);
  const lineas = [...(orden.lineas ?? [])].sort((a, b) => a.orden - b.orden);
  for (const l of lineas) {
    bytes(negrita(true));
    for (const t of partirLinea(`${l.cantidad} x ${limpiar(l.nombreProducto)}`, ANCHO, 4)) linea(t);
    bytes(negrita(false));
    for (const e of partes(l.extras)) for (const t of partirLinea(`+ ${e}`, ANCHO - 2, 2)) linea('  ' + t);
    for (const i of partes(l.ingredientes)) {
      const sin = /^sin\s/i.test(i) ? i : `Sin ${i}`;
      for (const t of partirLinea(`- ${sin}`, ANCHO - 2, 2)) linea('  ' + t);
    }
    const nota = limpiar(l.observaciones ?? '').trim();
    if (nota) for (const t of partirLinea(`Nota: ${nota}`, ANCHO - 2, 6)) linea('  ' + t);
  }

  linea('-'.repeat(ANCHO));
  if (orden.reimpresion) {
    for (const t of partirLinea('COPIA DE COMANDA EXISTENTE')) linea(t);
    for (const t of partirLinea('No corresponde a un nuevo pedido')) linea(t);
  }
  linea();
  linea();
  linea();
  bytes(CORTE);

  return Buffer.concat(trozos);
}
