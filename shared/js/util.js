/* CareOps — shared helpers (no dependencies; also loadable in Node for tests) */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  // Deterministic PRNG (mulberry32), used by the test fixtures so generated data is repeatable.
  function rng(seed) {
    let a = seed >>> 0;
    function r() {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.chance = (p) => r() < p;
    r.weighted = (pairs) => {
      let total = 0;
      for (const p of pairs) total += p[1];
      let x = r() * total;
      for (const p of pairs) { x -= p[1]; if (x < 0) return p[0]; }
      return pairs[pairs.length - 1][0];
    };
    r.shuffle = (arr) => {
      const a2 = arr.slice();
      for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a2[i]; a2[i] = a2[j]; a2[j] = t; }
      return a2;
    };
    r.normal = (mean, sd) => {
      let u = 0, v = 0;
      while (u === 0) u = r();
      while (v === 0) v = r();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    r.poisson = (lambda) => {
      if (lambda > 30) return Math.max(0, Math.round(r.normal(lambda, Math.sqrt(lambda))));
      const L = Math.exp(-lambda); let k = 0, p = 1;
      do { k++; p *= r(); } while (p > L);
      return k - 1;
    };
    return r;
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function addDays(ts, n) { const d = new Date(ts); d.setDate(d.getDate() + n); return d.getTime(); }
  function dayKey(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fromDayKey(k) { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).getTime(); }
  function weekStart(ts) { const d = new Date(startOfDay(ts)); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d.getTime(); }
  function hourOf(ts) { const d = new Date(ts); return d.getHours() + d.getMinutes() / 60; }
  function atHour(dayTs, h) { const d = new Date(startOfDay(dayTs)); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.getTime(); }
  function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY); }

  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function fmtTime(ts) {
    const d = new Date(ts); let h = d.getHours(); const m = d.getMinutes();
    const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return h + ':' + pad2(m) + ' ' + ap;
  }
  function fmtHour(h) {
    const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    const ap = hh >= 12 && hh < 24 ? 'PM' : 'AM'; const h12 = hh % 12 || 12;
    return mm ? h12 + ':' + pad2(mm) + ' ' + ap : h12 + ' ' + ap;
  }
  function fmtDate(ts) { const d = new Date(ts); return WD[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()]; }
  function fmtDateShort(ts) { const d = new Date(ts); return d.getDate() + ' ' + MON[d.getMonth()]; }
  function fmtDay(ts, now) {
    const diff = daysBetween(now, ts);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    return fmtDate(ts);
  }
  function fmtWhen(ts, now) { return fmtDay(ts, now) + ', ' + fmtTime(ts); }
  function fmtRel(ts, now) {
    const m = Math.round((ts - now) / MIN); const a = Math.abs(m);
    if (a < 1) return 'now';
    let s;
    if (a < 60) s = a + ' min';
    else if (a < 60 * 24) { const h = Math.floor(a / 60), mm = a % 60; s = h + 'h' + (mm ? ' ' + mm + 'm' : ''); }
    else { const d = Math.round(a / (60 * 24)); s = d + (d === 1 ? ' day' : ' days'); }
    return m > 0 ? 'in ' + s : s + ' ago';
  }
  function fmtMins(m) { m = Math.round(m); if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? ' ' + r + 'm' : ''); }
  function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }
  function inrCompact(n) {
    const a = Math.abs(n);
    if (a >= 1e7) return '₹' + (n / 1e7).toFixed(2).replace(/\.?0+$/, '') + 'Cr';
    if (a >= 1e5) return '₹' + (n / 1e5).toFixed(1).replace(/\.0$/, '') + 'L';
    if (a >= 1e4) return '₹' + (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return inr(n);
  }
  function num(n) { return Math.round(n).toLocaleString('en-IN'); }
  function compact(n) {
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return num(n);
  }
  function pct(x, d) { if (x == null || !isFinite(x)) return '—'; return (x * 100).toFixed(d || 0) + '%'; }

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]); }
  function initials(name) { return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''); }
  function firstName(n) { return String(n || '').split(' ')[0]; }
  function shortName(n) { const p = String(n || '').split(' ').filter(Boolean); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : (p[0] || ''); }
  function maskPhone(p) { const d = String(p || '').replace(/\D/g, ''); if (d.length < 10) return '—'; const local = d.slice(-10); return '+91 ' + local.slice(0, 2) + '••• ••' + local.slice(-3); }

  function sum(arr, f) { let s = 0; for (const x of arr) s += f ? f(x) : x; return s; }
  function avg(arr, f) { return arr.length ? sum(arr, f) / arr.length : 0; }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function groupBy(arr, f) { const m = new Map(); for (const x of arr) { const k = f(x); let a = m.get(k); if (!a) m.set(k, a = []); a.push(x); } return m; }
  function countBy(arr, f) { const m = new Map(); for (const x of arr) { const k = f(x); m.set(k, (m.get(k) || 0) + 1); } return m; }
  function debounce(fn, ms) { let t; return function () { const a = arguments, self = this; clearTimeout(t); t = setTimeout(() => fn.apply(self, a), ms); }; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }

  function toCSV(rows) {
    return rows.map((r) => r.map((v) => {
      let s = String(v == null ? '' : v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // spreadsheet formula injection guard
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\n');
  }
  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // Short random ids like BK-7K3P9Q (no look-alike characters). Matches private.short_id() in the database.
  const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newId(prefix) {
    const bytes = new Uint8Array(6);
    const c = G.crypto || (typeof require === 'function' ? require('crypto').webcrypto : null);
    if (c && c.getRandomValues) c.getRandomValues(bytes);
    else for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
    let out = '';
    for (let i = 0; i < 6; i++) out += ID_ALPHABET[bytes[i] % 32];
    return prefix + '-' + out;
  }

  SN.util = {
    newId,
    MIN, HOUR, DAY, rng, hash, pad2, startOfDay, addDays, dayKey, fromDayKey, weekStart, hourOf, atHour, daysBetween,
    WD, WD_LONG, MON, fmtTime, fmtHour, fmtDate, fmtDateShort, fmtDay, fmtWhen, fmtRel, fmtMins, inr, inrCompact, num, compact, pct,
    esc, initials, firstName, shortName, maskPhone, sum, avg, clamp, groupBy, countBy, debounce, plural, toCSV, download,
  };
})(typeof window !== 'undefined' ? window : globalThis);
