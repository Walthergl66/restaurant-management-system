'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Circle, MapContainer, Marker, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Feature, FeatureCollection, Polygon } from 'geojson'
import { Hamburger, LocateFixed, MapPin, Move, Pencil, Pentagon, TestTube2, Trash2 } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import '@geoman-io/leaflet-geoman-free'
import { radioEnMetros } from '../cobertura'
import type { TipoCobertura } from '../types'

export type AccionMapa = 'explorar' | 'ubicacion' | 'prueba' | 'dibujar' | 'editar' | 'mover' | 'eliminar'

/** Colores de marca para las zonas, en el mismo orden que la lista del panel. */
export const COLORES_ZONA = [
  { borde: '#BA7517', relleno: '#EF9F27' },
  { borde: '#993556', relleno: '#D4537E' },
  { borde: '#534AB7', relleno: '#7F77DD' },
  { borde: '#0F6E56', relleno: '#1D9E75' },
]
export const colorZona = (i: number) => COLORES_ZONA[i % COLORES_ZONA.length]
const estiloZona = (i: number): L.PathOptions => ({ color: colorZona(i).borde, weight: 2, fillColor: colorZona(i).relleno, fillOpacity: 0.22 })
const estiloRadio: L.PathOptions = { color: '#BA7517', weight: 2, fillColor: '#EF9F27', fillOpacity: 0.16 }

// Pin propio con la hamburguesa de la marca; se dibuja en el código para no depender de imágenes externas.
const iconoRestaurante = L.divIcon({
  className: '',
  html: `<div class="mapa-pin"><span>${renderToStaticMarkup(<Hamburger size={18} strokeWidth={2.2} />)}</span><i></i></div>`,
  iconSize: [38, 48], iconAnchor: [19, 48],
})

const iconoPrueba = L.divIcon({
  className: '',
  html: '<div style="width:16px;height:16px;border-radius:50%;border:3px solid #fff;background:#2563eb;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>',
  iconSize: [16, 16], iconAnchor: [8, 8],
})

interface Props {
  pos: { lat: number; lng: number } | null
  centroDefecto: { lat: number; lng: number }
  onSeleccionar: (lat: number, lng: number) => void
  radioKm?: number | null
  modoCobertura: TipoCobertura
  zonasGeojson: FeatureCollection | null
  onZonasChange: (geojson: FeatureCollection) => void
  puntoPrueba?: { lat: number; lng: number } | null
  onPuntoPrueba: (lat: number, lng: number) => void
  accion: AccionMapa
  onAccion: (accion: AccionMapa) => void
  onFinDibujo: () => void
  ayuda: string | null
  resultadoPrueba: { ok: boolean; texto: string } | null
  cantidadZonas: number
  bloqueado: boolean
}

function CapturadorClick({ onSeleccionar, onPuntoPrueba, accion }: Pick<Props, 'onSeleccionar' | 'onPuntoPrueba' | 'accion'>) {
  useMapEvents({
    click({ latlng: { lat, lng } }) {
      if (accion === 'prueba') onPuntoPrueba(lat, lng)
      if (accion === 'ubicacion') onSeleccionar(lat, lng)
    },
  })
  return null
}

function CentrarEn({ lat, lng, zoom }: { lat: number; lng: number; zoom?: number }) {
  const map = useMap()
  const prev = useRef('')
  useEffect(() => {
    const clave = `${lat},${lng},${zoom ?? ''}`
    if (prev.current !== clave) {
      prev.current = clave
      if (zoom) map.setView([lat, lng], zoom)
      else map.setView([lat, lng], map.getZoom())
    }
  }, [lat, lng, zoom, map])
  return null
}

function ZonaRadio({ lat, lng, radioKm }: { lat: number; lng: number; radioKm: number }) {
  const map = useMap()
  const circulo = useRef<L.Circle | null>(null)
  useEffect(() => {
    if (circulo.current) map.fitBounds(circulo.current.getBounds(), { padding: [24, 24] })
  }, [lat, lng, radioKm, map])
  return <Circle ref={circulo} center={[lat, lng]} radius={radioEnMetros(radioKm)} pathOptions={estiloRadio} />
}

