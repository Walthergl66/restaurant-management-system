'use client'
import { useCallback, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { CheckCircle2, MapPin, Search, Trash2 } from 'lucide-react'
import { useAuthStore, hasPermiso } from '@/features/auth'
import PageHeader from '@/shared/ui/PageHeader'
import { useActualizarDireccion, useConfigRestaurante, useConfigurarCobertura, useFijarCoordenadas } from '../hooks'
import { etiquetaRadio, interpretarRadio } from '../cobertura'
import type { FeatureCollection, Polygon } from 'geojson'
import type { ConfigRestauranteResumen, TipoCobertura } from '../types'
import { colorZona, type AccionMapa } from './MapaSelectorUbicacion'
import { SinPermiso } from './EntregasScreen'

const CENTRO_DEFECTO = { lat: -0.95, lng: -80.58 }
const MapaSelectorUbicacion = dynamic(() => import('./MapaSelectorUbicacion'), {
  ssr: false,
  loading: () => <div className="mapa-cobertura" style={{ display: 'grid', placeItems: 'center', color: 'var(--dim)' }}>Cargando mapa…</div>,
})

const AYUDA_MAPA: Partial<Record<AccionMapa, string>> = {
  ubicacion: 'Haz clic en el mapa o arrastra el pin para ubicar el restaurante',
  prueba: 'Haz clic en un punto para ver si queda dentro de la cobertura',
  dibujar: 'Marca al menos tres puntos y vuelve al primero para cerrar la zona',
  editar: 'Arrastra los vértices para ajustar el límite',
  mover: 'Arrastra una zona para moverla completa',
  eliminar: 'Haz clic en la zona que quieras quitar',
}

const TIPOS: { id: TipoCobertura; label: string }[] = [
  { id: 'DESACTIVADA', label: 'Apagada' },
  { id: 'RADIO', label: 'Radio' },
  { id: 'POLIGONO', label: 'Zonas' },
]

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

/** Área aproximada de un anillo en km² (fórmula esférica; suficiente para mostrar el tamaño de la zona). */
function areaKm2(anillo: number[][]) {
  const R = 6371.0088
  let suma = 0
  for (let i = 0; i < anillo.length - 1; i++) {
    const [l1, p1] = anillo[i]; const [l2, p2] = anillo[i + 1]
    suma += (l2 - l1) * Math.PI / 180 * (2 + Math.sin(p1 * Math.PI / 180) + Math.sin(p2 * Math.PI / 180))
  }
  return Math.abs(suma * R * R / 2)
}

function evaluarLocal(tipo: TipoCobertura, radioKm: number | null, zonas: FeatureCollection | null, origen: { lat: number; lng: number } | null, punto: { lat: number; lng: number }) {
  if (tipo === 'DESACTIVADA') return { ok: false, texto: 'Las entregas a domicilio están apagadas' }
  if (tipo === 'NO_CONFIGURADA') return { ok: false, texto: 'La cobertura no está configurada' }
  if (tipo === 'RADIO') {
    if (!origen || radioKm == null) return { ok: false, texto: 'Ubica el restaurante y escribe el radio' }
    const R = 6371.0088
    const dLat = (punto.lat - origen.lat) * Math.PI / 180
    const dLng = (punto.lng - origen.lng) * Math.PI / 180
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(origen.lat * Math.PI / 180) * Math.cos(punto.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2
    const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
    const t = km.toFixed(2).replace('.', ',')
    return km <= radioKm + 1e-9 ? { ok: true, texto: `Dentro de cobertura (${t} km)` } : { ok: false, texto: `Fuera de cobertura (${t} km, máximo ${etiquetaRadio(radioKm)})` }
  }
  const features = zonas?.features ?? []
  for (let i = 0; i < features.length; i++) {
    const f = features[i]
    if (f.geometry?.type === 'Polygon' && puntoEnPoligono(punto.lng, punto.lat, f.geometry.coordinates[0] as number[][])) return { ok: true, texto: `Dentro de la zona ${i + 1}` }
  }
  return { ok: false, texto: 'Fuera de las zonas de cobertura' }
}

function accionInicial(tipo?: TipoCobertura): AccionMapa {
  return tipo === 'POLIGONO' || tipo === 'RADIO' ? 'explorar' : 'ubicacion'
}

/** Entregas → Cobertura: ubicación del restaurante y zona donde se aceptan pedidos a domicilio. */
export default function CoberturaScreen() {
  const user = useAuthStore(s => s.user)
  const puedeGestionar = hasPermiso(user, 'delivery:config-gestionar')
  const { data: config, isLoading, isError } = useConfigRestaurante()
  if (!puedeGestionar) return <SinPermiso titulo="Cobertura" />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader title="Cobertura" />
      {isLoading ? <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--dim)' }}>Cargando…</div>
        : isError || !config ? <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--error)' }}>No se pudo cargar la configuración</div>
        : <FormularioCobertura key={JSON.stringify([config.direccion, config.lat, config.lng, config.tipoCobertura, config.radioMaxKm, config.zonasGeojson])} config={config} />}
    </div>
  )
}

