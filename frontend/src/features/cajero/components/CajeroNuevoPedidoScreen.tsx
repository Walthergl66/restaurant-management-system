'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Minus, Plus, Search, ShoppingCart, Trash2, ArrowLeft } from 'lucide-react'
import toast from 'react-hot-toast'
import { CashierShell } from '@/features/cajero'
import CashierCard from '@/features/cajero/ui/CashierCard'
import CashierPageHeader from '@/features/cajero/ui/CashierPageHeader'
import { CashierEmptyState, CashierErrorState, CashierLoadingState } from '@/features/cajero/ui/CashierState'
import { listarCategorias, listarProductos } from '@/features/catalogo/api'
import type { Categoria, Producto } from '@/features/catalogo/types'
import { listarMesas } from '@/features/mesas/api'
import type { Mesa } from '@/features/mesas/types'
import { crearPedido, agregarLineaPedido, confirmarPedido, cancelarBorrador } from '@/features/pedidos/api'
import { fmt, isNetworkError } from '@/shared/lib/utils'
import { useQuery } from '@tanstack/react-query'

type CartItem = { producto: Producto; cantidad: number; observaciones: string; extraIds: number[] }

function generarCodigo(): string {
  const stamp = Date.now().toString(36).toUpperCase()
  const random = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `WEB-${stamp}${random}`.slice(0, 40)
}

