import { test } from 'node:test';
import assert from 'node:assert/strict';
import iconv from 'iconv-lite';
import { construirTicket, partirLinea } from './ticket.ts';
import type { OrdenImpresion } from './tipos.ts';

function orden(cambios: Partial<OrdenImpresion> = {}): OrdenImpresion {
  return {
    id: 1,
    pedidoCodigo: 'P-100',
    numeroComanda: 42,
    areaId: 1,
    areaNombre: 'Cocina',
    evento: 'comanda.impresion',
    intentos: 0,
    creadaAt: '2026-12-01T18:30:00Z',
    tipo: 'ORDEN',
    canal: 'SALON',
    mesaNumero: 5,
    reimpresion: false,
    lineas: [
      {
        productoId: 7,
        nombreProducto: 'Hamburguesa Clásica',
        cantidad: 2,
        extras: 'Queso extra\u001FTocino',
        ingredientes: 'cebolla',
        observaciones: 'bien cocida',
        orden: 1,
      },
    ],
    ...cambios,
  };
}

const texto = (b: Uint8Array) => iconv.decode(Buffer.from(b), 'cp858');
const contiene = (b: Uint8Array, secuencia: number[]) =>
  Buffer.from(b).includes(Buffer.from(secuencia));

test('partirLinea no supera 32 columnas ni parte palabras', () => {
  const lineas = partirLinea('Hamburguesa doble con queso extra y tocino crujiente sin cebolla ni tomate');
  assert.ok(lineas.length > 1);
  for (const l of lineas) assert.ok(l.length <= 32, l);
  assert.equal(lineas.join(' '), 'Hamburguesa doble con queso extra y tocino crujiente sin cebolla ni tomate');
});

test('partirLinea corta una palabra de 40 letras en 32', () => {
  const lineas = partirLinea('a'.repeat(40));
  assert.deepEqual(lineas, ['a'.repeat(32), 'a'.repeat(8)]);
});

test('partirLinea sangra las líneas de continuación', () => {
  const lineas = partirLinea('uno dos tres cuatro cinco seis siete ocho', 20, 3);
  for (const l of lineas) assert.ok(l.length <= 20, l);
  for (const l of lineas.slice(1)) assert.ok(l.startsWith('   ') && !l.startsWith('    '), l);
});

test('ticketDeCocinaIncluyeEncabezadoMesaLineasExtrasYNotas', () => {
  const b = construirTicket(orden());
  const t = texto(b);
  for (const esperado of ['COCINA', '#0042', 'Mesa 5', '2 x Hamburguesa Clásica',
    '+ Queso extra', '+ Tocino', '- Sin cebolla', 'Nota: bien cocida']) {
    assert.ok(t.includes(esperado), `falta "${esperado}"`);
  }
  assert.deepEqual([...b.slice(-3)], [0x1d, 0x56, 0x00]);
});

test('elTituloEsComandaYConservaElAreaEnGrande', () => {
  const t = texto(construirTicket(orden({ areaNombre: 'Bar' })));
  assert.ok(t.includes('COMANDA'));
  assert.ok(!t.includes('COMANDA DE COCINA'));
  assert.ok(t.includes('BAR'));
});

test('ticketDeCocinaFormateaLaFechaEnZonaLocal', () => {
  const d = new Date('2026-12-01T18:30:00Z');
  const p = (n: number) => String(n).padStart(2, '0');
  const esperada = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  assert.ok(texto(construirTicket(orden())).includes(esperada));
});

test('ticketDeLaAppMuestraDomicilioORetirar', () => {
  const dom = texto(construirTicket(orden({ canal: 'APP', mesaNumero: undefined, entrega: 'DOMICILIO' })));
  assert.ok(dom.includes('Domicilio') && !dom.includes('Mesa'));
  const ret = texto(construirTicket(orden({ canal: 'APP', mesaNumero: undefined, entrega: 'RETIRAR' })));
  assert.ok(ret.includes('Retirar') && !ret.includes('Mesa'));
});

test('ticketDeCancelacionLlevaElAviso', () => {
  const b = construirTicket(orden({ tipo: 'CANCELACION' }));
  assert.ok(texto(b).includes('*** CANCELADO ***'));
  // doble alto: solo se emite en cancelación
  assert.ok(contiene(b, [0x1d, 0x21, 0x01]));
  assert.ok(!contiene(construirTicket(orden()), [0x1d, 0x21, 0x01]));
});

test('unaOrdenHuerfanaSinDetalleImprimeUnTicketMinimoYNoLanza', () => {
  const huerfana = orden();
  delete huerfana.tipo;
  delete huerfana.canal;
  delete huerfana.mesaNumero;
  delete huerfana.lineas;
  const b = construirTicket(huerfana);
  const t = texto(b);
  for (const e of ['COCINA', '#0042', 'Pedido P-100', 'SIN DETALLE: la comanda ya no', 'existe']) {
    assert.ok(t.includes(e), e);
  }
  assert.deepEqual([...b.slice(-3)], [0x1d, 0x56, 0x00]);
});

test('unCanalAusenteNoImprimeMesa', () => {
  assert.ok(!texto(construirTicket(orden({ canal: undefined }))).includes('Mesa'));
});

test('ticketDeReimpresionLoIndica', () => {
  assert.ok(texto(construirTicket(orden({ reimpresion: true }))).includes('REIMPRESION'));
  assert.ok(!texto(construirTicket(orden())).includes('REIMPRESION'));
});

test('tildesYEnieSeCodificanEnCP858', () => {
  const b = construirTicket(orden({
    lineas: [{ productoId: 1, nombreProducto: 'ñ á é ¿', cantidad: 1, orden: 1 }],
  }));
  for (const byte of [0xa4, 0xa0, 0x82, 0xa8]) assert.ok(contiene(b, [byte]), byte.toString(16));
  assert.ok(contiene(b, [0x1b, 0x74, 19]));
});

test('uncaracterNoRepresentableSeSustituyePorInterrogacion', () => {
  const t = texto(construirTicket(orden({
    lineas: [{ productoId: 1, nombreProducto: 'Sushi 寿司', cantidad: 1, orden: 1 }],
  })));
  assert.ok(t.includes('Sushi ??'));
});

test('extrasEIngredientesSeparadosPorUnidadSeparadoraVanEnSuPropiaLinea', () => {
  const t = texto(construirTicket(orden({
    lineas: [{ productoId: 1, nombreProducto: 'Pizza', cantidad: 1,
      extras: 'Queso extra\u001FTocino', ingredientes: 'cebolla\u001Ftomate', orden: 1 }],
  })));
  // sin los comandos ESC/POS (ESC @, ESC t/a/E n, GS ! n) para comparar solo el texto
  const ls = t.replace(/\x1b@|\x1b[tEa].|\x1d!./g, '').split('\n');
  for (const l of ['  + Queso extra', '  + Tocino', '  - Sin cebolla', '  - Sin tomate']) {
    assert.ok(ls.includes(l), `falta línea "${l}"`);
  }
});

test('noImprimePrecios', () => {
  assert.ok(!contiene(construirTicket(orden()), [0x24]));
});
