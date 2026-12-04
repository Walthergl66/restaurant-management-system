'use client'
import { useEffect, useMemo, useRef } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Feature, FeatureCollection, Polygon } from 'geojson'
import 'leaflet/dist/leaflet.css'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import '@geoman-io/leaflet-geoman-free'
import { radioEnMetros } from '../cobertura'
import type { TipoCobertura } from '../types'

export type AccionMapa = 'explorar' | 'ubicacion' | 'prueba' | 'dibujar' | 'editar' | 'mover' | 'eliminar'

const estiloZona = { color: '#16a34a', weight: 2, fillColor: '#22c55e', fillOpacity: 0.18 }

const icono = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34], shadowSize: [41, 41],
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
  onFinDibujo: () => void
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
  return <Circle ref={circulo} center={[lat, lng]} radius={radioEnMetros(radioKm)} pathOptions={estiloZona} />
}

function ControlCentrar({ pos, centroDefecto }: { pos: { lat: number; lng: number } | null; centroDefecto: { lat: number; lng: number } }) {
  const map = useMap()
  useEffect(() => {
    const control = new L.Control({ position: 'topleft' })
    control.onAdd = () => {
      const btn = L.DomUtil.create('button', '')
      btn.type = 'button'
      btn.title = 'Centrar en el restaurante'
      btn.innerHTML = '⌖'
      btn.style.cssText = 'width:34px;height:34px;line-height:30px;font-size:20px;background:#fff;border:2px solid rgba(0,0,0,.2);border-radius:4px;cursor:pointer;'
      L.DomEvent.disableClickPropagation(btn)
      btn.onclick = () => {
        const target = pos ?? centroDefecto
        map.setView([target.lat, target.lng], pos ? 15 : 13)
      }
      return btn
    }
    control.addTo(map)
    return () => { control.remove() }
  }, [map, pos, centroDefecto])
  return null
}

function EditorPoligonos({ zonasGeojson, onZonasChange, accion, onFinDibujo }: Pick<Props, 'zonasGeojson' | 'onZonasChange' | 'accion' | 'onFinDibujo'>) {
  const map = useMap()
  const zonasRef = useRef<L.GeoJSON | null>(null)
  const ultimaEmision = useRef<FeatureCollection | null>(null)

  useEffect(() => {
    const capas = L.geoJSON(undefined, { style: estiloZona }).addTo(map)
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
    capas?.clearLayers()
    if (zonasGeojson) capas?.addData(zonasGeojson)
  }, [zonasGeojson])

  useEffect(() => {
    const { pm } = map
    if (accion === 'dibujar') {
      const zoomDobleClicActivo = map.doubleClickZoom.enabled()
      // Leaflet también interpreta dos toques seguidos como un gesto de zoom.
      map.doubleClickZoom.disable()
      map.on('pm:drawend', onFinDibujo)
      pm.enableDraw('Polygon', { allowSelfIntersection: false, snappable: false, pathOptions: estiloZona })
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

export default function MapaSelectorUbicacion({ pos, centroDefecto, onSeleccionar, radioKm, modoCobertura, zonasGeojson, onZonasChange, puntoPrueba, onPuntoPrueba, accion, onFinDibujo }: Props) {
  const centro = useMemo(() => pos ?? centroDefecto, [pos, centroDefecto])
  const mostrarRadio = modoCobertura === 'RADIO' && radioKm != null && pos != null
  const mostrarPoligonos = modoCobertura === 'POLIGONO'

  return (
    <div style={{ height: 360, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)' }}>
      <MapContainer center={[centro.lat, centro.lng]} zoom={pos ? 15 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <CapturadorClick onSeleccionar={onSeleccionar} onPuntoPrueba={onPuntoPrueba} accion={accion} />
        <ControlCentrar pos={pos} centroDefecto={centroDefecto} />
        {pos && !mostrarRadio && <CentrarEn lat={pos.lat} lng={pos.lng} />}
        {mostrarRadio && <ZonaRadio lat={pos.lat} lng={pos.lng} radioKm={radioKm!} />}
        {mostrarPoligonos && <EditorPoligonos zonasGeojson={zonasGeojson} onZonasChange={onZonasChange} accion={accion} onFinDibujo={onFinDibujo} />}
        {pos && (
          <Marker position={[pos.lat, pos.lng]} icon={icono} pmIgnore draggable={accion === 'ubicacion'} eventHandlers={{ dragend(e) { const m = e.target as L.Marker; const { lat, lng } = m.getLatLng(); onSeleccionar(lat, lng) } }} />
        )}
        {puntoPrueba && <Marker position={[puntoPrueba.lat, puntoPrueba.lng]} icon={iconoPrueba} pmIgnore />}
      </MapContainer>
    </div>
  )
}
