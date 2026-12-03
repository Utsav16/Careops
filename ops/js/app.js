/* CareOps — ops console: start-up (connect → sign in → access → load), router, layout, global search. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui, CH = SN.charts, B = SN.backend, Sync = SN.sync, AU = SN.authUI;
  const esc = U.esc;
  const { HOUR, DAY } = U;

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
    { href: '../caregiver/', label: 'Caregiver app', icon: 'phone' },
    { href: '../parent/', label: 'Parent app', icon: 'home' },
  ];
  UI.appUrl = (path) => new URL('../' + path + '/', G.location.href).href;

  // phase: connect | auth | noaccess | loading | ready | error
  const app = { phase: 'loading', error: '', pollTimer: null, live: null };

  function parseRoute() {
    const h = (G.location.hash || '').replace(/^#\/?/, '');
    if (/^(access_token|error|type)=/.test(h)) { UI.st.route = 'dashboard'; UI.st.params = []; return; }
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
    const ext = (n) => '<a href="' + n.href + '" target="_blank" rel="noopener" title="' + esc(n.label) + ' (opens in a new tab)">' + UI.icon(n.icon, 17) + '<span class="nav-label">' + esc(n.label) + '</span>' + UI.icon('chevR', 13, 'ext') + '</a>';
    const acc = Store.access || {};
    return '<div class="brand"><div class="brand-mark">' + UI.icon('heartFill', 18) + '</div><div class="brand-text"><div class="brand-name">' + esc(brandHtml()) + '</div><div class="brand-tag">Operations</div></div></div>' +
      '<nav class="nav" aria-label="Operations">' + NAV.map(item).join('') + '<div class="nav-sec">Field apps</div>' + APPS.map(ext).join('') + '</nav>' +
      '<div class="side-foot"><b>' + esc(acc.email || '') + '</b><br>' + esc(acc.staffRole === 'admin' ? 'Admin' : 'Ops team') + ' · <button class="linkbtn side-link" data-act="sign-out">Sign out</button></div>';
  }
  const brandHtml = () => (Store.state && Store.state.settings.brandName) || 'CareOps';
  function syncPill() {
    const st = Sync.status;
    const live = app.live && app.live.status === 'SUBSCRIBED';
    const label = st === 'saving' ? 'Saving…' : st === 'offline' ? 'Offline · retrying' : st === 'error' ? 'Sync problem' : live ? 'Live' : 'Synced';
    const tone = st === 'saving' ? 'info' : st === 'offline' || st === 'error' ? 'critical' : 'good';
    const tip = Sync.error || (live ? 'Live updates on · ' : 'Refreshing every few seconds · ') + (Sync.lastOk ? 'last synced ' + U.fmtTime(Sync.lastOk) : '');
    return '<span class="pill t-' + tone + '" id="sync-pill" title="' + esc(tip) + '"><span class="dot"></span>' + esc(label) + '</span>';
  }
  function topbar(view, now) {
    const title = typeof view.title === 'function' ? view.title() : view.title;
    const sub = typeof view.sub === 'function' ? view.sub(now) : view.sub;
    return '<div class="top-title"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="top-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<div class="top-actions">' +
      '<div class="search">' + UI.icon('search', 15) + '<input id="gsearch" type="search" placeholder="Search bookings, people…" autocomplete="off" aria-label="Search bookings, families, caregivers" value="' + esc(UI.st.searchOpen ? UI.st.q || '' : '') + '"><div id="gsr" class="search-results" hidden></div></div>' +
      '<span id="sync-slot">' + syncPill() + '</span>' +
      '<div class="clock" title="Current time">' + UI.icon('clock', 14) + '<span class="clock-t" id="clock-t">' + esc(U.fmtTime(now)) + '</span><span class="lbl">' + esc(U.fmtDate(now)) + '</span></div>' +
      '<button class="btn primary" data-act="new-booking">' + UI.icon('plus', 15) + 'New booking</button></div>';
  }

  // ---------- global search ----------
  function searchHtml(q) {
    const s = Store.state;
    q = q.trim().toLowerCase();
    if (q.length < 2) return '';
    const hit = (t) => String(t || '').toLowerCase().includes(q);
    const bookings = s.bookings.filter((b) => hit(b.id)).slice(-5).reverse();
    const fams = s.families.filter((f) => hit(f.name) || hit(f.partner) || hit(f.society) || hit(f.phone) || f.children.some((c) => hit(c.name))).slice(0, 6);
    const cgs = s.caregivers.filter((c) => hit(c.name) || hit(c.phone)).slice(0, 5);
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
  UI.closeSearch = () => { const el = G.document.getElementById('gsr'); if (el) el.hidden = true; UI.st.searchOpen = false; };
  G.document.addEventListener('input', (e) => {
    if (e.target.id !== 'gsearch') return;
    UI.st.q = e.target.value;
    const el = G.document.getElementById('gsr');
    const html = searchHtml(UI.st.q);
    el.innerHTML = html;
    el.hidden = !html;
    UI.st.searchOpen = !!html;
  });
  G.document.addEventListener('focusout', (e) => { if (e.target.id === 'gsearch') setTimeout(() => { const a = G.document.activeElement; if (!a || !a.closest || !a.closest('#gsr')) UI.closeSearch(); }, 150); });
  const leaveSearch = () => { UI.closeSearch(); UI.st.q = ''; };
  UI.act({
    'sr-booking'(el) { leaveSearch(); UI.open('booking', { id: el.dataset.id }); },
    'sr-family'(el) { leaveSearch(); G.location.hash = '#/families/' + el.dataset.id; },
    'sr-cg'(el) { leaveSearch(); G.location.hash = '#/caregivers/' + el.dataset.id; },
    'sr-app'(el) { leaveSearch(); G.location.hash = '#/hiring'; setTimeout(() => UI.open('applicant', { id: el.dataset.id }), 0); },
    call(el) {
      const c = E.cg(Store.state, el.dataset.cg) || E.family(Store.state, el.dataset.fam);
      if (c && c.phone) G.location.href = 'tel:' + c.phone.replace(/[^\d+]/g, '');
      else UI.toast('No phone number saved for ' + (c ? U.firstName(c.name) : 'this person'), 'warn');
    },
    'open-ticket'(el) { UI.closeAll(); G.location.hash = '#/support/' + el.dataset.id; },
    async 'sign-out'() { stopPolling(); await B.auth.signOut(); G.location.hash = ''; G.location.reload(); },
    async 'redeem-team'() {
      const input = G.document.getElementById('team-code');
      const err = G.document.getElementById('team-err');
      try { await B.rpc('redeem_invite', { p_code: input.value }); await start(); }
      catch (e) { if (err) err.textContent = e.message; }
    },
    retry() { start(); },
  });

  // ---------- render ----------
  let appRoot = null;
  function render(opts) {
    opts = opts || {};
    if (!appRoot) return;
    if (app.phase !== 'ready') { renderGate(); return; }
    const s = Store.state;
    const ae = G.document.activeElement;
    const editing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if (opts.soft && (editing || UI.isStaticOverlay() || UI.st.searchOpen)) { updateChrome(); return; }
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
    appRoot.innerHTML = '<div class="app"><aside class="side">' + sidebar(s, now) + '</aside><main class="main"><header class="top">' + topbar(view, now) + '</header>' +
      '<section class="content" data-sk="content-' + UI.st.route + '-' + UI.st.params.join('-') + '">' + body + '</section></main></div>';
    try { UI.renderOverlay(); } catch (err) { UI.error(err); }
    appRoot.querySelectorAll('[data-sk]').forEach((el) => { const v = scroll[el.dataset.sk]; if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; } });
    if (focusId) {
      const el = G.document.getElementById(focusId);
      if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not text */ } } }
    }
    for (const fn of UI.after) { try { fn(); } catch (err) { UI.error(err); } }
  }
  UI.render = render;
  function updateChrome() {
    const el = G.document.getElementById('clock-t');
    if (el) el.textContent = U.fmtTime(Store.now());
    const slot = G.document.getElementById('sync-slot');
    if (slot) slot.innerHTML = syncPill();
  }

  function renderGate() {
    G.document.getElementById('overlay').innerHTML = '';
    let html;
    if (app.phase === 'connect') html = AU.connectView('The CareOps ops console');
    else if (app.phase === 'auth') html = AU.view();
    else if (app.phase === 'noaccess') {
      const acc = Store.access || {};
      html = AU.messageView('Team access needed',
        '<p>You are signed in as <b>' + esc(acc.email || '') + '</b>, but this account is not on the ops team yet.</p>' +
        '<p>Ask an admin for a <b>team invite code</b> and enter it here.</p>' +
        '<div class="field"><label for="team-code">Invite code</label><input id="team-code" type="text" autocomplete="off" placeholder="ABCD-EFGH" maxlength="12"></div><div class="form-err" id="team-err"></div>' +
        '<p class="small muted">Setting CareOps up for the first time? In Supabase → SQL Editor, run<br><code>select private.make_admin(\'' + esc(acc.email || 'you@example.com') + '\');</code><br>then reload this page.</p>',
        '<button class="btn primary block" data-act="redeem-team">Join the team</button><button class="btn block" data-act="retry">I ran it — reload</button><button class="btn ghost block" data-act="sign-out">Sign out</button>');
    } else if (app.phase === 'error') {
      html = AU.messageView('Could not load', '<p>' + esc(app.error) + '</p>', '<button class="btn primary block" data-act="retry">Try again</button><button class="btn ghost block" data-act="sign-out">Sign out</button>');
    } else html = AU.loadingView('Loading your operations…');
    appRoot.innerHTML = html;
  }

  // ---------- live updates ----------
  // Realtime tells us the moment a row changes (a parent books, a caregiver checks in, a teammate edits);
  // we then fetch just that table. A slower safety poll covers dropped connections.
  const pending = new Set();
  let liveTimer = null;
  function onLiveChange(p) {
    pending.add(p.table);
    clearTimeout(liveTimer);
    liveTimer = setTimeout(flushLive, 150);
  }
  async function flushLive() {
    if (app.phase !== 'ready' || !pending.size) return;
    if (Sync.busy()) { liveTimer = setTimeout(flushLive, 400); return; }
    const tables = Array.from(pending);
    pending.clear();
    await pollNow({ tables });
  }
  // Poll, then point out new parent requests and new messages so nobody has to watch the board.
  async function pollNow(o) {
    const s = Store.state;
    if (!s) return false;
    const knownBookings = new Set(s.bookings.map((b) => b.id));
    const knownMessages = new Map(s.tickets.map((t) => [t.id, t.messages.length]));
    const changed = await Sync.poll(o);
    if (!changed) return false;
    const now = Store.now();
    for (const b of Store.state.bookings) {
      if (knownBookings.has(b.id) || b.channel !== 'app' || b.status !== 'unassigned') continue;
      UI.toast('New request · ' + UI.famShort(b.familyId) + ' · ' + UI.when(b, now), 'ok', { ms: 9000, action: { label: 'Open', fn: () => UI.open('booking', { id: b.id }) } });
    }
    for (const t of Store.state.tickets) {
      const n = knownMessages.get(t.id), last = t.messages[t.messages.length - 1];
      if (!last || last.from === 'ops' || (n != null && t.messages.length <= n)) continue;
      UI.toast('New message · ' + (t.fromName || 'Support') + ': ' + String(last.text).slice(0, 60), 'ok', { ms: 9000, action: { label: 'Open', fn: () => { G.location.hash = '#/support/' + t.id; } } });
    }
    return true;
  }
  function schedulePoll() {
    clearTimeout(app.pollTimer);
    const every = app.live && app.live.status === 'SUBSCRIBED' ? 30000 : 8000;
    app.pollTimer = setTimeout(async () => { if (!G.document.hidden && app.phase === 'ready') await pollNow(); schedulePoll(); }, every);
  }
  function startLive() {
    if (app.live) app.live.stop();
    app.live = B.live('ops-live', [{}], onLiveChange, (status) => {
      updateChrome();
      if (status === 'SUBSCRIBED') pollNow(); // catch anything that changed while connecting
    });
  }

  // ---------- start-up ----------
  function stopPolling() { clearTimeout(app.pollTimer); app.pollTimer = null; if (app.live) { app.live.stop(); app.live = null; } }
  async function start() {
    stopPolling();
    app.phase = 'loading';
    render();
    try {
      const session = await B.auth.session();
      if (B.recovery) { B.recovery = false; if (session) { AU.mode = 'newpass'; app.phase = 'auth'; render(); return; } }
      if (!session) { app.phase = 'auth'; render(); return; }
      Store.access = await B.rpc('get_my_access');
      if (!Store.access.staffRole) { app.phase = 'noaccess'; render(); return; }
      const state = await Sync.loadAll();
      Store.setState(state);
      Sync.loadTeam().then(() => { if (app.phase === 'ready') render({ soft: true }); });
      app.phase = 'ready';
      parseRoute();
      render();
      const open = new URLSearchParams(G.location.search).get('open');
      if (open && E.booking(Store.state, open)) UI.open('booking', { id: open });
      startLive();
      schedulePoll();
      G.dispatchEvent(new G.CustomEvent('careops:ready', { detail: { app: 'ops' } }));
    } catch (e) {
      app.phase = 'error';
      app.error = e.message;
      render();
    }
  }

  async function boot() {
    appRoot = G.document.getElementById('app');
    AU.setup({ title: 'CareOps', tagline: 'Operations console', onSignedIn: () => start() });
    if (!B.isConfigured()) { app.phase = 'connect'; render(); return; }
    try { await B.init('ops'); }
    catch (e) { app.phase = 'error'; app.error = e.message; render(); return; }
    B.auth.onChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { AU.mode = 'newpass'; app.phase = 'auth'; render(); }
      if (event === 'SIGNED_OUT' && app.phase === 'ready') { stopPolling(); app.phase = 'auth'; render(); }
    });
    Store.subscribe((info) => render({ soft: !!(info.quiet || info.remote) }));
    Sync.listeners.add(() => updateChrome());
    Sync.onConflict = () => UI.toast('Someone else changed this at the same time. Showing the latest version — please check and redo your last change.', 'warn', { ms: 7000 });
    Sync.onError = (e) => UI.toast('Not saved: ' + e.message + ' We will retry automatically.', 'error', { ms: 7000 });
    Sync.onFatal = (e) => { UI.toast(e.message, 'error'); start(); };
    G.addEventListener('hashchange', () => {
      if (app.phase !== 'ready') return;
      parseRoute();
      UI.st.overlay = null; UI.st.stack = [];
      render();
      const c = G.document.querySelector('.content');
      if (c) c.scrollTop = 0;
    });
    G.addEventListener('focus', () => { if (app.phase === 'ready') pollNow(); });
    G.addEventListener('beforeunload', (e) => { if (app.phase === 'ready' && (Sync.status === 'saving' || Sync.hasLocalChanges())) { e.preventDefault(); e.returnValue = ''; } });
    setInterval(updateChrome, 15000);
    setInterval(() => { if (app.phase === 'ready') render({ soft: true }); }, 30000);
    await start();
  }
  G.addEventListener('error', (e) => UI.error(e.error || e.message));
  G.addEventListener('unhandledrejection', (e) => UI.error(e.reason));
  SN.app = { boot, render, parseRoute, NAV, state: app };
  if (G.document.readyState === 'loading') G.document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