/** Pinta cada zona con su color según el orden, igual que la lista del panel. */
function colorear(capas: L.GeoJSON) {
  let i = 0
  capas.eachLayer(capa => { if (capa instanceof L.Polygon) capa.setStyle(estiloZona(i++)) })
}

function EditorPoligonos({ zonasGeojson, onZonasChange, accion, onFinDibujo }: Pick<Props, 'zonasGeojson' | 'onZonasChange' | 'accion' | 'onFinDibujo'>) {
  const map = useMap()
  const zonasRef = useRef<L.GeoJSON | null>(null)
  const ultimaEmision = useRef<FeatureCollection | null>(null)

  useEffect(() => {
    const capas = L.geoJSON(undefined, { style: estiloZona(0) }).addTo(map)
    zonasRef.current = capas
    ultimaEmision.current = null
    map.pm.setLang('es')
    map.pm.setGlobalOptions({ layerGroup: capas })

    function emitir() {
      const features: Feature<Polygon>[] = []
      capas.eachLayer(capa => {
        if (!(capa instanceof L.Polygon)) return
        const { geometry } = capa.toGeoJSON(false)
        const poligonos = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
        for (const coordinates of poligonos) {
          features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates } })
        }
      })
      colorear(capas)
      const borrador: FeatureCollection = { type: 'FeatureCollection', features }
      // Conserva las capas y sus controles cuando React recibe un cambio del mapa.
      ultimaEmision.current = borrador
      onZonasChange(borrador)
    }

    const alEliminar: L.PM.RemoveEventHandler = ({ layer }) => {
      capas.removeLayer(layer)
      emitir()
    }

    capas.on('pm:edit pm:dragend', emitir)
    map.on('pm:create', emitir)
    map.on('pm:remove', alEliminar)
    return () => {
      capas.off('pm:edit pm:dragend', emitir)
      map.off('pm:create', emitir)
      map.off('pm:remove', alEliminar)
      map.pm.setGlobalOptions({ layerGroup: map })
      capas.remove()
      zonasRef.current = null
    }
  }, [map, onZonasChange])

  useEffect(() => {
    if (zonasGeojson === ultimaEmision.current) return
    ultimaEmision.current = null
    const capas = zonasRef.current
    if (!capas) return
    capas.clearLayers()
    if (zonasGeojson) capas.addData(zonasGeojson)
    colorear(capas)
  }, [zonasGeojson])

  useEffect(() => {
    const { pm } = map
    if (accion === 'dibujar') {
      const zoomDobleClicActivo = map.doubleClickZoom.enabled()
      // Leaflet también interpreta dos toques seguidos como un gesto de zoom.
      map.doubleClickZoom.disable()
      map.on('pm:drawend', onFinDibujo)
      pm.enableDraw('Polygon', { allowSelfIntersection: false, snappable: false, pathOptions: estiloZona(zonasRef.current?.getLayers().length ?? 0) })
      return () => {
        // Una cancelación al cambiar de herramienta no debe volver a cambiar el modo.
        map.off('pm:drawend', onFinDibujo)
        pm.disableDraw()
        if (zoomDobleClicActivo) map.doubleClickZoom.enable()
      }
    }
    if (accion === 'editar') {
      pm.enableGlobalEditMode({ allowSelfIntersection: false, snappable: false, removeLayerBelowMinVertexCount: false })
      return () => pm.disableGlobalEditMode()
    }
    if (accion === 'mover') {
      pm.enableGlobalDragMode()
      return () => pm.disableGlobalDragMode()
    }
    if (accion === 'eliminar') {
      pm.enableGlobalRemovalMode()
      return () => pm.disableGlobalRemovalMode()
    }
  }, [map, accion, onFinDibujo])

  return null
}

