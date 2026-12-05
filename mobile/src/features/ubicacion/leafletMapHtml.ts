import type { Coordenada } from './useUbicacionActual';

interface CrearMapaHtmlParams {
  token: string;
  initial: Coordenada;
  zona: { lat: number; lng: number; radio: number } | null;
  tieneValor: boolean;
}

/** Mapa Leaflet 2D de checkout con teselas oscuras y ruta de entrega. */
export function crearMapaHtml({ token, initial, zona, tieneValor }: CrearMapaHtmlParams): string {
  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <style>
      * { box-sizing: border-box; }
      html, body, #map { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #202022; }
      .leaflet-container { background: #252525; font: 12px system-ui, -apple-system, sans-serif; }
      .map-respaldo .leaflet-tile-pane { filter: grayscale(.75) brightness(.68) contrast(1.12); }
      .leaflet-control-attribution { padding: 2px 5px !important; border-radius: 8px 0 0 0; background: rgba(25,25,26,.78) !important; color: #c7c0b8 !important; font-size: 9px !important; }
      .leaflet-control-attribution a { color: #f8eee2 !important; }
      .leaflet-control-zoom { overflow: hidden; border: 1px solid rgba(248,238,226,.17) !important; border-radius: 12px !important; box-shadow: 0 5px 18px rgba(0,0,0,.26) !important; }
      .leaflet-control-zoom a { width: 34px !important; height: 34px !important; line-height: 34px !important; border: 0 !important; background: rgba(30,29,28,.94) !important; color: #fff8ef !important; }
      .leaflet-control-zoom a:hover { background: #3a3835 !important; }
      .destination-pin { width: 30px; height: 30px; display: grid; place-items: center; border: 3px solid #fff8ef; border-radius: 50% 50% 50% 5px; background: #ffa000; box-shadow: 0 4px 12px rgba(0,0,0,.5); transform: rotate(-45deg); }
      .destination-pin::after { content: ''; width: 8px; height: 8px; border: 2px solid #202022; border-radius: 50%; background: #fff8ef; }
      .restaurant-pin { width: 38px; height: 38px; display: grid; place-items: center; border: 3px solid #fff8ef; border-radius: 50%; background: #ffa000; box-shadow: 0 4px 14px rgba(0,0,0,.45); font-size: 19px; }
      .leaflet-marker-icon { background: transparent; border: 0; }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script>
      const initial = ${JSON.stringify({ lat: initial.latitude, lng: initial.longitude })};
      const token = ${JSON.stringify(token)};
      const zona = ${JSON.stringify(zona)};
      const tieneValor = ${JSON.stringify(tieneValor)};
      const notify = data => window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(data));
      const iniciarMapa = () => {
        if (!window.L) {
          document.body.insertAdjacentHTML('beforeend', '<div style="position:absolute;inset:0;display:grid;place-items:center;padding:24px;color:#fff8ef;text-align:center;font:600 13px system-ui;background:#202022">No se pudo abrir el mapa. Busca tu dirección o usa tu ubicación actual.</div>');
          notify({ type: 'map-error' });
          return;
        }

        const map = L.map('map', {
          zoomControl: false,
          preferCanvas: true,
          zoomAnimation: true,
          fadeAnimation: true,
          markerZoomAnimation: true,
          tap: true
        });
        window.mapa = map;
        L.control.zoom({ position: 'bottomright' }).addTo(map);

        const capaCarto = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
          maxZoom: 20,
          subdomains: 'abcd',
          attribution: '&copy; OpenStreetMap &copy; CARTO'
        });
        let erroresTesela = 0;
        const capaRespaldo = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors'
        });
        const capasBase = token ? [L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/dark-v11/tiles/{z}/{x}/{y}?access_token=' + encodeURIComponent(token), {
          tileSize: 512,
          zoomOffset: -1,
          maxZoom: 20,
          attribution: '&copy; Mapbox &copy; OpenStreetMap contributors'
        }), capaCarto, capaRespaldo] : [capaCarto, capaRespaldo];
        let capaActiva = 0;
        let capa = capasBase[capaActiva].addTo(map);
        capasBase.forEach((capaBase, indice) => {
          capaBase.on('tileload', () => {
            if (indice !== capaActiva) return;
            erroresTesela = 0;
            notify({ type: 'tiles-loaded' });
          });
          capaBase.on('tileerror', () => {
            if (indice !== capaActiva) return;
            erroresTesela += 1;
            if (erroresTesela >= 3) {
              erroresTesela = 0;
              map.removeLayer(capa);
              capaActiva += 1;
              if (capaActiva < capasBase.length) {
                if (capaActiva === capasBase.length - 1) map.getContainer().classList.add('map-respaldo');
                capa = capasBase[capaActiva].addTo(map);
              } else {
                notify({ type: 'tiles-unavailable' });
              }
            }
          });
        });

        const pinDestino = L.divIcon({ className: '', html: '<div class="destination-pin"></div>', iconSize: [30, 30], iconAnchor: [15, 28] });
        const pinRestaurante = L.divIcon({ className: '', html: '<div class="restaurant-pin">🍔</div>', iconSize: [38, 38], iconAnchor: [19, 19] });
        let destino = { lat: initial.lat, lng: initial.lng };
        let marcadorDestino = L.marker([destino.lat, destino.lng], { draggable: true, icon: pinDestino, zIndexOffset: 1000 }).addTo(map);
        let marcadorOrigen = null;
        let rutaHalo = null;
        let rutaLinea = null;
        let cobertura = null;
        if (zona) {
          cobertura = L.circle([zona.lat, zona.lng], {
            radius: zona.radio,
            color: '#ffa000',
            weight: 2,
            opacity: .8,
            dashArray: '7 7',
            fillColor: '#ffa000',
            fillOpacity: .08
          }).addTo(map);
        }

        const limpiarRuta = () => {
          if (rutaHalo) map.removeLayer(rutaHalo);
          if (rutaLinea) map.removeLayer(rutaLinea);
          if (marcadorOrigen) map.removeLayer(marcadorOrigen);
          rutaHalo = null;
          rutaLinea = null;
          marcadorOrigen = null;
        };
        const cambiarDestino = (lat, lng, avisar) => {
          destino = { lat, lng };
          marcadorDestino.setLatLng([lat, lng]);
          limpiarRuta();
          if (avisar) notify({ type: 'select', lat, lng });
        };
        const fijarMarcador = (lat, lng) => {
          cambiarDestino(lat, lng, false);
          map.setView([lat, lng], 16, { animate: true });
        };
        window.fijarMarcador = fijarMarcador;
        window.limpiarRuta = limpiarRuta;
        window.centrarMapa = (lat, lng) => map.setView([lat ?? destino.lat, lng ?? destino.lng], 16, { animate: true });
        window.dibujarRuta = (encoded, origenLat, origenLng, destinoLng, destinoLat) => {
          let index = 0, lat = 0, lng = 0;
          const puntos = [];
          while (index < encoded.length) {
            let resultado = 0, shift = 0, byte;
            do { byte = encoded.charCodeAt(index++) - 63; resultado |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < encoded.length);
            lat += (resultado & 1) ? ~(resultado >> 1) : (resultado >> 1);
            resultado = 0; shift = 0;
            do { byte = encoded.charCodeAt(index++) - 63; resultado |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && index < encoded.length);
            lng += (resultado & 1) ? ~(resultado >> 1) : (resultado >> 1);
            puntos.push([lat / 1e5, lng / 1e5]);
          }
          if (puntos.length < 2) return;
          limpiarRuta();
          destino = { lat: destinoLat, lng: destinoLng };
          marcadorDestino.setLatLng([destinoLat, destinoLng]);
          marcadorOrigen = L.marker([origenLat, origenLng], { icon: pinRestaurante, zIndexOffset: 900, title: 'Estación Burger' }).addTo(map);
          rutaHalo = L.polyline(puntos, { color: '#ffa000', weight: 13, opacity: .3, lineCap: 'round', lineJoin: 'round' }).addTo(map);
          rutaLinea = L.polyline(puntos, { color: '#ffad16', weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
          map.fitBounds(rutaLinea.getBounds(), { padding: [42, 42], maxZoom: 16, animate: true });
        };

        map.on('click', event => cambiarDestino(event.latlng.lat, event.latlng.lng, true));
        marcadorDestino.on('dragend', event => {
          const punto = event.target.getLatLng();
          cambiarDestino(punto.lat, punto.lng, true);
        });
        if (zona && !tieneValor) map.fitBounds(cobertura.getBounds(), { padding: [24, 24] });
        else map.setView([initial.lat, initial.lng], tieneValor ? 15 : 14);
        map.whenReady(() => notify({ type: 'loaded' }));
      };
      if (window.L) iniciarMapa();
      else {
        const respaldo = document.createElement('script');
        respaldo.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
        respaldo.onload = iniciarMapa;
        respaldo.onerror = iniciarMapa;
        document.head.appendChild(respaldo);
      }
    </script>
  </body>
</html>`;
}
