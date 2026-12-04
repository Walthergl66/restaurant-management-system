'use client'
import { useEffect, useMemo, useRef } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Feature, FeatureCollection } from 'geojson'
import 'leaflet/dist/leaflet.css'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import '@geoman-io/leaflet-geoman-free'
import { radioEnMetros } from '../cobertura'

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
  modoCobertura?: 'DESACTIVADA' | 'RADIO' | 'POLIGONO' | 'NO_CONFIGURADA'
  zonasGeojson?: FeatureCollection | null
  onZonasChange?: (geojson: FeatureCollection) => void
  puntoPrueba?: { lat: number; lng: number } | null
  onPuntoPrueba?: (lat: number, lng: number) => void
  modoPrueba?: boolean
}

function CapturadorClick({ onSeleccionar, onPuntoPrueba, modoPrueba }: { onSeleccionar: (lat: number, lng: number) => void; onPuntoPrueba?: (lat: number, lng: number) => void; modoPrueba?: boolean }) {
  useMapEvents({
    click(e) {
      if (modoPrueba && onPuntoPrueba) onPuntoPrueba(e.latlng.lat, e.latlng.lng)
      else onSeleccionar(e.latlng.lat, e.latlng.lng)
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
  return <Circle ref={circulo} center={[lat, lng]} radius={radioEnMetros(radioKm)} pathOptions={{ color: '#16a34a', weight: 2, fillColor: '#22c55e', fillOpacity: 0.18 }} />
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

function EditorPoligonos({ zonasGeojson, onZonasChange, activo }: { zonasGeojson?: FeatureCollection | null; onZonasChange?: (geojson: FeatureCollection) => void; activo: boolean }) {
  const map = useMap()
  const layerRef = useRef<L.GeoJSON | null>(null)
  const onChangeRef = useRef(onZonasChange)
  useEffect(() => { onChangeRef.current = onZonasChange }, [onZonasChange])

  const emitir = () => {
    if (!layerRef.current || !onChangeRef.current) return
    const features: Feature[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    layerRef.current.eachLayer((layer: any) => {
      const gj = layer.toGeoJSON?.()
      if (gj?.type === 'Feature' && gj.geometry?.type === 'Polygon') features.push(gj)
      else if (gj?.type === 'Feature' && gj.geometry?.type === 'MultiPolygon') {
        for (const coords of gj.geometry.coordinates) features.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: coords } })
      }
    })
    onChangeRef.current({ type: 'FeatureCollection', features })
  }

  useEffect(() => {
    if (!layerRef.current) return
    layerRef.current.clearLayers()
    if (zonasGeojson?.features?.length) layerRef.current.addData(zonasGeojson as any) // eslint-disable-line @typescript-eslint/no-explicit-any
  }, [zonasGeojson])

  useEffect(() => {
    if (layerRef.current) return
    const layer = L.geoJSON((zonasGeojson as any) ?? { type: 'FeatureCollection', features: [] }, { // eslint-disable-line @typescript-eslint/no-explicit-any
      style: { color: '#16a34a', weight: 2, fillColor: '#22c55e', fillOpacity: 0.18 },
      onEachFeature: (_f, l) => {
        l.on('pm:edit pm:dragend pm:remove pm:cut', emitir)
      },
    }).addTo(map)
    layerRef.current = layer
    const onCreate = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const l = e.layer
      layer.addLayer(l)
      l.on('pm:edit pm:dragend pm:remove pm:cut', emitir)
      emitir()
    }
    const onRemove = () => emitir()
    const onEdit = () => emitir()
    map.on('pm:create', onCreate)
    map.on('pm:remove', onRemove)
    map.on('pm:globaleditmodetoggled pm:globaldragmodetoggled pm:globalremovalmodetoggled', onEdit)
    return () => {
      map.off('pm:create', onCreate)
      map.off('pm:remove', onRemove)
      map.off('pm:globaleditmodetoggled pm:globaldragmodetoggled pm:globalremovalmodetoggled', onEdit)
      layer.remove()
      layerRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map])

  useEffect(() => {
    const pm = (map as any).pm // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!pm) return
    pm.addControls({
      position: 'topright',
      drawMarker: false, drawCircleMarker: false, drawPolyline: false, drawRectangle: false, drawCircle: false, drawText: false, cutPolygon: false, rotateMode: false,
      drawPolygon: activo, editMode: activo, dragMode: activo, removalMode: activo,
    })
    if (!activo) {
      pm.disableDraw(); pm.disableGlobalEditMode(); pm.disableGlobalDragMode(); pm.disableGlobalRemovalMode()
    }
    return () => { try { pm.removeControls() } catch {} }
  }, [map, activo])

  return null
}

export default function MapaSelectorUbicacion({ pos, centroDefecto, onSeleccionar, radioKm, modoCobertura, zonasGeojson, onZonasChange, puntoPrueba, onPuntoPrueba, modoPrueba }: Props) {
  const centro = useMemo(() => pos ?? centroDefecto, [pos, centroDefecto])
  const mostrarRadio = modoCobertura === 'RADIO' && radioKm != null && pos != null
  const mostrarPoligonos = modoCobertura === 'POLIGONO'

  return (
    <div style={{ height: 360, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)' }}>
      <MapContainer center={[centro.lat, centro.lng]} zoom={pos ? 15 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <CapturadorClick onSeleccionar={onSeleccionar} onPuntoPrueba={onPuntoPrueba} modoPrueba={modoPrueba} />
        <ControlCentrar pos={pos} centroDefecto={centroDefecto} />
        {pos && !mostrarRadio && <CentrarEn lat={pos.lat} lng={pos.lng} />}
        {mostrarRadio && <ZonaRadio lat={pos.lat} lng={pos.lng} radioKm={radioKm!} />}
        {mostrarPoligonos && <EditorPoligonos zonasGeojson={zonasGeojson} onZonasChange={onZonasChange} activo={!modoPrueba} />}
        {pos && (
          <Marker position={[pos.lat, pos.lng]} icon={icono} draggable eventHandlers={{ dragend(e) { const m = e.target as L.Marker; const { lat, lng } = m.getLatLng(); onSeleccionar(lat, lng) } }} />
        )}
        {puntoPrueba && <Marker position={[puntoPrueba.lat, puntoPrueba.lng]} icon={iconoPrueba} />}
      </MapContainer>
    </div>
  )
}
