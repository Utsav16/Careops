/* CareOps — router, layout, global search, demo clock and boot. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui, CH = SN.charts;
  const esc = U.esc, A = Store.actions;
  const { MIN, HOUR, DAY } = U;

  const NAV = [
    { r: 'dashboard', label: 'Control tower', icon: 'activity' },
    { r: 'dispatch', label: 'Dispatch', icon: 'list' },
    { r: 'schedule', label: 'Schedule', icon: 'calendar' },
    { r: 'caregivers', label: 'Caregivers', icon: 'users' },
    { r: 'hiring', label: 'Hiring pipeline', icon: 'userPlus' },
    { r: 'planner', label: 'Supply planner', icon: 'grid' },
    { r: 'families', label: 'Families', icon: 'heart' },
    { r: 'support', label: 'Support inbox', icon: 'message' },
    { r: 'payouts', label: 'Payouts', icon: 'wallet' },
    { r: 'insights', label: 'Insights', icon: 'chart' },
    { r: 'settings', label: 'Settings', icon: 'sliders' },
  ];
  const APPS = [
    { r: 'caregiver-app', label: 'Caregiver app', icon: 'phone' },
    { r: 'parent-app', label: 'Parent app', icon: 'home' },
  ];

  function parseRoute() {
    const h = (location.hash || '').replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    UI.st.route = parts[0] && UI.views[parts[0]] ? parts[0] : 'dashboard';
    UI.st.params = parts.slice(1);
  }

  function navCounts(s, now) {
    const alerts = E.alerts(s, now);
    let un = 0;
    for (const d of [now, U.addDays(now, 1)]) for (const b of E.dayList(s, d)) if (b.status === 'unassigned' && b.start > now - HOUR) un++;
    const overdue = s.applicants.filter((a) => { const st = E.STAGES[E.STAGE_INDEX[a.stage]]; return st && st.slaDays && (now - a.stageAt) / DAY > st.slaDays; }).length;
    return { dashboard: alerts.filter((a) => a.sev === 'critical').length, dispatch: un, support: s.tickets.filter((t) => t.status === 'open').length, hiring: overdue };
  }

  function sidebar(s, now) {
    const c = navCounts(s, now);
    const item = (n) => '<a href="#/' + n.r + '" class="' + (UI.st.route === n.r ? 'on' : '') + '"' + (UI.st.route === n.r ? ' aria-current="page"' : '') + ' title="' + esc(n.label) + '">' + UI.icon(n.icon, 17) + '<span class="nav-label">' + esc(n.label) + '</span>' +
      (c[n.r] ? '<span class="count' + (n.r === 'dashboard' ? ' hot' : '') + '" aria-label="' + c[n.r] + ' items">' + c[n.r] + '</span>' : '') + '</a>';
    return '<div class="brand"><div class="brand-mark">' + UI.icon('heartFill', 18) + '</div><div class="brand-text"><div class="brand-name">care<span>ops</span></div><div class="brand-tag">Concept demo</div></div></div>' +
      '<nav class="nav" aria-label="Operations">' + NAV.map(item).join('') + '<div class="nav-sec">Field apps</div>' + APPS.map(item).join('') + '</nav>' +
      '<div class="side-foot"><b>Sample data only.</b> Every person, booking and number here is fictional. A concept for on-demand home childcare.</div>';
  }

  function topbar(view, now) {
    const title = typeof view.title === 'function' ? view.title() : view.title;
    const sub = typeof view.sub === 'function' ? view.sub(now) : view.sub;
    return '<div class="top-title"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="top-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<div class="top-actions">' +
      '<div class="search">' + UI.icon('search', 15) + '<input id="gsearch" type="search" placeholder="Search bookings, people…" autocomplete="off" aria-label="Search bookings, families, caregivers" value="' + esc(UI.st.searchOpen ? UI.st.q || '' : '') + '"><div id="gsr" class="search-results" hidden></div></div>' +
      '<div class="clock" title="Demo clock. The sample data is staged around this time.">' + UI.icon('clock', 14) + '<span class="clock-t" id="clock-t">' + esc(U.fmtTime(now)) + '</span><span class="lbl">' + esc(U.fmtDate(now)) + '</span>' +
      '<button class="btn xs ghost" data-act="clock-jump" data-min="15" title="Move the demo clock forward 15 minutes">+15m</button><button class="btn xs ghost" data-act="clock-jump" data-min="60" title="Move the demo clock forward 1 hour">+1h</button></div>' +
      '<button class="btn" data-act="sim-incoming" title="Create a realistic incoming request">' + UI.icon('message', 15) + 'Simulate request</button>' +
      '<button class="btn primary" data-act="new-booking">' + UI.icon('plus', 15) + 'New booking</button></div>';
  }

  // ---------- global search ----------
  function searchHtml(q) {
    const s = Store.state;
    q = q.trim().toLowerCase();
    if (q.length < 2) return '';
    const hit = (t) => String(t || '').toLowerCase().includes(q);
    const bookings = s.bookings.filter((b) => hit(b.id)).slice(-5).reverse();
    const fams = s.families.filter((f) => hit(f.name) || hit(f.partner) || hit(f.society) || f.children.some((c) => hit(c.name))).slice(0, 6);
    const cgs = s.caregivers.filter((c) => hit(c.name)).slice(0, 5);
    const apps = s.applicants.filter((a) => a.stage !== 'active' && hit(a.name)).slice(0, 4);
    const now = Store.now();
    let html = '';
    const row = (act, id, av, t, sub) => '<button class="sr-i" data-act="' + act + '" data-id="' + esc(id) + '">' + av + '<span class="grow"><div class="strong">' + esc(t) + '</div><div class="small muted">' + esc(sub) + '</div></span></button>';
    if (bookings.length) html += '<div class="sr-k">Bookings</div>' + bookings.map((b) => row('sr-booking', b.id, UI.icon('calendar', 16), b.id + ' · ' + UI.famShort(b.familyId), UI.when(b, now) + ' · ' + E.STATUS_LABEL[b.status])).join('');
    if (fams.length) html += '<div class="sr-k">Families</div>' + fams.map((f) => row('sr-family', f.id, UI.avatar(f, 'sm', 'fam'), f.name, f.children.map((c) => c.name).join(', ') + ' · ' + GEO.name(f.area))).join('');
    if (cgs.length) html += '<div class="sr-k">Caregivers</div>' + cgs.map((c) => row('sr-cg', c.id, UI.avatar(c, 'sm'), c.name, GEO.name(c.area) + (c.status !== 'active' ? ' · inactive' : ''))).join('');
    if (apps.length) html += '<div class="sr-k">Applicants</div>' + apps.map((a) => row('sr-app', a.id, UI.icon('userPlus', 16), a.name, E.STAGES[E.STAGE_INDEX[a.stage]] ? E.STAGES[E.STAGE_INDEX[a.stage]].label : a.reason || a.stage)).join('');
    return html || '<div class="empty small">No matches for “' + esc(q) + '”</div>';
  }
  UI.closeSearch = () => { const el = document.getElementById('gsr'); if (el) el.hidden = true; UI.st.searchOpen = false; };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'gsearch') return;
    UI.st.q = e.target.value;
    const el = document.getElementById('gsr');
    const html = searchHtml(UI.st.q);
    el.innerHTML = html;
    el.hidden = !html;
    UI.st.searchOpen = !!html;
  });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'gsearch') setTimeout(() => { const a = document.activeElement; if (!a || !a.closest || !a.closest('#gsr')) UI.closeSearch(); }, 150); });
  const leaveSearch = () => { UI.closeSearch(); UI.st.q = ''; };
  UI.act({
    'sr-booking'(el) { leaveSearch(); UI.open('booking', { id: el.dataset.id }); },
    'sr-family'(el) { leaveSearch(); location.hash = '#/families/' + el.dataset.id; },
    'sr-cg'(el) { leaveSearch(); location.hash = '#/caregivers/' + el.dataset.id; },
    'sr-app'(el) { leaveSearch(); location.hash = '#/hiring'; setTimeout(() => UI.open('applicant', { id: el.dataset.id }), 0); },
  });

  // ---------- global actions ----------
  UI.act({
    'clock-jump'(el) {
      const s = Store.state, before = U.countBy(E.dayList(s, Store.now()), (b) => b.status);
      A.jump(Number(el.dataset.min));
      const after = U.countBy(E.dayList(Store.state, Store.now()), (b) => b.status);
      const started = Math.max(0, (after.get('checked_in') || 0) + (after.get('completed') || 0) - (before.get('checked_in') || 0) - (before.get('completed') || 0));
      const done = Math.max(0, (after.get('completed') || 0) - (before.get('completed') || 0));
      UI.toast('Demo clock now ' + U.fmtTime(Store.now()) + (Store.state.settings.autoSim ? ' · ' + U.plural(started, 'visit') + ' started, ' + done + ' finished' : ''));
    },
    'sim-incoming'() {
      const res = A.simulateIncoming();
      if (!UI.result(res)) return;
      const b = res.b;
      UI.toast('New ' + E.CHANNELS[b.channel] + ' request · ' + UI.famShort(b.familyId) + ' · ' + U.fmtDay(b.start, Store.now()) + ' ' + U.fmtTime(b.start), 'ok', { action: { label: 'Open', fn: () => UI.open('booking', { id: b.id }) } });
    },
    call(el) {
      const c = E.cg(Store.state, el.dataset.cg) || E.family(Store.state, el.dataset.fam);
      UI.toast('Calling ' + (c ? U.firstName(c.name) : '') + ' on a masked number… (demo)');
    },
    'open-ticket'(el) { UI.closeAll(); location.hash = '#/support/' + el.dataset.id; },
  });

  // ---------- render ----------
  let appRoot = null;
  function render(opts) {
    opts = opts || {};
    const s = Store.state;
    if (!s || !appRoot) return;
    const ae = document.activeElement;
    const editing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if (opts.soft && (editing || UI.isStaticOverlay() || UI.st.searchOpen)) { updateClock(); return; }
    CH.reg.clear();
    UI.tipHide();
    const now = Store.now();
    const view = UI.views[UI.st.route] || UI.views.dashboard;
    const focusId = ae && ae.id && !ae.closest('#overlay') ? ae.id : null;
    const sel = focusId && typeof ae.selectionStart === 'number' ? [ae.selectionStart, ae.selectionEnd] : null;
    const scroll = {};
    appRoot.querySelectorAll('[data-sk]').forEach((el) => { scroll[el.dataset.sk] = [el.scrollTop, el.scrollLeft]; });
    let body;
    try { body = view.render(UI.st.params, now); }
    catch (err) { UI.error(err); body = UI.empty('This screen failed to render — see the message in the corner.'); }
    appRoot.innerHTML = '<div class="app' + (view.device ? ' device-mode' : '') + '"><aside class="side">' + sidebar(s, now) + '</aside><main class="main"><header class="top">' + topbar(view, now) + '</header>' +
      '<section class="content" data-sk="content-' + UI.st.route + '-' + UI.st.params.join('-') + '">' + body + '</section></main></div>';
    try { UI.renderOverlay(); } catch (err) { UI.error(err); }
    appRoot.querySelectorAll('[data-sk]').forEach((el) => { const v = scroll[el.dataset.sk]; if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } });
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text input */ } } }
    }
    for (const fn of UI.after) { try { fn(); } catch (err) { UI.error(err); } }
  }
  UI.render = render;
  function updateClock() { const el = document.getElementById('clock-t'); if (el) el.textContent = U.fmtTime(Store.now()); }

  function boot() {
    appRoot = document.getElementById('app');
    const qs = new URLSearchParams(location.search);
    const selftest = qs.has('selftest');
    if (qs.has('shot')) document.body.classList.add('no-anim');
    Store.init(selftest ? { key: 'careops-selftest', fresh: true } : {});
    Store.subscribe((info) => render({ soft: !!(info.quiet || info.remote) }));
    window.addEventListener('hashchange', () => {
      parseRoute();
      UI.st.overlay = null; UI.st.stack = [];
      render();
      const c = document.querySelector('.content');
      if (c) c.scrollTop = 0;
    });
    parseRoute();
    render();
    if (Store.notice) UI.toast(Store.notice);
    if (Store.saveError) UI.toast('Browser storage is full or blocked — changes will not survive a reload', 'warn');
    setInterval(updateClock, 1000);
    setInterval(() => { try { Store.tick(); } catch (err) { UI.error(err); } }, 10000);
    setInterval(() => render({ soft: true }), 30000);
    const open = qs.get('open');
    if (open) {
      const sc = Store.state.meta.scenario || {};
      const id = sc[open] || open;
      if (E.booking(Store.state, id)) UI.open('booking', { id, mode: qs.get('mode') || null });
    }
    const ov = qs.get('ov');
    if (ov && ['newBooking', 'autoassign', 'winback', 'addApplicant'].includes(ov)) UI.open(ov, {});
    if (selftest) { const sc = document.createElement('script'); sc.src = 'tests/selftest.js'; document.body.appendChild(sc); }
  }
  window.addEventListener('error', (e) => UI.error(e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => UI.error(e.reason));
  SN.app = { boot, render, parseRoute, NAV };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
