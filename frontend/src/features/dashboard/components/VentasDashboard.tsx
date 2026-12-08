'use client'

import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  Coins,
  CalendarClock,
  CreditCard,
  Sandwich,
  ShoppingBag,
  Star,
  Store,
  Ticket,
} from 'lucide-react'
import { BarChart, Bar, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmt, ESTADO_PEDIDO } from '@/shared/lib/utils'
import { origenPedido, rutaPedido } from '@/features/pedidos'
import { useMesas } from '@/features/mesas'
import { useReporte, useVentasSemana, useVentasHoy, useVentasAyer, usePedidos, useCaja } from '../hooks'
import QueryBoundary from '@/shared/ui/QueryBoundary'
import { codigoCorto } from '@/shared/lib/codigoPedido'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import styles from './VentasDashboard.module.css'

function etiquetaDia(fecha: string): string {
  const d = new Date(String(fecha).length > 10 ? fecha : `${fecha}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? String(fecha)
    : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function VentasDashboard() {
  const reporteQuery = useReporte()
  const semanaQuery = useVentasSemana()
  const ventasHoyQuery = useVentasHoy()
  const ventasAyerQuery = useVentasAyer()
  const pedidosQuery = usePedidos()
  const { data: mesas = [] } = useMesas()
  const cajaQuery = useCaja()
  const { data: reporte, isLoading: loadR } = reporteQuery
  const { data: ventasHoy, isLoading: loadHoy } = ventasHoyQuery
  const { data: ventasAyer, isLoading: loadAyer } = ventasAyerQuery
  const { data: semana, isLoading: loadSemana } = semanaQuery
  const { data: pedidos = [], isLoading: loadP } = pedidosQuery
  const { data: caja, isLoading: loadCaja } = cajaQuery

  const porDia = semana ?? []
  const maxMonto = porDia.reduce((max, d) => Math.max(max, d.total), 0)
  const hayVentasSemana = maxMonto > 0
  const chartData = porDia.map(d => ({
    fecha: etiquetaDia(d.fecha),
    monto: d.total,
    peak: maxMonto > 0 && d.total === maxMonto,
  }))
  const ultimasVentas = [...porDia].reverse().filter(d => d.numeroPedidos > 0 || d.total > 0).slice(0, 5)
  const topProductos = reporte?.porProducto?.slice(0, 5) ?? []
  const ticketPromedio = ventasHoy && ventasHoy.numeroPedidos > 0 ? ventasHoy.total / ventasHoy.numeroPedidos : 0

  return (
    <div className={styles.dashboard}>
      <section className={styles.operationGrid} aria-label="Operación">
        <QueryBoundary queries={[pedidosQuery]} label="los pedidos recientes">
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Pedidos recientes</h2>
              <Link href="/pedidos">Ver pedidos <ArrowRight size={17} /></Link>
            </div>
            {loadP
              ? <p className={styles.empty}>Cargando pedidos…</p>
              : pedidos.length === 0
                ? <div className={styles.emptyState}>
                    <Sandwich size={76} />
                    <strong>Aún no hay pedidos recientes</strong>
                    <span>Los nuevos pedidos aparecerán aquí.</span>
                  </div>
                : <div className={styles.tickets}>
                    {pedidos.map(p => (
                      <Link
                        className={styles.ticket}
                        href={rutaPedido(p)}
                        key={rutaPedido(p)}
                      >
                        <div className={styles.ticketTop}>
                          <strong>#{codigoCorto(p.codigo)}</strong>
                          {p.completadoAt
                            ? <span className="badge badge-entregado">Completado</span>
                            : p.noCobradoAt
                              ? <span className="badge badge-cancelado">No cobrado</span>
                              : <span className={`badge ${ESTADO_PEDIDO[p.estado]?.badge ?? ''}`}>{ESTADO_PEDIDO[p.estado]?.label ?? p.estado}</span>}
                        </div>
                        <p className={styles.ticketOrigen}>{origenPedido(p, mesas)}</p>
                        <ul className={styles.ticketItems}>
                          {(p.lineas ?? []).slice(0, 3).map((l, i) => <li key={i}><b>{l.cantidad}×</b> {l.nombreProducto}</li>)}
                          {(p.lineas?.length ?? 0) > 3 && <li className={styles.ticketMas}>+{(p.lineas?.length ?? 0) - 3} más</li>}
                          {!p.lineas?.length && <li>Sin productos</li>}
                        </ul>
                        <div className={styles.ticketFoot}>
                          <small>{p.createdAt ? formatDistanceToNow(new Date(p.createdAt), { addSuffix: true, locale: es }) : ''}</small>
                          <b>{fmt(p.total)}</b>
                        </div>
                      </Link>
                    ))}
                  </div>}
          </div>
        </QueryBoundary>

        <QueryBoundary queries={[cajaQuery]} label="la caja del turno">
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Caja del turno</h2>
              <Link href="/caja">Gestionar caja <ArrowRight size={17} /></Link>
            </div>
            <div className={styles.emptyState}>
              <Store size={76} aria-hidden="true" />
              {loadCaja
                ? <strong>Consultando…</strong>
                : caja
                  ? <>
                      <strong className={styles.open}>Abierta</strong>
                      <span>Apertura inicial {fmt(caja.aperturaInicial)}</span>
                    </>
                  : <>
                      <strong className={styles.closed}>Sin abrir</strong>
                      <span>La caja del turno aún no ha sido abierta.</span>
                    </>}
            </div>
          </div>
        </QueryBoundary>
      </section>

      <QueryBoundary queries={[ventasHoyQuery, ventasAyerQuery, reporteQuery]} label="las ventas de hoy y de ayer y los métodos de pago">
        <section className={styles.metrics} aria-label="Ventas del día">
          <div><Coins aria-hidden="true" /><span>Ventas de hoy</span><strong>{loadHoy ? '…' : fmt(ventasHoy?.total ?? 0)}</strong></div>
          <div><CalendarClock aria-hidden="true" /><span>Ayer</span><strong>{loadAyer ? '…' : fmt(ventasAyer?.total ?? 0)}</strong></div>
          <div><ShoppingBag aria-hidden="true" /><span>Ventas realizadas</span><strong>{loadHoy ? '…' : ventasHoy?.numeroPedidos ?? 0}</strong></div>
          <div><Ticket aria-hidden="true" /><span>Ticket promedio</span><strong>{loadHoy ? '…' : fmt(ticketPromedio)}</strong></div>
          <div><CreditCard aria-hidden="true" /><span>Métodos de pago</span><strong>{loadR ? '…' : reporte?.porMetodo?.length ?? 0}</strong></div>
        </section>
      </QueryBoundary>

      <section className={styles.analytics} aria-label="Estadísticas">
        <QueryBoundary queries={[semanaQuery]} label="las ventas de los últimos 7 días">
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Ventas de los últimos 7 días</h2>
              <Link href="/reportes">Ver todas las ventas <ArrowRight size={17} /></Link>
            </div>
            {loadSemana
              ? <p className={styles.empty}>Cargando…</p>
              : !hayVentasSemana
                ? <div className={styles.emptyState}>
                    <BarChart3 size={64} />
                    <strong>Aún no hay ventas registradas</strong>
                    <span>Aquí se mostrará el comportamiento de ventas de los últimos 7 días.</span>
                  </div>
                : <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartData} barSize={20} margin={{ top: 12, right: 4, bottom: 0, left: -20 }}>
                      <XAxis dataKey="fecha" tick={{ fill: '#655b52', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#655b52', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={(v) => [fmt(Number(v)), 'Ventas']} />
                      <Bar dataKey="monto" radius={[5, 5, 0, 0]}>
                        {chartData.map((d, i) => <Cell key={i} fill={d.peak ? '#e50069' : '#f5a000'} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>}
            {hayVentasSemana && (
              <div className={styles.products} aria-label="Últimas ventas">
                {ultimasVentas.map(d => (
                  <div key={d.fecha}>
                    <strong>{etiquetaDia(d.fecha)}</strong>
                    <span>{d.numeroPedidos} {d.numeroPedidos === 1 ? 'pedido' : 'pedidos'}</span>
                    <b>{fmt(d.total)}</b>
                  </div>
                ))}
              </div>
            )}
          </div>
        </QueryBoundary>

        <QueryBoundary queries={[reporteQuery]} label="los productos más vendidos">
          <div className={styles.panel}>
            <div className={styles.panelHeader}><h2>Los favoritos</h2></div>
            {loadR
              ? <p className={styles.empty}>Cargando…</p>
              : topProductos.length === 0
                ? <div className={styles.emptyState}>
                    <Star size={64} />
                    <strong>Aún no hay productos favoritos</strong>
                    <span>Aquí se mostrarán los productos más vendidos de hoy.</span>
                  </div>
                : <div className={styles.products}>
                    {topProductos.map((p, i) => (
                      <div key={`${p.nombre}-${i}`}>
                        <span>{i + 1}</span>
                        <strong>{p.nombre}</strong>
                        <span>{p.cantidad} uds.</span>
                        <b>{fmt(p.monto)}</b>
                      </div>
                    ))}
                  </div>}
          </div>
        </QueryBoundary>
      </section>
    </div>
  )
}