function FormularioCobertura({ config }: { config: ConfigRestauranteResumen }) {
  const actualizarDireccion = useActualizarDireccion()
  const fijarCoordenadas = useFijarCoordenadas()
  const configurarCobertura = useConfigurarCobertura()
  const coordsGuardadas = useMemo(() => config.lat != null && config.lng != null ? { lat: config.lat, lng: config.lng } : null, [config.lat, config.lng])
  const [direccion, setDireccion] = useState(config.direccion ?? '')
  const [marcador, setMarcador] = useState<{ lat: number; lng: number } | null>(coordsGuardadas)
  const [tipo, setTipo] = useState<TipoCobertura>(config.tipoCobertura ?? 'NO_CONFIGURADA')
  const [radioTexto, setRadioTexto] = useState(config.radioMaxKm != null ? String(config.radioMaxKm) : '')
  const [zonas, setZonas] = useState<FeatureCollection | null>(config.zonasGeojson ?? null)
  const [accionMapa, setAccionMapa] = useState<AccionMapa>(() => coordsGuardadas ? accionInicial(config.tipoCobertura) : 'ubicacion')
  const [puntoPrueba, setPuntoPrueba] = useState<{ lat: number; lng: number } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const finalizarDibujo = useCallback(() => setAccionMapa(actual => actual === 'dibujar' ? 'explorar' : actual), [])
  const actualizarZonas = useCallback((borrador: FeatureCollection) => {
    setZonas(borrador)
    if (!borrador.features.length) setAccionMapa('explorar')
  }, [])

  const radio = interpretarRadio(radioTexto)
  const radioKm = radio.ok ? radio.km : null
  const direccionCambiada = direccion.trim() !== (config.direccion ?? '').trim()
  const marcadorCambiado = marcador != null && (coordsGuardadas == null || marcador.lat !== coordsGuardadas.lat || marcador.lng !== coordsGuardadas.lng)
  const guardada = { tipo: config.tipoCobertura ?? 'NO_CONFIGURADA', radioKm: config.radioMaxKm ?? null, zonas: config.zonasGeojson ?? null }
  const listaZonas = (zonas?.features ?? []).filter(f => f.geometry?.type === 'Polygon')
  const cantidadZonas = listaZonas.length
  const coberturaCambiada = tipo !== guardada.tipo
    || (tipo === 'RADIO' && (!radio.ok || radio.km !== guardada.radioKm))
    || (tipo === 'POLIGONO' && JSON.stringify(zonas?.features ?? []) !== JSON.stringify(guardada.zonas?.features ?? []))
  const tieneCambios = marcadorCambiado || coberturaCambiada
  const motivoBloqueo = accionMapa === 'dibujar' ? 'Termina o cancela el dibujo para guardar'
    : tipo === 'RADIO' && !radio.ok ? radio.error
    : tipo === 'RADIO' && radioKm == null ? 'Escribe el radio en kilómetros'
    : tipo === 'RADIO' && !marcador ? 'Ubica el restaurante en el mapa'
    : tipo === 'POLIGONO' && cantidadZonas === 0 ? 'Dibuja al menos una zona'
    : null
  const puedeGuardar = tieneCambios && !motivoBloqueo && !guardando

  const prueba = useMemo(() => puntoPrueba ? evaluarLocal(tipo, radioKm, zonas, marcador, puntoPrueba) : null, [puntoPrueba, tipo, radioKm, zonas, marcador])
  const ayuda = AYUDA_MAPA[accionMapa] ?? (tipo === 'POLIGONO' && cantidadZonas === 0 ? 'Pulsa «Dibujar» para trazar la primera zona' : null)

  const seleccionarTipo = (nuevo: TipoCobertura) => {
    if (tipo === nuevo) return
    setTipo(nuevo)
    // En Zonas sin ninguna dibujada, el mapa queda listo para dibujar la primera.
    setAccionMapa(nuevo === 'POLIGONO' && !(zonas?.features.length) ? 'dibujar' : accionInicial(nuevo))
    setPuntoPrueba(null)
  }
  const alternarHerramienta = (accion: AccionMapa) => {
    setAccionMapa(actual => actual === accion ? 'explorar' : accion)
    setPuntoPrueba(null)
  }
  const buscarDireccion = () => { const d = direccion.trim(); if (!d || actualizarDireccion.isPending) return; actualizarDireccion.mutate(d) }
  const descartar = () => {
    setMarcador(coordsGuardadas)
    setTipo(guardada.tipo)
    setRadioTexto(guardada.radioKm != null ? String(guardada.radioKm) : '')
    setZonas(guardada.zonas)
    setAccionMapa(accionInicial(guardada.tipo))
    setPuntoPrueba(null)
  }
  const quitarZonas = () => {
    if (!window.confirm('¿Quitar todas las zonas del borrador?')) return
    setAccionMapa('explorar')
    setPuntoPrueba(null)
    setZonas(null)
  }

  // Un solo «Guardar»: primero la ubicación (el radio se mide desde ella) y luego la cobertura.
  const guardar = async () => {
    if (!puedeGuardar) return
    const cobertura = tipo === 'RADIO' ? { tipoCobertura: 'RADIO' as const, radioKm: radio.ok ? radio.km ?? undefined : undefined }
      : tipo === 'POLIGONO' ? { tipoCobertura: 'POLIGONO' as const, zonasGeojson: zonas ?? undefined }
      : { tipoCobertura: tipo }
    setGuardando(true)
    setAccionMapa('explorar')
    setPuntoPrueba(null)
    try {
      if (marcadorCambiado && marcador) await fijarCoordenadas.mutateAsync(marcador)
      if (coberturaCambiada) await configurarCobertura.mutateAsync(cobertura)
    } catch {
      // Cada mutación ya muestra su propio aviso de error.
    } finally {
      setGuardando(false)
    }
  }

  const estado = tipo === 'RADIO' ? 'Por radio' : tipo === 'POLIGONO' ? 'Por zonas' : tipo === 'DESACTIVADA' ? 'Domicilios apagados' : 'Sin configurar'

  return (
    <div className="cobertura-layout">
      <aside className="card cobertura-panel">
        <div className="cobertura-paso">
          <p className="cobertura-paso-titulo">1 · Restaurante</p>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" style={{ flex: 1, minWidth: 0 }} value={direccion} onChange={e => setDireccion(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') buscarDireccion() }} placeholder="5 de Junio, Jaramijó, Manabí" aria-label="Dirección del restaurante" />
            <button type="button" className="btn-ghost" onClick={buscarDireccion} disabled={!direccionCambiada || !direccion.trim() || actualizarDireccion.isPending} title="Buscar la dirección y ubicarla en el mapa" aria-label="Buscar dirección"><Search size={15} /></button>
          </div>
          {marcador
            ? <p className="cobertura-estado ok" title={`${marcador.lat.toFixed(6)}, ${marcador.lng.toFixed(6)}`}><CheckCircle2 size={14} aria-hidden="true" /> {marcadorCambiado ? 'Nueva ubicación sin guardar' : 'Ubicado en el mapa'}</p>
            : <p className="cobertura-estado pendiente"><MapPin size={14} aria-hidden="true" /> Marca el restaurante en el mapa</p>}
        </div>

        <div className="cobertura-paso">
          <p className="cobertura-paso-titulo">2 · Cobertura <span className="cobertura-chip">{estado}</span></p>
          <div className="cobertura-segmentos" role="radiogroup" aria-label="Tipo de cobertura">
            {TIPOS.map(t => (
              <button key={t.id} type="button" role="radio" aria-checked={tipo === t.id} className={tipo === t.id ? 'activo' : undefined} onClick={() => seleccionarTipo(t.id)} disabled={guardando}>{t.label}</button>
            ))}
          </div>
          {tipo === 'RADIO' && (
            <div className={`cobertura-radio${radio.ok ? '' : ' invalido'}`}>
              <input inputMode="decimal" value={radioTexto} onChange={e => setRadioTexto(e.target.value)} placeholder="5" aria-invalid={!radio.ok} aria-label="Radio máximo de entrega en kilómetros" />
              <span>KM</span>
            </div>
          )}
          {tipo === 'DESACTIVADA' && <p className="cobertura-nota">Los clientes no podrán elegir entrega a domicilio.</p>}
          {tipo === 'NO_CONFIGURADA' && <p className="cobertura-nota">Elige radio o zonas para aceptar domicilios.</p>}
        </div>

        {tipo === 'POLIGONO' && (
          <div className="cobertura-paso">
            <p className="cobertura-paso-titulo">3 · Zonas dibujadas</p>
            {cantidadZonas === 0
              ? <p className="cobertura-nota">Aún no hay zonas. Pulsa «Dibujar» en el mapa.</p>
              : <ul className="cobertura-zonas">
                {listaZonas.map((f, i) => (
                  <li key={i}>
                    <span className="cobertura-color" style={{ background: colorZona(i).relleno }} />
                    Zona {i + 1}
                    <small>{areaKm2((f.geometry as Polygon).coordinates[0]).toFixed(1).replace('.', ',')} km²</small>
                  </li>
                ))}
              </ul>}
            {cantidadZonas > 0 && <button type="button" className="btn-ghost" onClick={quitarZonas} disabled={guardando} style={{ alignSelf: 'flex-start' }}><Trash2 size={14} /> Quitar todas</button>}
          </div>
        )}

        <div className="cobertura-pie">
          {tieneCambios
            ? <span style={{ color: '#805000', fontWeight: 700 }}>{motivoBloqueo ?? 'Cambios sin guardar'}</span>
            : <span style={{ color: 'var(--muted)' }}>Todo guardado</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={descartar} disabled={!tieneCambios || guardando}>Descartar</button>
            <button type="button" className="btn-fuchsia" style={{ flex: 1 }} onClick={guardar} disabled={!puedeGuardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      </aside>

      <MapaSelectorUbicacion
        pos={marcador}
        centroDefecto={CENTRO_DEFECTO}
        onSeleccionar={(lat, lng) => setMarcador({ lat, lng })}
        radioKm={tipo === 'RADIO' ? radioKm : null}
        modoCobertura={tipo}
        zonasGeojson={zonas}
        onZonasChange={actualizarZonas}
        puntoPrueba={puntoPrueba}
        onPuntoPrueba={(lat, lng) => setPuntoPrueba({ lat, lng })}
        accion={accionMapa}
        onAccion={alternarHerramienta}
        onFinDibujo={finalizarDibujo}
        ayuda={ayuda}
        resultadoPrueba={prueba}
        cantidadZonas={cantidadZonas}
        bloqueado={guardando}
      />
    </div>
  )
}