export default function MapaSelectorUbicacion(props: Props) {
  const { pos, centroDefecto, onSeleccionar, radioKm, modoCobertura, zonasGeojson, onZonasChange, puntoPrueba, onPuntoPrueba, accion, onAccion, onFinDibujo, ayuda, resultadoPrueba, cantidadZonas, bloqueado } = props
  const [mapa, setMapa] = useState<L.Map | null>(null)
  const centro = useMemo(() => pos ?? centroDefecto, [pos, centroDefecto])
  const mostrarRadio = modoCobertura === 'RADIO' && radioKm != null && pos != null
  const mostrarPoligonos = modoCobertura === 'POLIGONO'

  const herramientas: { accion: AccionMapa; label: string; Icon: typeof Pentagon; visible: boolean; deshabilitada?: boolean }[] = [
    { accion: 'dibujar', label: accion === 'dibujar' ? 'Cancelar dibujo' : 'Dibujar zona', Icon: Pentagon, visible: mostrarPoligonos },
    { accion: 'editar', label: 'Editar vértices', Icon: Pencil, visible: mostrarPoligonos, deshabilitada: cantidadZonas === 0 },
    { accion: 'mover', label: 'Mover zona', Icon: Move, visible: mostrarPoligonos, deshabilitada: cantidadZonas === 0 },
    { accion: 'eliminar', label: 'Quitar zona', Icon: Trash2, visible: mostrarPoligonos, deshabilitada: cantidadZonas === 0 },
    { accion: 'ubicacion', label: 'Mover el restaurante', Icon: MapPin, visible: true },
    { accion: 'prueba', label: 'Probar un punto', Icon: TestTube2, visible: modoCobertura === 'RADIO' || mostrarPoligonos },
  ]

  return (
    <div className="mapa-cobertura">
      <MapContainer ref={setMapa} center={[centro.lat, centro.lng]} zoom={pos ? 15 : 12} zoomControl={false} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ZoomControl position="bottomright" />
        <CapturadorClick onSeleccionar={onSeleccionar} onPuntoPrueba={onPuntoPrueba} accion={accion} />
        {pos && !mostrarRadio && <CentrarEn lat={pos.lat} lng={pos.lng} />}
        {mostrarRadio && <ZonaRadio lat={pos.lat} lng={pos.lng} radioKm={radioKm!} />}
        {mostrarPoligonos && <EditorPoligonos zonasGeojson={zonasGeojson} onZonasChange={onZonasChange} accion={accion} onFinDibujo={onFinDibujo} />}
        {pos && (
          <Marker position={[pos.lat, pos.lng]} icon={iconoRestaurante} pmIgnore draggable={accion === 'ubicacion'} eventHandlers={{ dragend(e) { const m = e.target as L.Marker; const { lat, lng } = m.getLatLng(); onSeleccionar(lat, lng) } }} />
        )}
        {puntoPrueba && <Marker position={[puntoPrueba.lat, puntoPrueba.lng]} icon={iconoPrueba} pmIgnore />}
      </MapContainer>

      {ayuda && <div className="mapa-aviso" role="status">{ayuda}</div>}

      <div className="mapa-herramientas" role="toolbar" aria-label="Herramientas del mapa">
        {herramientas.filter(h => h.visible).map(({ accion: a, label, Icon, deshabilitada }) => (
          <button key={a} type="button" title={label} aria-label={label} aria-pressed={accion === a} disabled={bloqueado || deshabilitada} onClick={() => onAccion(a)}>
            <Icon size={18} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="mapa-herramientas mapa-centrar">
        <button type="button" title="Centrar en el restaurante" aria-label="Centrar en el restaurante" onClick={() => { const t = pos ?? centroDefecto; mapa?.setView([t.lat, t.lng], pos ? 15 : 13) }}>
          <LocateFixed size={18} aria-hidden="true" />
        </button>
      </div>

      {resultadoPrueba && <div className={`mapa-resultado ${resultadoPrueba.ok ? 'ok' : 'fuera'}`} role="status">{resultadoPrueba.texto}</div>}
    </div>
  )
}