export default function CajeroNuevoPedidoScreen() {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [categoriaId, setCategoriaId] = useState<number | 'TODAS'>('TODAS')
  const [mesaId, setMesaId] = useState<number | ''>('')
  const [notas, setNotas] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [submitting, setSubmitting] = useState(false)

  const productosQ = useQuery<Producto[]>({ queryKey: ['catalogo', 'productos', 'pos'], queryFn: listarProductos, staleTime: 60_000 })
  const categoriasQ = useQuery<Categoria[]>({ queryKey: ['catalogo', 'categorias', 'pos'], queryFn: listarCategorias, staleTime: 60_000 })
  const mesasQ = useQuery<Mesa[]>({ queryKey: ['mesas', 'pos'], queryFn: listarMesas, staleTime: 60_000 })

  const productos = useMemo(() => (productosQ.data ?? []).filter((p) => p.activo), [productosQ.data])
  const categorias = useMemo(() => (categoriasQ.data ?? []).filter((c) => c.activo).sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)), [categoriasQ.data])
  const mesas = useMemo(() => (mesasQ.data ?? []).filter((m) => m.activo && m.estado !== 'INACTIVA'), [mesasQ.data])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return productos.filter((p) => {
      const okCat = categoriaId === 'TODAS' || p.categoriaId === categoriaId
      const okQ = !q || p.nombre.toLowerCase().includes(q)
      return okCat && okQ
    })
  }, [productos, categoriaId, search])

  const total = cart.reduce((s, i) => s + i.cantidad * (Number(i.producto.precio) + i.extraIds.reduce((e, id) => e + Number(i.producto.extras.find((x) => x.id === id)?.precio ?? 0), 0)), 0)

  const add = (p: Producto) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.producto.id === p.id && i.extraIds.length === 0 && !i.observaciones)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], cantidad: next[idx].cantidad + 1 }
        return next
      }
      return [...prev, { producto: p, cantidad: 1, observaciones: '', extraIds: [] }]
    })
  }

  const changeQty = (idx: number, delta: number) => {
    setCart((prev) => prev.map((i, k) => k === idx ? { ...i, cantidad: Math.max(1, i.cantidad + delta) } : i))
  }
  const remove = (idx: number) => setCart((prev) => prev.filter((_, k) => k !== idx))

  const submit = async () => {
    if (cart.length === 0) { toast.error('Agrega al menos un producto'); return }
    if (mesaId === '') { toast.error('Selecciona una mesa'); return }
    const codigo = generarCodigo()
    setSubmitting(true)
    try {
      await crearPedido({ codigo, mesaId: Number(mesaId), notas: notas.trim() || undefined })
      try {
        for (const item of cart) {
          await agregarLineaPedido(codigo, {
            productoId: item.producto.id,
            cantidad: item.cantidad,
            extraIds: item.extraIds.length ? item.extraIds : undefined,
            observaciones: item.observaciones.trim() || undefined,
          })
        }
        await confirmarPedido(codigo)
      } catch (e) {
        await cancelarBorrador(codigo).catch(() => undefined)
        throw e
      }
      toast.success(`Pedido #${codigo} creado`)
      router.push(`/pedidos/${codigo}`)
    } catch (e) {
      const msg = isNetworkError(e) ? 'No se pudo comunicar con el servidor. Intenta nuevamente.' : 'No se pudo crear el pedido. Verifica los datos e intenta nuevamente.'
      if (process.env.NODE_ENV !== 'production') console.error('[cajero/nuevo-pedido]', e)
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const loading = productosQ.isLoading || categoriasQ.isLoading || mesasQ.isLoading
  const error = productosQ.isError || categoriasQ.isError || mesasQ.isError

  return (
    <CashierShell isFetching={productosQ.isFetching || categoriasQ.isFetching || mesasQ.isFetching} isError={!!error} isOffline={isNetworkError(productosQ.error) || isNetworkError(categoriasQ.error) || isNetworkError(mesasQ.error)}>
      <div style={{ display: 'grid', gap: 18 }}>
        <CashierPageHeader title="Nuevo pedido" subtitle="Crea un pedido para atención en salón" action={<button className="c-action-secondary" onClick={() => router.push('/cajero/pedidos')}><ArrowLeft size={16} /> Volver</button>} />

        {loading ? <CashierCard><CashierLoadingState label="Cargando catálogo..." /></CashierCard>
          : error ? <CashierCard><CashierErrorState title="No pudimos cargar el catálogo" message="Intenta actualizar nuevamente." onRetry={() => { productosQ.refetch(); categoriasQ.refetch(); mesasQ.refetch() }} retryLabel="Volver a intentar" /></CashierCard>
          : (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.5fr) minmax(340px,1fr)', gap: 18, alignItems: 'start' }}>
              <CashierCard style={{ padding: 16 }}>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                  <div style={{ position: 'relative', flex: '1 1 220px' }}>
                    <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#8A7B6E' }} />
                    <input className="c-input" style={{ paddingLeft: 36 }} placeholder="Buscar producto" value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                  <button onClick={() => setCategoriaId('TODAS')} style={{ padding: '7px 10px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: categoriaId === 'TODAS' ? '1px solid #E09A10' : '1px solid #DDCDB9', background: categoriaId === 'TODAS' ? '#F5A719' : '#FFF9F0', color: categoriaId === 'TODAS' ? '#191715' : '#66584B' }}>Todas</button>
                  {categorias.map((c) => (
                    <button key={c.id} onClick={() => setCategoriaId(c.id)} style={{ padding: '7px 10px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: categoriaId === c.id ? '1px solid #E09A10' : '1px solid #DDCDB9', background: categoriaId === c.id ? '#F5A719' : '#FFF9F0', color: categoriaId === c.id ? '#191715' : '#66584B' }}>{c.nombre}</button>
                  ))}
                </div>
                {filtered.length === 0 ? <CashierEmptyState title="No hay productos disponibles" description="Ajusta la búsqueda o categoría." /> : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
                    {filtered.map((p) => (
                      <button key={p.id} onClick={() => add(p)} style={{ textAlign: 'left', background: '#F3E9DB', border: '1px solid #DDCDB9', borderRadius: 14, padding: 12, cursor: 'pointer', display: 'grid', gap: 6 }}>
                        <div style={{ fontWeight: 800, color: '#191715', fontSize: 14 }}>{p.nombre}</div>
                        <div style={{ fontSize: 12, color: '#66584B', minHeight: 32 }}>{p.descripcion || p.categoriaNombre || 'Producto disponible'}</div>
                        <div style={{ fontWeight: 900, color: '#B0064F' }}>{fmt(p.precio)}</div>
                      </button>
                    ))}
                  </div>
                )}
              </CashierCard>

              <CashierCard style={{ padding: 16, position: 'sticky', top: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, color: '#191715', marginBottom: 12 }}><ShoppingCart size={18} /> Pedido actual</div>
                <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 700, color: '#66584B' }}>Mesa
                    <select className="c-input" value={mesaId} onChange={(e) => setMesaId(e.target.value ? Number(e.target.value) : '')}>
                      <option value="">Selecciona una mesa</option>
                      {mesas.map((m) => <option key={m.id} value={m.id}>Mesa {m.numero} {m.ubicacion ? `· ${m.ubicacion}` : ''}</option>)}
                    </select>
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 700, color: '#66584B' }}>Notas (opcional)
                    <input className="c-input" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} placeholder="Observaciones del pedido" />
                  </label>
                </div>

                <div style={{ display: 'grid', gap: 8, maxHeight: 360, overflow: 'auto', marginBottom: 12 }}>
                  {cart.length === 0 ? <div style={{ fontSize: 13, color: '#66584B', padding: '12px 0' }}>Agrega productos desde el catálogo.</div> : cart.map((item, idx) => (
                    <div key={`${item.producto.id}-${idx}`} style={{ border: '1px solid #DDCDB9', borderRadius: 12, padding: 10, background: '#FFF9F0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div style={{ fontWeight: 700, color: '#191715', fontSize: 13 }}>{item.producto.nombre}</div>
                        <button onClick={() => remove(idx)} style={{ background: 'none', border: 'none', color: '#B83232', cursor: 'pointer' }} aria-label="Eliminar"><Trash2 size={15} /></button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <button className="c-action-secondary" style={{ minHeight: 30, padding: '4px 8px' }} onClick={() => changeQty(idx, -1)}><Minus size={14} /></button>
                          <span style={{ fontWeight: 800, minWidth: 18, textAlign: 'center' }}>{item.cantidad}</span>
                          <button className="c-action-secondary" style={{ minHeight: 30, padding: '4px 8px' }} onClick={() => changeQty(idx, 1)}><Plus size={14} /></button>
                        </div>
                        <div style={{ fontWeight: 800, color: '#191715' }}>{fmt(item.cantidad * Number(item.producto.precio))}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ borderTop: '1px solid #DDCDB9', paddingTop: 12, display: 'grid', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, color: '#191715', fontSize: 18 }}><span>Total</span><span>{fmt(total)}</span></div>
                  <button className="c-action-primary" style={{ justifyContent: 'center', width: '100%' }} disabled={submitting || cart.length === 0 || mesaId === ''} onClick={submit}>
                    {submitting ? 'Creando pedido...' : 'Confirmar pedido'}
                  </button>
                  <div style={{ fontSize: 12, color: '#66584B' }}>El pedido se crea y confirma para cocina. El cobro se registra por separado cuando corresponda.</div>
                </div>
              </CashierCard>
            </div>
          )}
      </div>
    </CashierShell>
  )
}
