'use client'
import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { Ban, Circle, MapPin, Pentagon, RotateCcw, Save, ShieldCheck, TestTube2, Trash2 } from 'lucide-react'
import { useAuthStore, hasPermiso } from '@/features/auth'
import { useActualizarDireccion, useConfigRestaurante, useConfigurarCobertura, useFijarCoordenadas } from '../hooks'
import { etiquetaRadio, interpretarRadio } from '../cobertura'
import type { FeatureCollection } from 'geojson'
import type { ConfigRestauranteResumen, TipoCobertura } from '../types'

const CENTRO_DEFECTO = { lat: -0.95, lng: -80.58 }
const MapaSelectorUbicacion = dynamic(() => import('./MapaSelectorUbicacion'), {
  ssr: false,
  loading: () => <div style={{ height: 360, borderRadius: 12, border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--dim)' }}>Cargando mapa…</div>,
})

function puntoEnPoligono(lng: number, lat: number, anillo: number[][]) {
  const n = anillo.length - 1
  if (n < 3) return false
  for (let i = 0; i < n; i++) {
    const [x1, y1] = anillo[i]; const [x2, y2] = anillo[(i + 1) % n]
    const cross = (lat - y1) * (x2 - x1) - (lng - x1) * (y2 - y1)
    if (Math.abs(cross) < 1e-10 && lng >= Math.min(x1, x2) - 1e-10 && lng <= Math.max(x1, x2) + 1e-10 && lat >= Math.min(y1, y2) - 1e-10 && lat <= Math.max(y1, y2) + 1e-10) return true
  }
  let dentro = false
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = anillo[i]; const [xj, yj] = anillo[j]
    const intersecta = ((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-20) + xi)
    if (intersecta) dentro = !dentro
  }
  return dentro
}

function evaluarLocal(tipo: TipoCobertura, radioKm: number | null, zonas: FeatureCollection | null, origen: { lat: number; lng: number } | null, punto: { lat: number; lng: number }) {
  if (tipo === 'DESACTIVADA') return { ok: false, texto: 'Las entregas a domicilio están desactivadas.' }
  if (tipo === 'NO_CONFIGURADA') return { ok: false, texto: 'La cobertura no está configurada.' }
  if (tipo === 'RADIO') {
    if (!origen || radioKm == null) return { ok: false, texto: 'Configura la ubicación y el radio.' }
    const R = 6371.0088
    const dLat = (punto.lat - origen.lat) * Math.PI / 180
    const dLng = (punto.lng - origen.lng) * Math.PI / 180
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(origen.lat * Math.PI / 180) * Math.cos(punto.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2
    const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
    return km <= radioKm + 1e-9 ? { ok: true, texto: `Dentro de cobertura (${km.toFixed(2).replace('.', ',')} km).` } : { ok: false, texto: `Fuera de cobertura (${km.toFixed(2).replace('.', ',')} km, máximo ${etiquetaRadio(radioKm)}).` }
  }
  const features = zonas?.features ?? []
  for (const f of features) {
    if (f.geometry?.type === 'Polygon' && puntoEnPoligono(punto.lng, punto.lat, f.geometry.coordinates[0] as number[][])) return { ok: true, texto: 'Dentro de una zona de cobertura.' }
  }
  return { ok: false, texto: 'Fuera de las zonas de cobertura.' }
}

function estadoCoberturaLabel(tipo?: TipoCobertura) {
  if (tipo === 'RADIO') return 'Cobertura por radio'
  if (tipo === 'POLIGONO') return 'Cobertura personalizada'
  if (tipo === 'DESACTIVADA') return 'Entregas desactivadas'
  return 'Cobertura no configurada'
}

export default function UbicacionRestaurantePanel() {
  const user = useAuthStore(s => s.user)
  const puedeGestionar = hasPermiso(user, 'delivery:config-gestionar')
  const { data: config, isLoading, isError } = useConfigRestaurante()
  if (!puedeGestionar) return null
  if (isLoading) return <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</div>
  if (isError || !config) return <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--error)' }}>No se pudo cargar la configuración</div>
  return <FormularioUbicacion key={JSON.stringify([config.direccion, config.lat, config.lng, config.tipoCobertura, config.radioMaxKm, config.zonasGeojson])} config={config} />
}

