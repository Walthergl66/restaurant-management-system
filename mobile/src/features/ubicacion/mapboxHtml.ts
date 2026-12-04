import type { Coordenada } from './useUbicacionActual';

interface CrearMapaHtmlParams {
  token: string;
  initial: Coordenada;
  zona: { lat: number; lng: number; radio: number } | null;
  tieneValor: boolean;
}

/** Documento del mapa GL que corre dentro del WebView de Expo. */
export function crearMapaHtml({ token, initial, zona, tieneValor }: CrearMapaHtmlParams): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <link href="https://api.mapbox.com/mapbox-gl-js/v3.30.0/mapbox-gl.css" rel="stylesheet" />
    <script src="https://api.mapbox.com/mapbox-gl-js/v3.30.0/mapbox-gl.js"></script>
    <style>
      html, body, #map { position: absolute; inset: 0; height: 100%; width: 100%; margin: 0; padding: 0; background: #202022; overflow: hidden; }
      .mapboxgl-ctrl-logo { opacity: .75; }
      .mapboxgl-ctrl-attrib { font-size: 9px !important; background: rgba(20,20,20,.74) !important; color: #c9c4bc !important; }
      .mapboxgl-ctrl-attrib a { color: #f8eee2 !important; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      const token = ${JSON.stringify(token)};
      const initial = ${JSON.stringify({ lat: initial.latitude, lng: initial.longitude })};
      const zona = ${JSON.stringify(zona)};
      const tieneValor = ${JSON.stringify(tieneValor)};
      if (!token) {
        const note = document.createElement('div');
        note.textContent = 'Configura EXPO_PUBLIC_MAPBOX_TOKEN para cargar el mapa.';
        note.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;color:#f8eee2;font:600 13px system-ui;background:#202022;padding:20px;text-align:center;';
        document.body.appendChild(note);
        if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'map-error' }));
      } else {
        mapboxgl.accessToken = token;
        const map = new mapboxgl.Map({
          container: 'map',
          style: 'mapbox://styles/mapbox/standard',
          center: [initial.lng, initial.lat],
          zoom: tieneValor ? 15 : 14,
          pitch: 54,
          bearing: -24,
          attributionControl: true,
          pitchWithRotate: false,
          dragRotate: false,
          config: { basemap: { lightPreset: 'night', theme: 'monochrome', show3dObjects: true } }
        });
        window.mapa = map;

        const collection = features => ({ type: 'FeatureCollection', features });
        const point = (lng, lat, kind, label) => ({
          type: 'Feature', properties: { kind, label },
          geometry: { type: 'Point', coordinates: [lng, lat] }
        });
        let destino = { lng: initial.lng, lat: initial.lat };
        let origen = null;
        const puntos = () => {
          const features = [point(destino.lng, destino.lat, 'destino', 'Tu dirección')];
          if (origen) features.push(point(origen.lng, origen.lat, 'origen', 'Estación Burger'));
          return collection(features);
        };
        const polygonCircle = (center, radiusM) => {
          const coords = [];
          const earth = 6378137;
          const lat = center.lat * Math.PI / 180;
          const lng = center.lng * Math.PI / 180;
          const angular = radiusM / earth;
          for (let i = 0; i <= 72; i++) {
            const bearing = 2 * Math.PI * i / 72;
            const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
            const nextLng = lng + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat), Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
            coords.push([nextLng * 180 / Math.PI, nextLat * 180 / Math.PI]);
          }
          return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } };
        };
        const decodePolyline = (encoded, precision = 5) => {
          let index = 0, lat = 0, lng = 0;
          const coordinates = [];
          const factor = Math.pow(10, precision);
          while (index < encoded.length) {
            let result = 0, shift = 0, byte;
            do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < encoded.length);
            lat += (result & 1) ? ~(result >> 1) : (result >> 1);
            result = 0; shift = 0;
            do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < encoded.length);
            lng += (result & 1) ? ~(result >> 1) : (result >> 1);
            coordinates.push([lng / factor, lat / factor]);
          }
          return coordinates;
        };
        const setDestination = (lat, lng, notify) => {
          destino = { lat, lng };
          origen = null;
          if (map.getSource('ruta')) map.getSource('ruta').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[lng, lat], [lng, lat]] } });
          if (map.getSource('puntos')) map.getSource('puntos').setData(puntos());
          if (notify && window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'select', lat, lng }));
        };
        window.limpiarRuta = () => {
          origen = null;
          if (map.getSource('ruta')) map.getSource('ruta').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[destino.lng, destino.lat], [destino.lng, destino.lat]] } });
          if (map.getSource('puntos')) map.getSource('puntos').setData(puntos());
        };
        window.fijarMarcador = (lat, lng) => {
          setDestination(lat, lng, false);
          map.flyTo({ center: [lng, lat], zoom: 16, duration: 450 });
        };
        window.cambiarVista3d = activar => {
          map.easeTo({ pitch: activar ? 54 : 0, bearing: activar ? -24 : 0, duration: 500 });
          map.setConfigProperty('basemap', 'show3dObjects', !!activar);
        };
        window.centrarMapa = () => map.flyTo({ center: [destino.lng, destino.lat], zoom: 16, duration: 500 });
        window.dibujarRuta = (encoded, origenLat, origenLng, destinoLng, destinoLat) => {
          origen = { lat: origenLat, lng: origenLng };
          destino = { lat: destinoLat, lng: destinoLng };
          const coordinates = decodePolyline(encoded);
          const routeData = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } };
          if (map.getSource('ruta')) map.getSource('ruta').setData(routeData);
          if (map.getSource('puntos')) map.getSource('puntos').setData(puntos());
          if (coordinates.length > 1) {
            const bounds = coordinates.reduce((b, p) => b.extend(p), new mapboxgl.LngLatBounds(coordinates[0], coordinates[0]));
            map.fitBounds(bounds, { padding: { top: 48, right: 54, bottom: 60, left: 54 }, maxZoom: 16, duration: 550 });
          }
        };

        map.on('load', () => {
          if (zona) {
            map.addSource('cobertura', { type: 'geojson', data: polygonCircle(zona, zona.radio) });
            map.addLayer({ id: 'cobertura-fill', type: 'fill', source: 'cobertura', slot: 'bottom', paint: { 'fill-color': '#f5a623', 'fill-opacity': 0.10 } });
            map.addLayer({ id: 'cobertura-line', type: 'line', source: 'cobertura', slot: 'middle', paint: { 'line-color': '#f5a623', 'line-opacity': 0.38, 'line-width': 1.5, 'line-dasharray': [2, 2] } });
          }
          map.addSource('ruta', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[initial.lng, initial.lat], [initial.lng, initial.lat]] } } });
          map.addLayer({ id: 'ruta-resplandor', type: 'line', source: 'ruta', slot: 'top', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#f5a623', 'line-opacity': 0.28, 'line-width': 11 } });
          map.addLayer({ id: 'ruta-principal', type: 'line', source: 'ruta', slot: 'top', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffad16', 'line-width': 5 } });
          map.addSource('puntos', { type: 'geojson', data: puntos() });
          map.addLayer({ id: 'puntos-circulo', type: 'circle', source: 'puntos', slot: 'top', paint: {
            'circle-radius': ['match', ['get', 'kind'], 'origen', 9, 10],
            'circle-color': ['match', ['get', 'kind'], 'origen', '#f5a623', '#ffad16'],
            'circle-stroke-color': '#fff7eb', 'circle-stroke-width': 3
          } });
          map.addLayer({ id: 'puntos-etiqueta', type: 'symbol', source: 'puntos', slot: 'top', layout: {
            'text-field': ['get', 'label'], 'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
            'text-size': 11, 'text-offset': [0, 1.5], 'text-anchor': 'top'
          }, paint: { 'text-color': '#fff4e5', 'text-halo-color': '#202022', 'text-halo-width': 1.4 } });
          map.on('click', event => setDestination(event.lngLat.lat, event.lngLat.lng, true));
          if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'loaded' }));
        });
        map.on('error', event => {
          if (event && event.error && window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'map-error' }));
        });
      }
    </script>
  </body>
</html>`;
}
