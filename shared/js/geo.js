/* CareOps — service areas and the travel-time model.
   Areas come from the database (Ops → Settings → Service areas). CATALOG is a list of known
   Bengaluru localities offered as presets when adding an area. */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});

  const CATALOG = [
    { id: 'hsr', name: 'HSR Layout', short: 'HSR', lat: 12.9116, lon: 77.6474 },
    { id: 'harlur', name: 'Harlur', short: 'Harlur', lat: 12.9046, lon: 77.6640 },
    { id: 'sarjapur', name: 'Sarjapur Road', short: 'Sarjapur', lat: 12.9010, lon: 77.6950 },
    { id: 'bommanahalli', name: 'Bommanahalli', short: 'Bommanahalli', lat: 12.9030, lon: 77.6240 },
    { id: 'bellandur', name: 'Bellandur', short: 'Bellandur', lat: 12.9260, lon: 77.6762 },
    { id: 'koramangala', name: 'Koramangala', short: 'Koramangala', lat: 12.9352, lon: 77.6245 },
    { id: 'btm', name: 'BTM Layout', short: 'BTM', lat: 12.9166, lon: 77.6101 },
    { id: 'ecity', name: 'Electronic City', short: 'E-City', lat: 12.8452, lon: 77.6602 },
    { id: 'marathahalli', name: 'Marathahalli', short: 'Marathahalli', lat: 12.9569, lon: 77.7011 },
    { id: 'whitefield', name: 'Whitefield', short: 'Whitefield', lat: 12.9698, lon: 77.7500 },
    { id: 'indiranagar', name: 'Indiranagar', short: 'Indiranagar', lat: 12.9784, lon: 77.6408 },
    { id: 'jayanagar', name: 'Jayanagar', short: 'Jayanagar', lat: 12.9250, lon: 77.5938 },
    { id: 'hebbal', name: 'Hebbal', short: 'Hebbal', lat: 13.0358, lon: 77.5970 },
    { id: 'mysore', name: 'Mysore Road', short: 'Mysore Rd', lat: 12.9467, lon: 77.5300 },
    { id: 'jpnagar', name: 'JP Nagar', short: 'JP Nagar', lat: 12.9063, lon: 77.5857 },
    { id: 'banashankari', name: 'Banashankari', short: 'Banashankari', lat: 12.9255, lon: 77.5468 },
    { id: 'malleshwaram', name: 'Malleshwaram', short: 'Malleshwaram', lat: 13.0035, lon: 77.5710 },
    { id: 'rajajinagar', name: 'Rajajinagar', short: 'Rajajinagar', lat: 12.9915, lon: 77.5560 },
    { id: 'yelahanka', name: 'Yelahanka', short: 'Yelahanka', lat: 13.1007, lon: 77.5963 },
    { id: 'kr-puram', name: 'KR Puram', short: 'KR Puram', lat: 13.0072, lon: 77.6958 },
    { id: 'hennur', name: 'Hennur', short: 'Hennur', lat: 13.0358, lon: 77.6431 },
    { id: 'kanakapura-road', name: 'Kanakapura Road', short: 'Kanakapura Rd', lat: 12.8790, lon: 77.5450 },
  ];

  const geo = { CATALOG, AREAS: [], byId: {} };

  function km(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // Road distance ≈ 1.4 × straight line; city traffic ≈ 3.2 min per road-km, plus 10 min to park and enter.
  const cache = new Map();
  function travelMin(a, b) {
    if (a === b) return 15;
    const k = a < b ? a + '|' + b : b + '|' + a;
    let v = cache.get(k);
    if (v == null) {
      const A = geo.byId[a], B = geo.byId[b];
      if (!A || !B || A.lat == null || B.lat == null) return 90;
      v = Math.round((km(A, B) * 1.4 * 3.2 + 10) / 5) * 5;
      cache.set(k, v);
    }
    return v;
  }

  // Replace the active area list (from the database). Entries need id, name, short, lat, lon.
  function setAreas(list) {
    geo.AREAS = list || [];
    geo.byId = {};
    for (const a of geo.AREAS) geo.byId[a.id] = a;
    cache.clear();
  }

  geo.km = km;
  geo.travelMin = travelMin;
  geo.setAreas = setAreas;
  geo.name = (id) => (geo.byId[id] && geo.byId[id].name) || id || '—';
  geo.short = (id) => (geo.byId[id] && (geo.byId[id].short || geo.byId[id].name)) || id || '—';
  geo.slug = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  SN.geo = geo;
})(typeof window !== 'undefined' ? window : globalThis);