function FormularioUbicacion({ config }: { config: ConfigRestauranteResumen }) {
  const actualizarDireccion = useActualizarDireccion()
  const fijarCoordenadas = useFijarCoordenadas()
  const configurarCobertura = useConfigurarCobertura()
  const coordsGuardadas = useMemo(() => config.lat != null && config.lng != null ? { lat: config.lat, lng: config.lng } : null, [config.lat, config.lng])
  const [direccion, setDireccion] = useState(config.direccion ?? '')
  const [marcador, setMarcador] = useState<{ lat: number; lng: number } | null>(coordsGuardadas)
  const [tipo, setTipo] = useState<TipoCobertura>((config.tipoCobertura as TipoCobertura) ?? 'NO_CONFIGURADA')
  const [radioTexto, setRadioTexto] = useState(config.radioMaxKm != null ? String(config.radioMaxKm) : '')
  const [zonas, setZonas] = useState<FeatureCollection | null>((config.zonasGeojson as FeatureCollection | null) ?? null)
  const [modoPrueba, setModoPrueba] = useState(false)
  const [puntoPrueba, setPuntoPrueba] = useState<{ lat: number; lng: number } | null>(null)

  const radio = interpretarRadio(radioTexto)
  const radioParaMapa = radio.ok ? radio.km : (config.radioMaxKm ?? null)
  const direccionCambiada = direccion.trim() !== (config.direccion ?? '').trim()
  const marcadorCambiado = marcador != null && (coordsGuardadas == null || marcador.lat !== coordsGuardadas.lat || marcador.lng !== coordsGuardadas.lng)
  const coberturaGuardada = {
    tipo: (config.tipoCobertura as TipoCobertura) ?? 'NO_CONFIGURADA',
    radioKm: config.radioMaxKm ?? null,
    zonas: (config.zonasGeojson as FeatureCollection | null) ?? null,
  }
  const coberturaActual = { tipo, radioKm: radio.ok ? radio.km : null, zonas }
  const coberturaCambiada = JSON.stringify(coberturaActual) !== JSON.stringify(coberturaGuardada)
  const tieneCambios = direccionCambiada || marcadorCambiado || coberturaCambiada

  const prueba = useMemo(() => puntoPrueba ? evaluarLocal(tipo, radioParaMapa, zonas, coordsGuardadas, puntoPrueba) : null, [puntoPrueba, tipo, radioParaMapa, zonas, coordsGuardadas])

  const guardarDireccion = () => { const d = direccion.trim(); if (!d || actualizarDireccion.isPending) return; actualizarDireccion.mutate(d) }
  const guardarUbicacion = () => { if (!marcador || fijarCoordenadas.isPending) return; fijarCoordenadas.mutate(marcador) }
  const guardarCobertura = () => {
    if (configurarCobertura.isPending) return
    if (tipo === 'RADIO') {
      if (!radio.ok || radio.km == null) return
      configurarCobertura.mutate({ tipoCobertura: 'RADIO', radioKm: radio.km })
      return
    }
    if (tipo === 'POLIGONO') {
      if (!zonas || !zonas.features?.length) return
      configurarCobertura.mutate({ tipoCobertura: 'POLIGONO', zonasGeojson: zonas })
      return
    }
    if (tipo === 'DESACTIVADA') { configurarCobertura.mutate({ tipoCobertura: 'DESACTIVADA' }); return }
    configurarCobertura.mutate({ tipoCobertura: 'NO_CONFIGURADA' })
  }
  const restaurarCobertura = () => {
    setTipo(coberturaGuardada.tipo)
    setRadioTexto(coberturaGuardada.radioKm != null ? String(coberturaGuardada.radioKm) : '')
    setZonas(coberturaGuardada.zonas)
    setPuntoPrueba(null)
  }
  const cancelarCambios = () => { setDireccion(config.direccion ?? ''); setMarcador(coordsGuardadas); restaurarCobertura() }
  const limpiarZonas = () => { if (window.confirm('¿Eliminar todas las zonas dibujadas? Esta acción se aplicará al guardar.')) setZonas({ type: 'FeatureCollection', features: [] }) }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0 }}>Ubicación y cobertura a domicilio</h2>
        {tieneCambios && <span className="badge badge-pendiente">Cambios pendientes de guardar</span>}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Dirección del establecimiento</label>
          <div className="inline-control" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input" style={{ flex: 1, minWidth: 240 }} value={direccion} onChange={e => setDireccion(e.target.value)} placeholder="Ej. 5 de Junio, Jaramijó, Manabí, Ecuador" />
            <button className="btn-fuchsia" onClick={guardarDireccion} disabled={!direccionCambiada || !direccion.trim() || actualizarDireccion.isPending} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Save size={14} /> Guardar dirección</button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13 }}>
          <span style={{ color: 'var(--muted)' }}>Coordenadas: <strong style={{ color: 'var(--text)' }}>{coordsGuardadas ? `${coordsGuardadas.lat.toFixed(6)}, ${coordsGuardadas.lng.toFixed(6)}` : 'sin definir'}</strong></span>
          <span style={{ color: 'var(--muted)' }}>Origen: <span className={`badge ${config.origenCoords === 'MANUAL' ? 'badge-aprobada' : 'badge-confirmado'}`}>{config.origenCoords ?? '—'}</span></span>
          <span style={{ color: 'var(--muted)' }}>Estado: <strong style={{ color: 'var(--text)' }}>{estadoCoberturaLabel(config.tipoCobertura as TipoCobertura)}</strong></span>
        </div>

        {config.requiereSeleccionManual && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 10, background: 'color-mix(in srgb, var(--yellow) 18%, transparent)', border: '1px solid var(--yellow)', color: 'var(--text)', fontSize: 13 }}>
            <MapPin size={16} /> No se pudo ubicar automáticamente, selecciona el punto en el mapa.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--dim)' }}>Haz clic en el mapa para ubicar el restaurante. En modo polígono, usa los controles para dibujar/editar zonas. En modo prueba, el clic verifica un punto.</span>
          <MapaSelectorUbicacion
            pos={marcador}
            centroDefecto={CENTRO_DEFECTO}
            onSeleccionar={(lat, lng) => setMarcador({ lat, lng })}
            radioKm={tipo === 'RADIO' ? radioParaMapa : null}
            modoCobertura={tipo}
            zonasGeojson={zonas}
            onZonasChange={setZonas}
            puntoPrueba={puntoPrueba}
            onPuntoPrueba={(lat, lng) => setPuntoPrueba({ lat, lng })}
            modoPrueba={modoPrueba}
          />
          <div className="inline-control" style={{ flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button className="btn-fuchsia" onClick={guardarUbicacion} disabled={!marcadorCambiado || fijarCoordenadas.isPending} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><MapPin size={14} /> Guardar ubicación</button>
            <button className="btn-ghost" type="button" onClick={() => setModoPrueba(v => !v)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><TestTube2 size={14} /> {modoPrueba ? 'Salir de prueba' : 'Probar cobertura'}</button>
            {puntoPrueba && prueba && <span role="status" style={{ fontSize: 12, color: prueba.ok ? 'var(--success, #16a34a)' : 'var(--error)' }}>{prueba.texto}</span>}
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Zona de cobertura a domicilio</h3>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Define dónde se aceptan pedidos a domicilio.</div>
            </div>
            <span className={`badge ${tipo === 'DESACTIVADA' || tipo === 'NO_CONFIGURADA' ? 'badge-pendiente' : 'badge-aprobada'}`}>{estadoCoberturaLabel(tipo)}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
            {([
              { id: 'DESACTIVADA', label: 'Desactivadas', desc: 'No se aceptan domicilios', Icon: Ban },
              { id: 'RADIO', label: 'Radio', desc: 'Distancia máxima en km', Icon: Circle },
              { id: 'POLIGONO', label: 'Personalizada', desc: 'Dibuja polígonos en el mapa', Icon: Pentagon },
            ] as const).map(opt => (
              <button key={opt.id} type="button" onClick={() => setTipo(opt.id)} className="card" style={{ textAlign: 'left', padding: 12, border: tipo === opt.id ? '2px solid var(--fuchsia, #c026d3)' : '1px solid var(--border)', background: tipo === opt.id ? 'color-mix(in srgb, var(--fuchsia, #c026d3) 8%, transparent)' : undefined }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}><opt.Icon size={16} /> {opt.label}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{opt.desc}</div>
              </button>
            ))}
          </div>

          {tipo === 'RADIO' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Radio máximo de entrega (km)</label>
              <div className="inline-control" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                <input className="input" style={{ maxWidth: 160 }} inputMode="decimal" value={radioTexto} onChange={e => setRadioTexto(e.target.value)} placeholder="Ej. 5" disabled={!coordsGuardadas} aria-invalid={!radio.ok} />
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>Zona actual: <strong style={{ color: 'var(--text)' }}>{etiquetaRadio(config.radioMaxKm ?? null)}</strong></span>
              </div>
              {!radio.ok && <span role="alert" style={{ fontSize: 12, color: 'var(--error)' }}>{radio.error}</span>}
              <span style={{ fontSize: 12, color: 'var(--dim)' }}>{coordsGuardadas ? 'El círculo verde muestra la zona. Los clientes solo podrán pedir a domicilio dentro del radio.' : 'Primero guarda la ubicación del restaurante.'}</span>
            </div>
          )}

          {tipo === 'POLIGONO' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--dim)' }}>Usa los controles del mapa para dibujar polígonos, mover vértices, editar o eliminar zonas. Puedes crear varias zonas.</div>
              <div className="inline-control" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="btn-ghost" onClick={limpiarZonas} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Trash2 size={14} /> Eliminar zonas dibujadas</button>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{zonas?.features?.length ?? 0} zona(s) en el borrador</span>
              </div>
            </div>
          )}

          {tipo === 'DESACTIVADA' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Los clientes no podrán seleccionar entrega a domicilio mientras esta opción esté activa.</div>}
          {tipo === 'NO_CONFIGURADA' && <div style={{ fontSize: 13, color: 'var(--muted)' }}>No se permiten domicilios hasta que configures una zona válida.</div>}

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 12, color: 'var(--muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 3, background: 'rgba(34,197,94,.18)', border: '1px solid #16a34a' }} /> Zona permitida</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 14, height: 14, borderRadius: 3, background: '#2563eb' }} /> Punto de prueba</span>
          </div>

          <div className="inline-control" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button className="btn-fuchsia" onClick={guardarCobertura} disabled={!coberturaCambiada || configurarCobertura.isPending || (tipo === 'RADIO' && (!radio.ok || radio.km == null || !coordsGuardadas)) || (tipo === 'POLIGONO' && !(zonas?.features?.length))} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Save size={14} /> Guardar cobertura</button>
            <button type="button" className="btn-ghost" onClick={restaurarCobertura} disabled={!coberturaCambiada} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><RotateCcw size={14} /> Restaurar guardada</button>
            <button type="button" className="btn-ghost" onClick={cancelarCambios} disabled={!tieneCambios} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ShieldCheck size={14} /> Cancelar cambios</button>
          </div>
        </div>
      </div>
    </section>
  )
}
