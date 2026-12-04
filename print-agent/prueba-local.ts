/**
 * Prueba de impresión LOCAL, sin backend: imprime un ticket de ejemplo con el mismo código del agente
 * (construirTicket + salida USB por Windows RAW), para confirmar impresora, cola de Windows y caracteres.
 *
 *   npm run prueba-local -- "Nombre"            -> ticket completo en la impresora indicada
 *   npm run prueba-local -- "Nombre" simple     -> solo texto ASCII y corte (descarta problemas de formato)
 *
 * El nombre debe coincidir exactamente con el de la cola de Windows (Get-Printer).
 */
import { construirTicket } from './src/ticket.ts';
import { impresoraUsb } from './src/printers.ts';
import type { OrdenImpresion } from './src/tipos.ts';

const nombre = process.argv[2];
const simple = process.argv[3] === 'simple';
if (!nombre) {
  console.error('Falta el nombre de la impresora. Ejemplo: npm run prueba-local -- "Restonia-Termica" simple');
  process.exit(1);
}

const orden: OrdenImpresion = {
  id: 0,
  pedidoCodigo: 'PRUEBA-LOCAL',
  numeroComanda: 1,
  areaId: 0,
  areaNombre: 'Cocina',
  evento: 'comanda.impresion',
  intentos: 0,
  creadaAt: new Date().toISOString(),
  tipo: 'ORDEN',
  canal: 'SALON',
  mesaNumero: 5,
  reimpresion: false,
  lineas: [
    {
      productoId: 1,
      nombreProducto: 'Hamburguesa Clásica',
      cantidad: 2,
      extras: 'Queso extra\u001FTocino',
      ingredientes: 'cebolla',
      observaciones: 'bien cocida, sin picante',
      orden: 1,
    },
    { productoId: 2, nombreProducto: 'Piña colada con ñandú', cantidad: 1, orden: 2 },
  ],
};

// Modo simple: ESC @ + texto ASCII + avance + corte, sin tablas de caracteres ni tamaños.
const bytes = simple
  ? Uint8Array.from([
      0x1b, 0x40,
      ...Buffer.from(`PRUEBA RAW OK\n${nombre}\n------------------------------\n\n\n`),
      0x1d, 0x56, 0x00,
    ])
  : construirTicket(orden);

console.log(`Enviando ${bytes.length} bytes a la impresora "${nombre}" (${simple ? 'simple' : 'ticket completo'})...`);
try {
  await impresoraUsb(nombre).imprimir(bytes);
  console.log('Enviado a la cola de Windows sin errores. Revisa si salió el ticket.');
} catch (e) {
  console.error(`Falló: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
