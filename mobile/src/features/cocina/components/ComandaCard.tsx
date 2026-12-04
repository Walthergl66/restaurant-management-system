import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme/colors';
import { accionesDe, etiquetaOrigen } from '../agrupar';
import type { AccionComanda, ComandaCocina } from '../types';

const TEXTO_ACCION: Record<AccionComanda, string> = {
  PREPARAR: 'Preparar',
  LISTO: 'Listo',
  ENTERADO: 'Enterado',
};

interface ComandaCardProps {
  comanda: ComandaCocina;
  /** Hay una acción en curso sobre esta comanda: se deshabilitan los botones. */
  ocupada: boolean;
  onAccion: (comanda: ComandaCocina, accion: AccionComanda) => void;
}

/** Tarjeta de una comanda: de dónde viene, qué lleva y las acciones que se pueden aplicar. */
export function ComandaCard({ comanda, ocupada, onAccion }: ComandaCardProps) {
  const esCancelacion = comanda.tipo === 'CANCELACION';
  const origen = etiquetaOrigen(comanda);
  const estadoComanda = {
    PENDIENTE: { etiqueta: 'Pendiente', variante: 'pink' as const, borde: colors.neonPink },
    EN_PREPARACION: { etiqueta: 'Preparando', variante: 'orange' as const, borde: colors.neonOrange },
    LISTO: { etiqueta: 'Listo', variante: 'success' as const, borde: colors.success },
  }[comanda.estado];

  return (
    <Card style={{ ...styles.tarjeta, borderLeftColor: esCancelacion ? colors.error : estadoComanda.borde }}>
      <View style={styles.encabezado}>
        <View style={styles.identificacion}>
          <Text style={styles.numero} numberOfLines={1}>{comanda.mesaNumero != null ? `Mesa ${comanda.mesaNumero}` : origen}</Text>
          <Text style={styles.codigo}>Comanda #{comanda.numeroComanda} · {comanda.areaNombre}</Text>
        </View>
        <View style={styles.insignias}>
          {esCancelacion ? <Badge text="Cancelación" variant="error" /> : <Badge text={estadoComanda.etiqueta} variant={estadoComanda.variante} />}
        </View>
      </View>
      <Text style={styles.meta}>Pedido {comanda.pedidoCodigo} · {origen}</Text>

      <View style={styles.lineas}>
        {comanda.lineas.map(linea => (
          <View key={`${linea.productoId}-${linea.orden}`} style={styles.linea}>
            <Text style={[styles.producto, esCancelacion && styles.productoCancelado]}>
              {linea.cantidad}× {linea.nombreProducto}
            </Text>
            {!!linea.extras && <Text style={styles.detalle}>+ {linea.extras}</Text>}
            {!!linea.ingredientes && <Text style={styles.detalle}>Sin: {linea.ingredientes}</Text>}
            {!!linea.observaciones && (
              <View style={styles.nota}>
                <Text style={styles.notaTexto}>Nota: {linea.observaciones}</Text>
              </View>
            )}
          </View>
        ))}
      </View>

      <View style={styles.acciones}>
        {accionesDe(comanda).map(accion => (
          <Button
            key={accion}
            title={TEXTO_ACCION[accion]}
            onPress={() => onAccion(comanda, accion)}
            disabled={ocupada}
            loading={ocupada}
            size="md"
            variant={accion === 'PREPARAR' ? 'outline' : 'primary'}
            style={accion === 'ENTERADO' ? styles.botonEnterado : styles.boton}
          />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tarjeta: { padding: 15, marginHorizontal: 16, marginBottom: 12, gap: 7, borderLeftWidth: 4 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  identificacion: { flex: 1, minWidth: 0, gap: 2 },
  numero: { color: colors.textOnSurface, fontSize: 19, fontWeight: '900' },
  codigo: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  insignias: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  meta: { color: colors.textSecondary, fontSize: 12 },
  lineas: { marginTop: 3, gap: 8 },
  linea: { gap: 3 },
  producto: { color: colors.textOnSurface, fontSize: 15, fontWeight: '800' },
  productoCancelado: { color: colors.error, textDecorationLine: 'line-through' },
  detalle: { color: colors.textSecondary, fontSize: 12, paddingLeft: 18 },
  nota: { marginTop: 3, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.surfaceLight },
  notaTexto: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  acciones: { flexDirection: 'row', gap: 9, marginTop: 6 },
  boton: { flex: 1 },
  botonEnterado: { flex: 1, backgroundColor: colors.error },
});
