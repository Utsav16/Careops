/* CareOps — Bengaluru clusters and travel-time model */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});

  // Approximate cluster centroids. launchedDaysAgo is relative to the demo "today".
  const AREAS = [
    { id: 'hsr', name: 'HSR Layout', short: 'HSR', lat: 12.9116, lon: 77.6474, status: 'live', launchedDaysAgo: 135, weight: 30,
      societies: ['Maple Heights', 'Silver Oak Residency', 'Lotus Greens', 'Cedar Court', 'Sector 2 Villas', 'Parkside Enclave'] },
    { id: 'harlur', name: 'Harlur', short: 'Harlur', lat: 12.9046, lon: 77.6640, status: 'live', launchedDaysAgo: 135, weight: 26,
      societies: ['Banyan Tree Apartments', 'Orchid Springs', 'Amber Woods', 'Kaveri Residency', 'Fernhill Towers'] },
    { id: 'sarjapur', name: 'Sarjapur Road', short: 'Sarjapur', lat: 12.9010, lon: 77.6950, status: 'live', launchedDaysAgo: 112, weight: 20,
      societies: ['Willow Crest', 'Sunrise Towers', 'Green Glen Enclave', 'Palm Grove', 'Lakeshore Homes'] },
    { id: 'bommanahalli', name: 'Bommanahalli', short: 'Bommanahalli', lat: 12.9030, lon: 77.6240, status: 'live', launchedDaysAgo: 90, weight: 13,
      societies: ['Nilgiri Enclave', 'Lakeview Residency', 'Coral Bay Homes', 'Hosur Road Heights'] },
    { id: 'bellandur', name: 'Bellandur', short: 'Bellandur', lat: 12.9260, lon: 77.6762, status: 'live', launchedDaysAgo: 35, weight: 16,
      societies: ['Ivory Lake Towers', 'Jasmine Court', 'Riverstone Residency', 'Ecoworld Vista'] },
    { id: 'koramangala', name: 'Koramangala', short: 'Koramangala', lat: 12.9352, lon: 77.6245, status: 'next', waitlist: 46, applicantsNearby: 3 },
    { id: 'btm', name: 'BTM Layout', short: 'BTM', lat: 12.9166, lon: 77.6101, status: 'next', waitlist: 31, applicantsNearby: 6 },
    { id: 'ecity', name: 'Electronic City', short: 'E-City', lat: 12.8452, lon: 77.6602, status: 'next', waitlist: 38, applicantsNearby: 9 },
    { id: 'marathahalli', name: 'Marathahalli', short: 'Marathahalli', lat: 12.9569, lon: 77.7011, status: 'next', waitlist: 27, applicantsNearby: 4 },
    { id: 'whitefield', name: 'Whitefield', short: 'Whitefield', lat: 12.9698, lon: 77.7500, status: 'next', waitlist: 52, applicantsNearby: 2 },
    { id: 'indiranagar', name: 'Indiranagar', short: 'Indiranagar', lat: 12.9784, lon: 77.6408, status: 'next', waitlist: 24, applicantsNearby: 1 },
    { id: 'jayanagar', name: 'Jayanagar', short: 'Jayanagar', lat: 12.9250, lon: 77.5938, status: 'next', waitlist: 19, applicantsNearby: 5 },
    { id: 'hebbal', name: 'Hebbal', short: 'Hebbal', lat: 13.0358, lon: 77.5970, status: 'next', waitlist: 14, applicantsNearby: 2 },
    { id: 'mysore', name: 'Mysore Road', short: 'Mysore Rd', lat: 12.9467, lon: 77.5300, status: 'next', waitlist: 9, applicantsNearby: 7 },
  ];
  const byId = {};
  for (const a of AREAS) byId[a.id] = a;

  function km(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // Road distance ≈ 1.4 × straight line; Bengaluru peak traffic ≈ 3.2 min per road-km + 10 min to park/enter the society.
  const cache = new Map();
  function travelMin(a, b) {
    if (a === b) return 15;
    const k = a < b ? a + '|' + b : b + '|' + a;
    let v = cache.get(k);
    if (v == null) {
      const A = byId[a], B = byId[b];
      if (!A || !B) return 90;
      v = Math.round((km(A, B) * 1.4 * 3.2 + 10) / 5) * 5;
      cache.set(k, v);
    }
    return v;
  }
  function name(id) { return (byId[id] && byId[id].name) || id; }
  function short(id) { return (byId[id] && byId[id].short) || id; }

  SN.geo = { AREAS, byId, km, travelMin, name, short };
})(typeof window !== 'undefined' ? window : globalThis);
