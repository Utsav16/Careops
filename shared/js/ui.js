/* CareOps — UI framework: icons, components, overlays, toasts, tooltips, delegated events. */
(function (G) {
  'use strict';
  const SN = G.SN;
  const U = SN.util, E = SN.engine, GEO = SN.geo;
  const esc = U.esc;
  const UI = (SN.ui = {
    st: { route: 'dashboard', params: [], overlay: null, stack: [], f: {}, tables: {}, open: {} },
    views: {}, overlays: {}, acts: {}, forms: {}, live: {}, after: [],
  });
  UI.S = () => (SN.store ? SN.store.state : null);
  UI.now = () => (SN.store ? SN.store.now() : Date.now());
  UI.act = (m) => Object.assign(UI.acts, m);
  UI.form = (m) => Object.assign(UI.forms, m);
  UI.f = (view, defaults) => UI.st.f[view] || (UI.st.f[view] = Object.assign({}, defaults));

  // ---------- icons (Feather-style strokes) ----------
  const I = {
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    message: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    wallet: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    chevR: '<polyline points="9 18 15 12 9 6"/>',
    chevL: '<polyline points="15 18 9 12 15 6"/>',
    chevD: '<polyline points="6 9 12 15 18 9"/>',
    arrowL: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    ff: '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    nav: '<polygon points="3 11 22 2 13 21 11 13 3 11"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
    dot: '<circle cx="12" cy="12" r="5" fill="currentColor" stroke="none"/>',
    trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    heartFill: '<path fill="currentColor" stroke="none" d="M12 21s-8.5-5.1-8.5-11A4.9 4.9 0 0 1 12 6.8 4.9 4.9 0 0 1 20.5 10c0 5.9-8.5 11-8.5 11z"/>',
  };
  UI.icon = (n, size, cls) => '<svg class="ic ' + (cls || '') + '" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" aria-hidden="true">' + (I[n] || '') + '</svg>';

  // ---------- components ----------
  UI.avatar = (p, size, kind) => '<span class="av ' + (size || '') + ' ' + (kind || '') + '" style="background:hsl(' + (p && p.hue != null ? p.hue : 24) + ' 36% 42%)" aria-hidden="true">' + esc(U.initials(p ? p.name : '?')) + '</span>';
  UI.pill = (text, tone, o) => {
    o = o || {};
    return '<span class="pill' + (o.sm ? ' sm' : '') + ' t-' + (tone || 'muted') + '">' + (o.icon ? UI.icon(o.icon, 13) : '<span class="dot"></span>') + esc(text) + '</span>';
  };
  UI.liveTone = (L) => (L.key === 'en_route' ? 'violet' : L.tone);
  UI.statusPill = (L, sm) => UI.pill(L.label, UI.liveTone(L), { sm, icon: L.tone === 'critical' ? 'alert' : L.tone === 'serious' ? 'clock' : null });
  UI.stars = (r) => { if (r == null) return '<span class="muted">—</span>'; const n = Math.round(r); return '<span class="stars" aria-label="' + r.toFixed(1) + ' stars">' + '★'.repeat(n) + '<span class="off">' + '★'.repeat(5 - n) + '</span></span>'; };
  UI.rating = (r, n) => (r == null ? '<span class="muted">New</span>' : '<span class="nowrap"><span class="stars">★</span> <b>' + r.toFixed(2) + '</b>' + (n != null ? ' <span class="muted">(' + n + ')</span>' : '') + '</span>');
  UI.skills = (cg) => E.SKILLS.filter((k) => cg.skills.includes(k.key)).map((k) => '<span class="tag-skill ' + (k.key === 'newborn' ? 'nb' : '') + '" title="' + esc(k.label) + '">' + k.short + '</span>').join(' ');
  UI.card = (o) => '<section class="card ' + (o.cls || '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' +
    (o.title ? '<div class="card-h"><div class="grow"><div class="card-t">' + o.title + '</div>' + (o.sub ? '<div class="card-sub">' + o.sub + '</div>' : '') + '</div>' + (o.tools || '') + '</div>' : '') +
    '<div class="card-b' + (o.flush ? ' flush' : '') + '">' + o.body + '</div>' + (o.foot ? '<div class="card-f">' + o.foot + '</div>' : '') + '</section>';
  UI.kpi = (o) => '<div class="kpi' + (o.alarm ? ' alarm' : '') + '"><div class="kpi-l">' + (o.icon ? UI.icon(o.icon, 14) : '') + esc(o.label) + '</div>' +
    '<div class="kpi-v">' + o.value + (o.delta || '') + '</div><div class="kpi-s">' + (o.sub || '') + '</div>' + (o.spark || '') + '</div>';
  UI.delta = (cur, prev, o) => {
    o = o || {};
    if (cur == null || prev == null) return '';
    const d = o.pts ? (cur - prev) * 100 : prev ? cur / prev - 1 : 0;
    if (Math.abs(d) < (o.pts ? 0.05 : 0.0005)) return '<span class="kpi-d flat">±0</span>';
    const up = d > 0, good = o.goodUp === false ? !up : up;
    const txt = o.pts ? Math.abs(d).toFixed(1) + ' pts' : U.pct(Math.abs(d));
    return '<span class="kpi-d ' + (up ? 'up' : 'down') + '-' + (good ? 'good' : 'bad') + '" title="vs previous period">' + (up ? '▲' : '▼') + ' ' + txt + '</span>';
  };
  UI.empty = (text, icon) => '<div class="empty">' + (icon ? UI.icon(icon, 22) + '<div style="height:6px"></div>' : '') + esc(text) + '</div>';
  UI.seg = (bind, value, options) => '<div class="seg" role="tablist">' + options.map((o) => '<button type="button" role="tab" aria-selected="' + (o.v === value) + '" class="' + (o.v === value ? 'on' : '') + '" data-act="set" data-k="' + bind + '" data-v="' + esc(o.v) + '">' + esc(o.label) + (o.n != null ? '<span class="n">' + o.n + '</span>' : '') + '</button>').join('') + '</div>';
  UI.chips = (bind, value, options) => options.map((o) => '<button type="button" class="chip ' + (o.v === value ? 'on' : '') + '" data-act="set" data-k="' + bind + '" data-v="' + esc(o.v) + '">' + esc(o.label) + (o.n != null ? ' <span class="n">' + o.n + '</span>' : '') + '</button>').join('');
  UI.areaOptions = (value, withAll) => (withAll ? '<option value="all"' + (value === 'all' ? ' selected' : '') + '>All clusters</option>' : '') +
    E.liveAreas(UI.S()).map((a) => '<option value="' + a.id + '"' + (value === a.id ? ' selected' : '') + '>' + esc(GEO.name(a.id)) + '</option>').join('');
  UI.range = (start, end) => {
    const a = U.fmtTime(start), b = U.fmtTime(end);
    if (a.slice(-2) === b.slice(-2)) return a.slice(0, -3) + '–' + b;
    return a + '–' + b;
  };
  UI.when = (b, now) => U.fmtDay(b.start, now) + ' · ' + UI.range(b.start, b.end);
  UI.famShort = (id) => { const f = E.family(UI.S(), id); return f ? U.shortName(f.name) : '—'; };
  UI.cgShort = (id) => { const c = id && E.cg(UI.S(), id); return c ? U.shortName(c.name) : '—'; };
  UI.careTag = (b) => (b.careType === 'newborn' ? UI.pill('Newborn', 'brand', { sm: true }) : '');
  UI.sevIcon = (sev) => UI.icon(sev === 'info' ? 'info' : sev === 'serious' ? 'clock' : 'alert', 16);

  // ---------- setters used by data-act="set" ----------
  UI.set = (path, value) => {
    const parts = path.split('.');
    let o = UI.st.f;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] || (o[parts[i]] = {});
    o[parts[parts.length - 1]] = value;
  };
  UI.get = (path) => { let o = UI.st.f; for (const p of path.split('.')) { if (o == null) return undefined; o = o[p]; } return o; };
  const coerce = (v) => (v === 'true' ? true : v === 'false' ? false : v !== '' && !isNaN(v) && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v);
  UI.act({
    set(el) { UI.set(el.dataset.k, coerce(el.dataset.v)); UI.render(); },
    toggle(el) { const k = el.dataset.k; UI.st.open[k] = !UI.st.open[k]; UI.render(); },
    go(el) { location.hash = el.dataset.href; },
    close() { UI.close(); },
    'chart-table'(el) { const id = el.dataset.id; UI.st.tables[id] = !UI.st.tables[id]; UI.render(); },
    copy(el) { UI.copy(el.dataset.text || '', el.dataset.label); },
    noop() {},
  });

  // ---------- overlays (drawers & modals, stackable) ----------
  UI.open = (kind, props, opts) => {
    if (UI.st.overlay && opts && opts.stack) UI.st.stack.push(UI.st.overlay);
    else if (!(opts && opts.stack)) UI.st.stack = [];
    UI.st.overlay = { kind, props: props || {} };
    UI.render();
    setTimeout(() => {
      const top = document.querySelector('#overlay .ov:last-child');
      if (!top) return;
      const f = top.querySelector('[autofocus]') || top.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), textarea, select');
      if (f && UI.overlays[kind] && UI.overlays[kind].type === 'modal') f.focus();
      else { const c = top.querySelector('.x-btn'); if (c) c.focus({ preventScroll: true }); }
    }, 30);
  };
  UI.close = () => { UI.st.overlay = UI.st.stack.pop() || null; UI.render(); };
  UI.closeAll = () => { UI.st.overlay = null; UI.st.stack = []; UI.render(); };
  UI.isStaticOverlay = () => { const o = UI.st.overlay; return !!(o && UI.overlays[o.kind] && UI.overlays[o.kind].static); };
  UI.renderOverlay = () => {
    const root = document.getElementById('overlay');
    const layers = UI.st.overlay ? UI.st.stack.concat([UI.st.overlay]) : [];
    const snap = {};
    root.querySelectorAll('[data-sk]').forEach((el) => { snap[el.dataset.sk] = el.scrollTop; });
    let html = '';
    for (const o of layers) {
      const def = UI.overlays[o.kind];
      if (!def) continue;
      const inner = def.render(o.props);
      if (inner == null) continue;
      html += '<div class="ov' + (def.type === 'modal' ? ' center' : '') + '">' + inner + '</div>';
    }
    root.innerHTML = html;
    root.querySelectorAll('[data-sk]').forEach((el) => { if (snap[el.dataset.sk] != null) el.scrollTop = snap[el.dataset.sk]; });
  };
  UI.modal = (title, body, foot, o) => {
    o = o || {};
    return '<div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.label || title.replace(/<[^>]+>/g, '')) + '">' +
      '<div class="md-h"><div class="grow"><h3>' + title + '</h3>' + (o.sub ? '<div class="muted small" style="margin-top:3px">' + o.sub + '</div>' : '') + '</div><button class="icon-btn x-btn" data-act="close" aria-label="Close">' + UI.icon('x', 18) + '</button></div>' +
      '<div class="md-b">' + body + '</div>' + (foot ? '<div class="md-f">' + foot + '</div>' : '') + '</div>';
  };
  UI.formModal = (name, title, body, submitLabel, o) => {
    o = o || {};
    return '<form class="modal' + (o.wide ? ' wide' : '') + '" data-form="' + name + '"' + (o.live ? ' data-live="' + o.live + '"' : '') + ' role="dialog" aria-modal="true" aria-label="' + esc(title.replace(/<[^>]+>/g, '')) + '" novalidate>' +
      '<div class="md-h"><div class="grow"><h3>' + title + '</h3>' + (o.sub ? '<div class="muted small" style="margin-top:3px">' + o.sub + '</div>' : '') + '</div><button type="button" class="icon-btn x-btn" data-act="close" aria-label="Close">' + UI.icon('x', 18) + '</button></div>' +
      '<div class="md-b">' + body + '<div class="form-err" data-err></div></div>' +
      '<div class="md-f"><button type="button" class="btn ghost" data-act="close">Cancel</button><button type="submit" class="btn ' + (o.danger ? 'danger' : 'primary') + '">' + esc(submitLabel) + '</button></div></form>';
  };
  UI.formError = (form, msg) => {
    if (form && !form.isConnected && form.dataset.form) form = document.querySelector('form[data-form="' + form.dataset.form + '"]');
    const el = form && form.querySelector('[data-err]');
    if (el) el.textContent = msg || '';
  };
  UI.overlays.confirm = {
    type: 'modal', static: true,
    render: (p) => UI.modal(esc(p.title), '<p>' + esc(p.text) + '</p>', '<button class="btn ghost" data-act="close">Cancel</button><button class="btn ' + (p.danger ? 'danger' : 'primary') + '" data-act="confirm-yes">' + esc(p.yes || 'Confirm') + '</button>'),
  };
  UI.confirm = (title, text, yes, fn, danger) => { UI._confirmFn = fn; UI.open('confirm', { title, text, yes, danger }, { stack: true }); };
  UI.act({ 'confirm-yes'() { const fn = UI._confirmFn; UI._confirmFn = null; UI.close(); if (fn) fn(); } });

  // ---------- toasts, results, clipboard, errors ----------
  UI.toast = (msg, tone, o) => {
    o = o || {};
    const root = document.getElementById('toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast t-' + (tone || 'ok');
    el.innerHTML = UI.icon(tone === 'error' ? 'alert' : tone === 'warn' ? 'info' : 'check', 16);
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);
    if (o.action) {
      const b = document.createElement('button');
      b.textContent = o.action.label;
      b.addEventListener('click', () => { el.remove(); o.action.fn(); });
      el.appendChild(b);
    }
    root.appendChild(el);
    while (root.children.length > 3) root.firstChild.remove();
    setTimeout(() => el.remove(), o.ms || 4200);
  };
  UI.result = (res, okMsg, o) => {
    if (!res || res.error) { UI.toast((res && res.error) || 'Something went wrong', 'error'); return false; }
    if (okMsg) UI.toast(okMsg, 'ok', o);
    return true;
  };
  UI.copy = (text, label) => {
    const done = () => UI.toast((label || 'Copied') + ' — ready to paste into WhatsApp');
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (ok) done(); else UI.toast('Copy is blocked in this browser — select the text manually', 'error');
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  };
  UI.error = (err) => {
    console.error(err);
    const el = document.getElementById('err');
    if (!el) return;
    el.hidden = false;
    el.textContent = 'Something broke: ' + (err && err.message ? err.message : String(err));
    clearTimeout(UI._errT);
    UI._errT = setTimeout(() => { el.hidden = true; }, 9000);
  };

  // ---------- tooltip (content built with textContent only) ----------
  let tipEl = null, tipOwner = null;
  const tip = () => tipEl || (tipEl = document.getElementById('tip'));
  function place(x, y) {
    const t = tip();
    const w = t.offsetWidth, h = t.offsetHeight;
    let left = x + 14, top = y + 14;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    if (top + h > window.innerHeight - 8) top = y - h - 14;
    t.style.left = Math.max(8, left) + 'px';
    t.style.top = Math.max(8, top) + 'px';
  }
  function line(cls, text) { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; }
  UI.tipShow = (spec, x, y) => {
    const t = tip();
    if (!t) return;
    t.textContent = '';
    if (spec.value) t.appendChild(line('tv', spec.value));
    if (spec.label) t.appendChild(line('tl', spec.label));
    for (const r of spec.rows || []) {
      const row = document.createElement('div'); row.className = 'tr';
      const k = document.createElement('span'); k.className = 'k'; k.style.background = r.color; row.appendChild(k);
      const n = document.createElement('span'); n.textContent = r.name; row.appendChild(n);
      const v = document.createElement('span'); v.className = 'v'; v.textContent = r.value; row.appendChild(v);
      t.appendChild(row);
    }
    if (spec.sub) t.appendChild(line('ts', spec.sub));
    t.hidden = false;
    place(x, y);
  };
  UI.tipHide = () => { const t = tip(); if (t) t.hidden = true; tipOwner = null; };
  const specOf = (el) => ({ value: el.getAttribute('data-tv'), label: el.getAttribute('data-tip'), sub: el.getAttribute('data-ts') });
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip],[data-tv]');
    if (!el) return;
    tipOwner = el;
    UI.tipShow(specOf(el), e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', (e) => { if (tipOwner && !tip().hidden) place(e.clientX, e.clientY); });
  document.addEventListener('pointerout', (e) => {
    if (!tipOwner) return;
    const el = e.target.closest && e.target.closest('[data-tip],[data-tv]');
    if (el === tipOwner && !(e.relatedTarget && el.contains(e.relatedTarget))) UI.tipHide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip],[data-tv]');
    if (!el) return;
    tipOwner = el;
    const r = el.getBoundingClientRect();
    UI.tipShow(specOf(el), r.left + r.width / 2, r.top + r.height / 2);
  });
  document.addEventListener('focusout', (e) => { if (tipOwner && e.target === tipOwner) UI.tipHide(); });

  // ---------- delegated events ----------
  const readValue = (t) => (t.type === 'checkbox' ? t.checked : t.value);
  const softRender = U.debounce(() => UI.render(), 160);
  document.addEventListener('click', (e) => {
    const ov = e.target.classList && e.target.classList.contains('ov') ? e.target : null;
    if (ov && ov === document.querySelector('#overlay .ov:last-child')) { UI.close(); return; }
    const el = e.target.closest && e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = UI.acts[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
    try { fn(el, e); } catch (err) { UI.error(err); }
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = UI.forms[f.dataset.form];
    if (fn) { try { fn(f, new FormData(f)); } catch (err) { UI.error(err); } }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.bind && t.type !== 'checkbox' && t.tagName !== 'SELECT') { UI.set(t.dataset.bind, t.value); softRender(); }
    const lf = t.closest && t.closest('form[data-live]');
    if (lf && UI.live[lf.dataset.live]) { try { UI.live[lf.dataset.live](lf, t); } catch (err) { UI.error(err); } }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.bind && (t.type === 'checkbox' || t.tagName === 'SELECT' || t.type === 'radio' || t.type === 'date')) { UI.set(t.dataset.bind, coerce(String(readValue(t)))); UI.render(); }
    if (t.dataset && t.dataset.change && UI.acts[t.dataset.change]) { try { UI.acts[t.dataset.change](t, e); } catch (err) { UI.error(err); } }
    const lf = t.closest && t.closest('form[data-live]');
    if (lf && UI.live[lf.dataset.live]) { try { UI.live[lf.dataset.live](lf, t); } catch (err) { UI.error(err); } }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (UI.st.searchOpen) { UI.closeSearch(); return; }
      if (UI.st.overlay) { e.preventDefault(); UI.close(); }
      return;
    }
    const tag = (e.target.tagName || '').toLowerCase();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.act && tag !== 'button' && tag !== 'a' && tag !== 'input' && tag !== 'select' && tag !== 'textarea') {
      e.preventDefault();
      e.target.click();
      return;
    }
    if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !UI.st.overlay) {
      const s = document.getElementById('gsearch');
      if (s) { e.preventDefault(); s.focus(); }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
