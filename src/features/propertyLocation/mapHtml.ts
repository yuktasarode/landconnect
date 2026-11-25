import { hasValidCoordinates, type PropertyCoordinates } from './locationUtils';

export type LatLng = { latitude: number; longitude: number };
export type MapMarker = LatLng & { id: string; label: string };

/** Messages the map page sends back to React Native. */
export type MapEvent =
  | { type: 'ready' }
  | { type: 'markerPress'; id: string }
  | { type: 'pick'; latitude: number; longitude: number };

/** Centre of India — a sensible default view for a land marketplace in INR. */
export const DEFAULT_CENTER: LatLng = { latitude: 22.5, longitude: 79 };
export const DEFAULT_ZOOM = 4;

/** Keeps only listings whose coordinates are valid, in the shape the map needs. */
export function toMapMarkers<T extends PropertyCoordinates & { id: string; title: string; price?: number }>(items: T[]): MapMarker[] {
  return items.flatMap((item) => {
    if (!hasValidCoordinates(item)) return [];
    const price = typeof item.price === 'number' ? ` · ₹${formatShortPrice(item.price)}` : '';
    return [{ id: item.id, latitude: item.latitude, longitude: item.longitude, label: `${item.title}${price}` }];
  });
}

/** 2500000 → "25L", 12000000 → "1.2Cr" (Indian short form used on pins). */
export function formatShortPrice(price: number): string {
  if (price >= 1e7) return `${trim(price / 1e7)}Cr`;
  if (price >= 1e5) return `${trim(price / 1e5)}L`;
  if (price >= 1e3) return `${trim(price / 1e3)}K`;
  return String(Math.round(price));
}
function trim(n: number) { return n.toFixed(n >= 10 ? 0 : 1).replace(/\.0$/, ''); }

/** Parses a message from the map page, ignoring anything malformed. */
export function parseMapEvent(raw: string): MapEvent | null {
  try {
    const data = JSON.parse(raw);
    if (data?.type === 'ready') return { type: 'ready' };
    if (data?.type === 'markerPress' && typeof data.id === 'string') return { type: 'markerPress', id: data.id };
    if (data?.type === 'pick' && hasValidCoordinates(data)) return { type: 'pick', latitude: data.latitude, longitude: data.longitude };
  } catch { /* not ours */ }
  return null;
}

export type MapHtmlOptions = {
  markers: MapMarker[];
  center?: LatLng | null;
  zoom?: number;
  /** Tapping the map reports a 'pick' and moves the picked pin. */
  pickable?: boolean;
  picked?: LatLng | null;
  /** Fit the view to all markers instead of using center/zoom. */
  fitMarkers?: boolean;
  interactive?: boolean;
};

/** JSON that is safe to embed inside a <script> block. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
//  Builds a self-contained Leaflet page using OpenStreetMap's standard tiles (no API key).
//  The page talks to React Native through postMessage and exposes window.lcSetPicked / lcFocus.
 
export function buildMapHtml(options: MapHtmlOptions): string {
  const config = {
    markers: options.markers,
    center: options.center && hasValidCoordinates(options.center) ? options.center : DEFAULT_CENTER,
    zoom: options.zoom ?? (options.center ? 14 : DEFAULT_ZOOM),
    pickable: !!options.pickable,
    picked: options.picked && hasValidCoordinates(options.picked) ? options.picked : null,
    fitMarkers: !!options.fitMarkers,
    interactive: options.interactive !== false,
  };
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin=""/>
<style>
  html,body,#map{height:100%;margin:0;padding:0;background:#e6ece9;font-family:-apple-system,Roboto,sans-serif}
  .lc-pin{background:#1e5a43;color:#fff;border:2px solid #fff;border-radius:14px;padding:3px 8px;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.35);transform:translate(-50%,-100%);display:inline-block;max-width:160px;overflow:hidden;text-overflow:ellipsis}
  .lc-pin.sel{background:#e0403a}
  .lc-dot{width:22px;height:22px;border-radius:11px;background:#e0403a;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);transform:translate(-50%,-50%)}
  .lc-err{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#55625b;text-align:center;padding:20px}
</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
<script>
(function(){
  var cfg = ${scriptJson(config)};
  function post(msg){
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage(s, '*');
  }
  if (typeof L === 'undefined') {
    document.body.innerHTML = '<div class="lc-err">Map could not load. Check your internet connection.</div>';
    return;
  }
  var map = L.map('map', {
    zoomControl: cfg.interactive, dragging: cfg.interactive, touchZoom: cfg.interactive,
    scrollWheelZoom: cfg.interactive, doubleClickZoom: cfg.interactive, boxZoom: false, keyboard: false, tap: cfg.interactive
  }).setView([cfg.center.latitude, cfg.center.longitude], cfg.zoom);
  // Standard OpenStreetMap tiles: no API key. Leaflet sends the page's Referer (the WebView baseUrl),
  // as the OSM tile usage policy asks. CARTO basemaps were dropped: they now return "API key required" tiles.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  var pins = {};
  function esc(t){ var d=document.createElement('div'); d.textContent=t; return d.innerHTML; }
  cfg.markers.forEach(function(m){
    var icon = L.divIcon({ className: '', html: '<div class="lc-pin" id="pin-'+esc(m.id)+'">'+esc(m.label)+'</div>', iconSize: [0,0] });
    var mk = L.marker([m.latitude, m.longitude], { icon: icon, keyboard: false }).addTo(map);
    mk.on('click', function(ev){ L.DomEvent.stopPropagation(ev); window.lcSelect(m.id); post({ type: 'markerPress', id: m.id }); });
    pins[m.id] = mk;
  });
  if (cfg.fitMarkers && cfg.markers.length) {
    if (cfg.markers.length === 1) map.setView([cfg.markers[0].latitude, cfg.markers[0].longitude], 13);
    else map.fitBounds(cfg.markers.map(function(m){ return [m.latitude, m.longitude]; }), { padding: [40, 40], maxZoom: 14 });
  }

  var pickedMarker = null;
  window.lcSetPicked = function(lat, lng, pan){
    if (pickedMarker) { map.removeLayer(pickedMarker); pickedMarker = null; }
    if (typeof lat !== 'number' || typeof lng !== 'number') return;
    pickedMarker = L.marker([lat, lng], { icon: L.divIcon({ className: '', html: '<div class="lc-dot"></div>', iconSize: [0,0] }), keyboard: false }).addTo(map);
    if (pan) map.setView([lat, lng], Math.max(map.getZoom(), 14));
  };
  window.lcSelect = function(id){
    Object.keys(pins).forEach(function(k){ var el = document.getElementById('pin-'+k); if (el) el.className = 'lc-pin' + (k === id ? ' sel' : ''); });
  };
  window.lcFocus = function(lat, lng, zoom){ map.setView([lat, lng], zoom || Math.max(map.getZoom(), 13)); };
  if (cfg.picked) window.lcSetPicked(cfg.picked.latitude, cfg.picked.longitude, false);
  if (cfg.pickable) {
    map.on('click', function(ev){
      var lat = Math.round(ev.latlng.lat * 1e6) / 1e6, lng = Math.round(ev.latlng.lng * 1e6) / 1e6;
      lng = ((lng + 540) % 360) - 180;
      window.lcSetPicked(lat, lng, false);
      post({ type: 'pick', latitude: lat, longitude: lng });
    });
  }
  post({ type: 'ready' });
})();
</script>
</body></html>`;
}
