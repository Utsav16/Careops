/* CareOps parent app — book a babysitter, follow the visit live, share the visit code, rate, message the team. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, UI = SN.ui, B = SN.backend, AU = SN.authUI, API = SN.parentApi;
  const esc = U.esc;
  const { MIN, HOUR, DAY } = U;
  const P = { phase: 'loading', data: null, tab: 'home', screen: null, sheet: null, draft: null, stars: 0, error: '', timer: null, notes: '' };
  let root = null, dirty = false; // dirty: the user has typed into a field since the last full render

  const cfg = () => (P.data && P.data.config) || {};
  const brand = () => cfg().brand || 'CareOps';
  const fam = () => (P.data ? P.data.family : null);
  const priceSettings = () => ({ pricing: cfg().pricing || {}, urgentFee: Number(cfg().urgentFee) || 0, newbornFee: Number(cfg().newbornFee) || 0, siblingFee: Number(cfg().siblingFee) || 0 });
  const kid = (id) => (fam() ? fam().children.find((c) => c.id === id) : null);
  const kidNames = (b) => b.childIds.map((id) => (kid(id) || {}).name).filter(Boolean).join(' & ') || 'your child';
  const liveAreas = () => (cfg().areas || []).filter((a) => a.status === 'live');
  const areaName = (id) => ((cfg().areas || []).find((a) => a.id === id) || {}).name || '';
  const isOpen = (b) => b.status !== 'completed' && b.status !== 'cancelled';
  // ---------- navigation: every screen has its own address (#/track/BK-…), so reload and the phone's Back button work ----------
  const AUTH_HASH = /(access_token|error_description|type)=/;
  function routeFromHash() {
    const h = (G.location.hash || '').replace(/^#\/?/, '');
    if (AUTH_HASH.test(h)) return { tab: 'home', screen: null };
    const [a, b] = h.split('/').map((x) => { try { return decodeURIComponent(x); } catch (e) { return x; } });
    if (a === 'bookings' || a === 'messages') return { tab: a, screen: null };
    if (a === 'profile') return { tab: 'profile', screen: b === 'edit' ? { type: 'profile' } : null };
    if (a === 'book') return { tab: 'home', screen: { type: 'book', fav: b || null } };
    if (a === 'track' && b) return { tab: 'bookings', screen: { type: 'track', id: b } };
    if (a === 'thread' && b) return { tab: 'messages', screen: { type: 'thread', id: b } };
    if (a === 'new-message') return { tab: 'messages', screen: { type: 'newmsg', bookingId: b || null } };
    if (a === 'child') return { tab: 'profile', screen: { type: 'child', id: b && b !== 'new' ? b : null } };
    return { tab: 'home', screen: null };
  }
  function hashFor(tab, sc) {
    const e = encodeURIComponent;
    if (!sc) return tab === 'home' ? '#/' : '#/' + tab;
    if (sc.type === 'book') return '#/book' + (sc.fav ? '/' + e(sc.fav) : '');
    if (sc.type === 'track') return '#/track/' + e(sc.id);
    if (sc.type === 'thread') return '#/thread/' + e(sc.id);
    if (sc.type === 'newmsg') return '#/new-message' + (sc.bookingId ? '/' + e(sc.bookingId) : '');
    if (sc.type === 'child') return '#/child/' + (sc.id ? e(sc.id) : 'new');
    if (sc.type === 'profile') return '#/profile/edit';
    return '#/';
  }
  function newDraft(fav) {
    const f = fam();
    if (!f || !f.children.length) return;
    P.draft = { kids: [f.children[0].id], day: U.hourOf(Date.now()) > 18 ? 1 : 0, start: null, hours: 3, fav: fav || null };
    P.notes = '';
  }
  function applyRoute(r) {
    if (r.screen && r.screen.type === 'book' && (!P.draft || P.draft.fav !== (r.screen.fav || null))) newDraft(r.screen.fav);
    if (r.screen && r.screen.type === 'book' && !P.draft) r = { tab: 'home', screen: null };
    if (r.screen && r.screen.type === 'track' && !(P.screen && P.screen.type === 'track' && P.screen.id === r.screen.id)) P.stars = 0;
    P.tab = r.tab;
    P.screen = r.screen;
    P.sheet = null;
  }
  // Move to a screen. replace: true swaps the current history entry (e.g. after sending a booking).
  function navigate(tab, screen, o) {
    const hash = hashFor(tab, screen);
    if (G.location.hash !== hash) G.history[o && o.replace ? 'replaceState' : 'pushState']({ careops: true }, '', hash);
    applyRoute(routeFromHash());
    G.scrollTo(0, 0);
    render();
  }
  // The on-screen back arrow: step back if we came from inside the app, otherwise go to the tab's main screen.
  function goBack() {
    if (G.history.state && G.history.state.careops) G.history.back();
    else navigate(P.tab, null, { replace: true });
  }
  G.addEventListener('popstate', () => { if (P.phase === 'ready') { applyRoute(routeFromHash()); render(); } });

  // ---------- data ----------
  // quiet: keep the current screen on errors. soft: skip the re-render while the user is typing (background polls).
  async function refresh(quiet, soft) {
    if (soft === undefined) soft = !!quiet;
    try {
      P.data = await API.state();
      P.error = '';
      P.phase = P.data.family ? 'ready' : 'onboard';
    } catch (e) {
      if (!quiet) { P.error = e.message; P.phase = 'error'; }
    }
    render({ soft });
  }
  async function act(fn, okMsg) {
    try { const r = await fn(); if (okMsg) UI.toast(okMsg); await refresh(true, false); return r; }
    catch (e) { UI.toast(e.message, 'error'); await refresh(true, false); return null; }
  }

  // ---------- render ----------
  function render(opts) {
    opts = opts || {};
    if (!root) return;
    const ae = G.document.activeElement;
    if (opts.soft && (dirty || P.sheet || (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))) return;
    dirty = false;
    const focusId = ae && ae.id ? ae.id : null;
    const y = G.scrollY;
    let html;
    if (P.phase === 'connect') html = AU.connectView('The parent app');
    else if (P.phase === 'auth') html = AU.view();
    else if (P.phase === 'loading') html = AU.loadingView('Loading…');
    else if (P.phase === 'error') html = AU.messageView('Something went wrong', '<p>' + esc(P.error) + '</p>', '<button class="btn primary block" data-act="p-retry">Try again</button><button class="btn ghost block" data-act="p-signout">Sign out</button>');
    else if (P.phase === 'onboard') html = shell(onboarding(), false);
    else html = shell(body(), true) + sheet();
    root.innerHTML = html;
    if (opts.soft) G.scrollTo(0, y);
    if (focusId) { const el = G.document.getElementById(focusId); if (el) el.focus({ preventScroll: true }); }
    UI.renderOverlay();
  }
  UI.render = render;

  function shell(content, tabs) {
    const phone = cfg().supportPhone;
    return '<div class="mapp"><header class="mapp-top"><span class="brand-mark">' + UI.icon('heartFill', 16) + '</span><span class="t grow">' + esc(brand()) + '</span>' +
      (phone ? '<a class="btn sm" href="tel:' + esc(phone.replace(/[^\d+]/g, '')) + '">' + UI.icon('call', 14) + 'Call us</a>' : '') + '</header>' +
      '<main class="mapp-body">' + content + '</main>' + (tabs ? tabBar() : '') + '</div>';
  }
  function tabBar() {
    const unread = (P.data.tickets || []).filter((t) => t.status !== 'resolved' && t.messages.length && t.messages[t.messages.length - 1].from === 'ops').length;
    const tab = (k, icon, label, badge) => '<button class="ph-tab' + (P.tab === k && !P.screen ? ' on' : '') + '" data-act="p-tab" data-k="' + k + '">' + UI.icon(icon, 20) + '<span>' + label + (badge ? ' <span class="ph-badge">' + badge + '</span>' : '') + '</span></button>';
    return '<nav class="mapp-tabs" aria-label="Main">' + tab('home', 'home', 'Home') + tab('bookings', 'calendar', 'Bookings') + tab('messages', 'message', 'Messages', unread) + tab('profile', 'user', 'Profile') + '</nav>';
  }
  function body() {
    const sc = P.screen;
    if (sc) {
      if (sc.type === 'book') return bookScreen();
      if (sc.type === 'track') return trackScreen(sc.id);
      if (sc.type === 'thread') return threadScreen(sc.id);
      if (sc.type === 'newmsg') return newMessageScreen(sc.bookingId);
      if (sc.type === 'child') return childScreen(sc.id);
      if (sc.type === 'profile') return profileForm();
    }
    if (P.tab === 'bookings') return bookingsTab();
    if (P.tab === 'messages') return messagesTab();
    if (P.tab === 'profile') return profileTab();
    return homeTab();
  }
  const back = (label) => '<div class="ph-row"><button class="icon-btn" data-act="p-back" aria-label="Back">' + UI.icon('arrowL', 20) + '</button><div class="ph-h" style="font-size:19px">' + esc(label) + '</div></div>';
  // Badges reflect what the team has actually recorded for this caregiver.
  const trust = (cg) => {
    const items = [];
    if (cg.idVerified) items.push(UI.icon('check', 12) + 'ID verified');
    if (cg.policeVerified) items.push(UI.icon('shield', 12) + 'Police verified');
    if (cg.trainingHours > 0) items.push(UI.icon('book', 12) + esc(cg.trainingHours) + 'h trained');
    items.push(UI.icon('lock', 12) + 'Visit code at the door');
    return '<div class="ph-trust">' + items.map((x) => '<span>' + x + '</span>').join('') + '</div>';
  };
  const howItWorks = () => '<div class="ph-card"><div class="strong">How a visit works</div><div class="ph-steps">' +
    [['Request a time', 'Pick the day, start time and length'], ['We match a caregiver', 'You see who is coming before the visit'], ['Share your visit code', 'Only at the door, so you know it is the right person'], ['Follow along, then rate', 'Live updates and a short summary after the visit']]
      .map((x, i) => '<div class="ph-step"><span class="b">' + (i + 1) + '</span><div><div class="st">' + esc(x[0]) + '</div><div class="ss">' + esc(x[1]) + '</div></div></div>').join('') + '</div></div>';

  function statusLine(b) {
    const cg = b.caregiver ? U.firstName(b.caregiver.name) : null;
    switch (b.status) {
      case 'unassigned': return b.needsBackup ? 'Arranging a replacement babysitter' : 'Finding your babysitter…';
      case 'assigned': return cg + ' is confirmed';
      case 'en_route': return cg + ' is on the way' + (b.eta ? ' · arrives ' + U.fmtTime(b.eta) : '');
      case 'checked_in': return cg + ' is with ' + kidNames(b);
      case 'completed': return 'Visit complete';
      default: return 'Cancelled';
    }
  }

  // ---------- onboarding ----------
  function onboarding() {
    const areas = liveAreas();
    const next = (cfg().areas || []).filter((a) => a.status === 'next');
    const link = '<div class="ph-card"><div class="strong">Already booked with us on WhatsApp?</div><div class="ph-sub">Enter the invite code we sent you to see your family and bookings here.</div>' +
      '<div class="row"><input id="p-code" type="text" maxlength="12" placeholder="ABCD-EFGH" autocomplete="off" style="flex:1;height:44px;font-size:16px;letter-spacing:.1em"><button class="btn" data-act="p-redeem">Link</button></div><div class="form-err" id="p-code-err"></div></div>';
    if (!areas.length) {
      return '<div class="ph-h">Welcome 👋</div><div class="ph-card"><div class="strong">We are not taking bookings yet</div><div class="ph-sub">' + (next.length ? 'Coming soon to ' + esc(next.map((a) => a.name).join(', ')) + '.' : 'Please check back soon.') + '</div></div>' + link + '<button class="btn ghost block" data-act="p-signout">Sign out</button>';
    }
    return '<div><div class="ph-h">Welcome to ' + esc(brand()) + ' 👋</div><div class="ph-sub">Tell us about your home so we can send the right babysitter.</div></div>' +
      '<form class="ph-card stack" data-form="p-onboard" novalidate>' +
      fld('name', 'Your name', 'text', P.data.suggestedName || '', 'autocomplete="name" maxlength="80"') + fld('phone', 'Phone number', 'tel', '', 'autocomplete="tel" maxlength="20" placeholder="+91"') +
      '<div class="field"><label for="po-area">Area</label><select id="po-area" name="area">' + areas.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('') + '</select></div>' +
      fld('society', 'Society / building', 'text', '', 'maxlength="80"') + fld('address', 'Flat, tower and landmark', 'text', '', 'maxlength="240"') +
      '<div class="field"><label for="po-language">Language at home</label><select id="po-language" name="language">' + ['English', 'Hindi', 'Kannada', 'Telugu', 'Tamil', 'Malayalam', 'Bengali', 'Marathi'].map((l) => '<option>' + l + '</option>').join('') + '</select></div>' +
      '<div class="sec-t" style="margin:6px 0 0">Your child</div>' + fld('child', 'Child’s name', 'text', '', 'maxlength="40"') + fld('dob', 'Date of birth', 'date', '', 'max="' + U.dayKey(Date.now()) + '"') +
      '<div class="form-err" data-err></div><button class="ph-btn go" type="submit">Continue</button></form>' + link +
      '<p class="ph-sub" style="text-align:center">Signed in as ' + esc(P.data.email || '') + ' · <button class="linkbtn" data-act="p-signout">Sign out</button></p>';
  }
  const fld = (name, label, type, value, attrs) => '<div class="field"><label for="po-' + name + '">' + esc(label) + '</label><input id="po-' + name + '" name="' + name + '" type="' + type + '" value="' + esc(value || '') + '" ' + (attrs || '') + '></div>';

  // ---------- home ----------
  function bookingCard(b) {
    const cg = b.caregiver;
    const now = Date.now();
    return '<button class="ph-card" style="text-align:left;border:0;cursor:pointer;width:100%" data-act="p-track" data-id="' + esc(b.id) + '"><div class="ph-row"><span class="ph-k grow">' + esc(U.fmtDay(b.start, now)) + '</span><span class="ph-sub">' + esc(UI.range(b.start, b.end)) + '</span></div>' +
      '<div class="strong">' + esc(statusLine(b)) + '</div>' + (cg ? '<div class="ph-row">' + UI.avatar(cg, 'sm') + '<span class="small">' + esc(cg.name) + '</span></div>' : '<div class="progress info"><i style="width:35%"></i></div>') +
      (b.visitCode && cg && (b.status === 'assigned' || b.status === 'en_route') ? '<div class="ph-row small"><span class="grow">Visit code</span><span class="code" style="font-size:18px">' + esc(b.visitCode) + '</span></div>' : '') + '</button>';
  }
  function homeTab() {
    const f = fam(), now = Date.now();
    const open = P.data.bookings.filter(isOpen).sort((a, b) => a.start - b.start);
    const lastDone = P.data.bookings.filter((b) => b.status === 'completed').sort((a, b) => b.start - a.start)[0];
    const fav = (P.data.caregivers || []).find((c) => f.preferredCgIds.includes(c.id)) || (P.data.caregivers || [])[0];
    return '<div><div class="ph-sub">Hi ' + esc(U.firstName(f.name)) + ' 👋</div><div class="ph-h">Need a hand today?</div></div>' +
      '<button class="ph-btn go" data-act="p-book">' + UI.icon('plus', 18) + 'Book a babysitter</button>' +
      (fav ? '<button class="ph-btn line" data-act="p-book" data-fav="' + esc(fav.id) + '">' + UI.avatar(fav, 'sm') + 'Book ' + esc(U.firstName(fav.name)) + ' again</button>' : '') +
      (open.length ? '<div class="ph-k">Your bookings</div>' + open.map(bookingCard).join('') : '') +
      (lastDone && !lastDone.rating ? '<button class="ph-card" style="text-align:left;border:0;cursor:pointer;background:#fff7ef;width:100%" data-act="p-track" data-id="' + esc(lastDone.id) + '"><div class="ph-row">' + UI.icon('star', 18) + '<span class="strong grow">How was ' + esc(lastDone.caregiver ? U.firstName(lastDone.caregiver.name) : 'the') + '’s visit?</span></div><div class="ph-sub">Tap to rate · ' + esc(U.fmtDay(lastDone.start, now)) + '</div></button>' : '') +
      (open.length ? '' : howItWorks());
  }

  // ---------- booking ----------
  function bookScreen() {
    const f = fam(), now = Date.now();
    const d = P.draft;
    const kids = f.children.filter((c) => d.kids.includes(c.id));
    const dayTs = U.addDays(U.startOfDay(now), d.day);
    const slots = [];
    for (let h = 7; h <= 19; h += 0.5) { const ts = U.atHour(dayTs, h); slots.push({ h, ok: ts >= now + 45 * MIN && h + d.hours <= 22 }); }
    if (d.start == null || !slots.find((x) => x.h === d.start && x.ok)) { const first = slots.find((x) => x.ok); d.start = first ? first.h : null; }
    const start = d.start != null ? U.atHour(dayTs, d.start) : null;
    const care = kids.length ? E.careTypeForChildren(kids, start || dayTs) : 'toddler';
    const parts = E.priceParts(priceSettings(), d.hours, { urgent: start ? E.isUrgent(now, start) : false, careType: care, kids: kids.length || 1 });
    const total = parts.reduce((t, x) => t + x[1], 0);
    const favCg = d.fav ? (P.data.caregivers || []).find((c) => c.id === d.fav) : null;
    const pricing = priceSettings().pricing;
    return back('Book a babysitter') +
      (favCg ? '<div class="ph-card" style="padding:10px 14px;background:#fff7ef"><div class="ph-row">' + UI.avatar(favCg, 'sm') + '<span class="small">We’ll ask for <b>' + esc(U.firstName(favCg.name)) + '</b> first</span></div></div>' : '') +
      '<div class="ph-k">Who needs care?</div><div class="ph-chips">' + f.children.map((c) => '<button class="' + (d.kids.includes(c.id) ? 'on' : '') + '" data-act="p-kid" data-id="' + esc(c.id) + '">' + esc(c.name + ' · ' + E.fmtAge(E.ageMonths(c.dob, now))) + '</button>').join('') + '</div>' +
      '<div class="ph-k">When?</div><div class="ph-chips">' + [0, 1, 2, 3, 4, 5, 6].map((i) => '<button class="' + (d.day === i ? 'on' : '') + '" data-act="p-set" data-k="day" data-v="' + i + '">' + esc(i < 2 ? U.fmtDay(U.addDays(U.startOfDay(now), i), now) : U.fmtDate(U.addDays(U.startOfDay(now), i))) + '</button>').join('') + '</div>' +
      '<div class="ph-slots">' + slots.map((x) => '<button' + (x.h === d.start ? ' class="on"' : '') + (x.ok ? '' : ' disabled') + ' data-act="p-set" data-k="start" data-v="' + x.h + '">' + esc(U.fmtHour(x.h).replace(' AM', 'a').replace(' PM', 'p')) + '</button>').join('') + '</div>' +
      '<div class="ph-k">How long?</div><div class="ph-dur">' + [3, 6, 9].map((h) => '<button class="' + (d.hours === h ? 'on' : '') + '" data-act="p-set" data-k="hours" data-v="' + h + '"><b>' + h + ' hrs</b><span>' + (pricing[h] != null ? U.inr(pricing[h]) : '') + '</span></button>').join('') + '</div>' +
      '<label class="ph-k" for="p-notes">Anything your caregiver should know?</label><textarea id="p-notes" rows="2" maxlength="300" placeholder="Nap at 1, allergic to peanuts…">' + esc(P.notes) + '</textarea>' +
      '<div class="ph-card" style="gap:6px">' + parts.map((x) => '<div class="ph-row small"><span class="grow">' + esc(x[0]) + '</span><span>' + U.inr(x[1]) + '</span></div>').join('') + '<div class="ph-row"><b class="grow">Total</b><b>' + U.inr(total) + '</b></div><div class="ph-sub xs">No hidden fees. The final price is confirmed when you request.</div></div>' +
      '<button class="ph-btn go" data-act="p-submit"' + (start && kids.length ? '' : ' disabled') + '>' + (start ? 'Request for ' + esc(U.fmtDay(start, now) + ' ' + U.fmtTime(start)) : 'No times left today — pick another day') + '</button>';
  }

  function trackScreen(id) {
    const b = P.data.bookings.find((x) => x.id === id);
    if (!b) return back('Booking') + '<div class="ph-empty">This booking is no longer available.</div>';
    const now = Date.now(), cg = b.caregiver;
    const order = ['unassigned', 'assigned', 'en_route', 'checked_in', 'completed'];
    const at = b.status === 'cancelled' ? -1 : order.indexOf(b.status);
    const steps = [
      ['Request received', U.fmtWhen(b.createdAt, now)],
      [cg ? U.firstName(cg.name) + ' confirmed' : 'Matching a babysitter', b.assignedAt && cg ? U.fmtTime(b.assignedAt) : 'Usually within 15 minutes'],
      ['On the way', b.enRouteAt ? 'Left at ' + U.fmtTime(b.enRouteAt) + (b.eta ? ' · arrives ' + U.fmtTime(b.eta) : '') : 'We’ll tell you when they set off'],
      ['Arrived · code checked', b.checkInAt ? U.fmtTime(b.checkInAt) : 'Share your visit code at the door'],
      ['Visit complete', b.completedAt ? U.fmtTime(b.completedAt) : 'Until ' + U.fmtTime(b.end)],
    ];
    const stepHtml = '<div class="ph-steps">' + steps.map((x, i) => '<div class="ph-step' + (i < at || (i === 4 && at === 4) ? ' done' : i === at ? ' now' : '') + '"><span class="b">' + (i < at || (i === 4 && at === 4) ? UI.icon('check', 12) : '') + '</span><div><div class="st">' + esc(x[0]) + '</div><div class="ss">' + esc(x[1]) + '</div></div></div>').join('') + '</div>';
    const cgCard = cg ? '<div class="ph-card"><div class="ph-row">' + UI.avatar(cg, 'lg') + '<div class="grow"><div class="strong" style="font-size:16px">' + esc(cg.name) + '</div><div class="ph-sub">' + esc((cg.rating ? '★ ' + Number(cg.rating).toFixed(1) + ' · ' : '') + U.plural(cg.visits || 0, 'visit') + (cg.languages && cg.languages.length ? ' · speaks ' + cg.languages.slice(0, 2).join(', ') : '')) + '</div></div></div>' + trust(cg) + '</div>' : '';
    const code = b.visitCode && cg && (b.status === 'assigned' || b.status === 'en_route') ? '<div class="ph-card hero"><div class="ph-k" style="text-align:center">Your visit code</div><div class="ph-code">' + esc(b.visitCode) + '</div><div class="ph-sub" style="text-align:center">Share it only when ' + esc(U.firstName(cg.name)) + ' is at your door</div></div>' : '';
    let tail = '';
    if (b.status === 'checked_in') tail = '<div class="ph-card"><div class="ph-row"><span class="strong grow">Visit in progress</span><span class="ph-sub">' + esc(U.fmtMins(Math.max(0, (b.end - now) / MIN))) + ' left</span></div><div class="progress"><i style="width:' + U.clamp(((now - b.start) / (b.end - b.start)) * 100, 0, 100).toFixed(0) + '%"></i></div></div>';
    if (b.status === 'completed') {
      const c = b.checklist;
      tail = '<div class="ph-card"><div class="strong">Visit summary</div>' + (c ? '<div class="ph-chips">' + (c.fed ? '<button class="on" disabled>✓ Fed</button>' : '') + (c.nap ? '<button class="on" disabled>✓ Nap</button>' : '') + (c.diaper ? '<button class="on" disabled>✓ Changes</button>' : '') + (c.activities || []).map((a) => '<button disabled>' + esc(a) + '</button>').join('') + '</div>' + (c.note ? '<div class="ph-note">“' + esc(c.note) + '”</div>' : '') : '<div class="ph-sub">No summary for this visit.</div>') + '</div>';
      tail += b.rating ? '<div class="ph-card"><div class="ph-row"><span class="strong grow">Your rating</span>' + UI.stars(b.rating) + '</div>' + (b.review ? '<div class="small">“' + esc(b.review) + '”</div>' : '') + '</div>'
        : '<form class="ph-card" data-form="p-rate" data-id="' + esc(b.id) + '"><div class="strong">How was ' + esc(cg ? U.firstName(cg.name) : 'the visit') + '?</div><div class="ph-stars">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" class="' + (n <= P.stars ? 'on' : '') + '" data-act="p-star" data-v="' + n + '" aria-label="' + n + ' stars">★</button>').join('') + '</div><textarea name="review" rows="2" maxlength="500" placeholder="Anything we should know?"></textarea><button class="ph-btn go" type="submit"' + (P.stars ? '' : ' disabled') + '>Submit rating</button></form>';
    }
    if (b.status === 'cancelled') tail = '<div class="ph-card"><div class="strong">This booking was cancelled</div><div class="ph-sub">' + esc(b.cancelReason || '') + '</div></div>';
    const actions = (b.status === 'unassigned' || b.status === 'assigned' || b.status === 'en_route' ? '<button class="ph-btn line" data-act="p-cancel" data-id="' + esc(b.id) + '">Cancel this booking</button>' : '') +
      '<button class="ph-btn line" data-act="p-newmsg" data-id="' + esc(b.id) + '">' + UI.icon('message', 16) + 'Message us about this booking</button>';
    return back(statusLine(b)) + '<div class="ph-sub">' + esc(U.fmtDay(b.start, now) + ' · ' + UI.range(b.start, b.end) + ' · ' + kidNames(b) + ' · ' + U.inr(b.price)) + '</div>' +
      code + cgCard + '<div class="ph-card">' + stepHtml + '</div>' + tail + actions;
  }

  function bookingsTab() {
    const now = Date.now();
    const list = P.data.bookings.slice().sort((a, b) => b.start - a.start);
    const up = list.filter(isOpen).reverse(), past = list.filter((b) => !isOpen(b));
    const row = (b) => '<button class="ph-li" data-act="p-track" data-id="' + esc(b.id) + '"><div class="grow"><div class="strong">' + esc(U.fmtDay(b.start, now) + ' · ' + UI.range(b.start, b.end)) + '</div><div class="ph-sub">' + esc(kidNames(b) + (b.caregiver ? ' · ' + b.caregiver.name : '')) + '</div></div><span class="ph-sub">' + esc(statusLine(b).replace('Finding your babysitter…', 'Matching')) + '</span></button>';
    return '<div class="ph-h">Bookings</div>' + (up.length ? '<div class="ph-k">Upcoming</div><div class="ph-list">' + up.map(row).join('') + '</div>' : '') +
      (past.length ? '<div class="ph-k">Past</div><div class="ph-list">' + past.map(row).join('') + '</div>' : '') + (list.length ? '' : '<div class="ph-empty">No bookings yet.</div><button class="ph-btn go" data-act="p-book">Book a babysitter</button>');
  }

  // ---------- messages ----------
  function messagesTab() {
    const now = Date.now();
    const t = P.data.tickets || [];
    return '<div class="ph-row"><div class="ph-h grow">Messages</div><button class="btn sm" data-act="p-newmsg">' + UI.icon('plus', 14) + 'New</button></div>' +
      (t.length ? '<div class="ph-list">' + t.map((x) => { const last = x.messages[x.messages.length - 1]; return '<button class="ph-li" data-act="p-thread" data-id="' + esc(x.id) + '"><div class="grow" style="min-width:0"><div class="strong ellipsis">' + esc(x.subject) + '</div><div class="ph-sub ellipsis">' + esc(last ? (last.from === 'ops' ? brand() + ': ' : 'You: ') + last.text : '') + '</div></div><span class="ph-sub nowrap">' + esc(U.fmtRel(x.updatedAt, now)) + '</span></button>'; }).join('') + '</div>'
        : '<div class="ph-empty">Questions, changes or feedback? Send us a message and the team will reply here.</div>');
  }
  function threadScreen(id) {
    const t = (P.data.tickets || []).find((x) => x.id === id);
    if (!t) return back('Message') + '<div class="ph-empty">Conversation not found.</div>';
    const now = Date.now();
    return back(t.subject) + '<div class="thread">' + t.messages.map((m) => '<div class="bubble' + (m.from === 'parent' ? ' mine' : '') + '"><span class="who">' + esc(m.from === 'parent' ? 'You' : brand()) + '</span>' + esc(m.text) + '<div class="tm">' + esc(U.fmtWhen(m.at, now)) + '</div></div>').join('') + '</div>' +
      (t.status === 'resolved' ? '<div class="ph-sub" style="text-align:center">Marked as resolved · reply to reopen</div>' : '') +
      '<form class="stack tight" data-form="p-reply" data-id="' + esc(t.id) + '"><textarea id="p-reply-text" name="text" rows="2" maxlength="1000" placeholder="Write a reply…"></textarea><div class="form-err" data-err></div><button class="ph-btn go" type="submit">' + UI.icon('send', 16) + 'Send</button></form>';
  }
  function newMessageScreen(bookingId) {
    const b = bookingId ? P.data.bookings.find((x) => x.id === bookingId) : null;
    return back('New message') + (b ? '<div class="ph-note">About your booking on ' + esc(U.fmtDate(b.start) + ', ' + UI.range(b.start, b.end)) + '</div>' : '') +
      '<form class="ph-card stack" data-form="p-newmsg" data-booking="' + esc(bookingId || '') + '"><div class="field"><label for="p-subj">Subject</label><input id="p-subj" name="subject" type="text" maxlength="120" value="' + esc(b ? 'Booking on ' + U.fmtDate(b.start) : '') + '"></div>' +
      '<div class="field"><label for="p-text">Message</label><textarea id="p-text" name="text" rows="4" maxlength="1000"></textarea></div><div class="form-err" data-err></div><button class="ph-btn go" type="submit">' + UI.icon('send', 16) + 'Send</button></form>';
  }

  // ---------- profile ----------
  function profileTab() {
    const f = fam(), now = Date.now();
    return '<div class="ph-h">Profile</div><div class="ph-card"><div class="ph-row"><div class="grow"><div class="strong" style="font-size:16px">' + esc(f.name) + (f.partner ? ' & ' + esc(f.partner) : '') + '</div><div class="ph-sub">' + esc([f.society, areaName(f.area)].filter(Boolean).join(' · ')) + '</div></div><button class="btn sm" data-act="p-edit-profile">Edit</button></div>' +
      (f.address ? '<div class="small">' + esc(f.address) + '</div>' : '') + (f.phone ? '<div class="ph-sub">' + esc(f.phone) + '</div>' : '') + (f.notes ? '<div class="ph-note">' + esc(f.notes) + '</div>' : '') + '</div>' +
      '<div class="ph-row"><div class="ph-k grow">Children</div>' + (f.children.length < 8 ? '<button class="btn sm" data-act="p-child">' + UI.icon('plus', 14) + 'Add</button>' : '') + '</div>' +
      '<div class="ph-list">' + f.children.map((c) => '<button class="ph-li" data-act="p-child" data-id="' + esc(c.id) + '">' + UI.icon('smile', 20) + '<div class="grow"><div class="strong">' + esc(c.name) + '</div><div class="ph-sub">' + esc(E.fmtAge(E.ageMonths(c.dob, now)) + ' · born ' + U.fmtDateShort(c.dob) + ' ' + new Date(c.dob).getFullYear()) + '</div></div>' + UI.icon('chevR', 16) + '</button>').join('') + '</div>' +
      '<div class="ph-card"><div class="ph-sub">Signed in as ' + esc(P.data.email || '') + '</div><button class="ph-btn line" data-act="p-signout">Sign out</button></div>';
  }
  function profileForm() {
    const f = fam();
    const areas = liveAreas();
    const inList = areas.some((a) => a.id === f.area);
    return back('Edit profile') + '<form class="ph-card stack" data-form="p-profile">' + fld('name', 'Your name', 'text', f.name, 'maxlength="80"') + fld('partner', 'Partner (optional)', 'text', f.partner, 'maxlength="80"') +
      fld('phone', 'Phone number', 'tel', f.phone, 'maxlength="20"') +
      '<div class="field"><label for="po-area">Area</label><select id="po-area" name="area">' + (inList ? '' : '<option value="' + esc(f.area) + '" selected>' + esc(areaName(f.area) || f.area) + ' (not taking bookings)</option>') + areas.map((a) => '<option value="' + esc(a.id) + '"' + (a.id === f.area ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div>' +
      fld('society', 'Society / building', 'text', f.society, 'maxlength="80"') + fld('address', 'Flat, tower and landmark', 'text', f.address, 'maxlength="240"') +
      '<div class="field"><label for="po-notes">Notes for caregivers</label><textarea id="po-notes" name="notes" maxlength="500" placeholder="Routines, allergies, house rules">' + esc(f.notes) + '</textarea></div>' +
      '<div class="form-err" data-err></div><button class="ph-btn go" type="submit">Save</button></form>';
  }
  function childScreen(id) {
    const c = id ? kid(id) : null;
    return back(c ? c.name : 'Add a child') + '<form class="ph-card stack" data-form="p-child" data-id="' + esc(id || '') + '">' + fld('cname', 'Name', 'text', c ? c.name : '', 'maxlength="40"') +
      fld('cdob', 'Date of birth', 'date', c ? U.dayKey(c.dob) : '', 'max="' + U.dayKey(Date.now()) + '"') + '<div class="form-err" data-err></div><button class="ph-btn go" type="submit">Save</button>' +
      (c && fam().children.length > 1 ? '<button class="ph-btn line" type="button" data-act="p-child-remove" data-id="' + esc(c.id) + '">Remove ' + esc(c.name) + '</button>' : '') + '</form>';
  }

  // ---------- sheets ----------
  function sheet() {
    if (!P.sheet) return '';
    if (P.sheet.type === 'cancel') {
      return '<div class="ph-sheet" data-act="p-sheet-bg"><div class="ph-sheet-b" role="dialog" aria-modal="true"><div class="ph-h">Cancel this booking?</div><div class="ph-sub">Tell us why so we can do better.</div>' +
        E.CANCEL_REASONS.parent.map((r) => '<button class="ph-btn soft" data-act="p-cancel-go" data-r="' + esc(r) + '">' + esc(r) + '</button>').join('') + '<button class="ph-btn line" data-act="p-sheet-close">Keep my booking</button></div></div>';
    }
    return '';
  }

  // ---------- actions ----------
  const startOfDraft = () => { const d = P.draft; return U.atHour(U.addDays(U.startOfDay(Date.now()), d.day), d.start); };
  UI.act({
    'p-tab'(el) { navigate(el.dataset.k, null); },
    'p-back'() { goBack(); },
    'p-retry'() { start(); },
    async 'p-signout'() {
      stopPolling();
      await B.auth.signOut();
      Object.assign(P, { data: null, phase: 'auth', tab: 'home', screen: null, sheet: null, draft: null, notes: '', stars: 0 });
      G.history.replaceState(null, '', '#/');
      AU.mode = 'signin';
      render();
    },
    'p-book'(el) {
      newDraft(el.dataset.fav || null);
      navigate('home', { type: 'book', fav: el.dataset.fav || null });
    },
    'p-kid'(el) { const d = P.draft, i = d.kids.indexOf(el.dataset.id); if (i >= 0) { if (d.kids.length > 1) d.kids.splice(i, 1); } else d.kids.push(el.dataset.id); render(); },
    'p-set'(el) { P.draft[el.dataset.k] = Number(el.dataset.v); render(); },
    async 'p-submit'(el) {
      const d = P.draft;
      if (d.start == null) return;
      el.disabled = true;
      const res = await act(() => API.requestBooking({ childIds: d.kids, start: startOfDraft(), hours: d.hours, notes: P.notes, preferredCgId: d.fav }), 'Request sent · we will confirm your babysitter soon');
      if (res) { P.notes = ''; P.draft = null; navigate('bookings', { type: 'track', id: res.id }, { replace: true }); }
      else el.disabled = false;
    },
    'p-track'(el) { navigate('bookings', { type: 'track', id: el.dataset.id }); },
    'p-star'(el) { P.stars = Number(el.dataset.v); render(); },
    'p-cancel'(el) { P.sheet = { type: 'cancel', id: el.dataset.id }; render(); },
    'p-sheet-close'() { P.sheet = null; render(); },
    'p-sheet-bg'(el, e) { if (e.target === el) { P.sheet = null; render(); } },
    async 'p-cancel-go'(el) { const id = P.sheet.id; P.sheet = null; await act(() => API.cancel(id, el.dataset.r), 'Booking cancelled'); },
    'p-newmsg'(el) { navigate('messages', { type: 'newmsg', bookingId: el.dataset.id || null }); },
    'p-thread'(el) { navigate('messages', { type: 'thread', id: el.dataset.id }); },
    'p-edit-profile'() { navigate('profile', { type: 'profile' }); },
    'p-child'(el) { navigate('profile', { type: 'child', id: el.dataset.id || null }); },
    'p-child-remove'(el) {
      UI.confirm('Remove this child?', 'Past visits stay on record.', 'Remove', async () => { const r = await act(() => API.removeChild(el.dataset.id), 'Removed'); if (r) goBack(); }, true);
    },
    async 'p-redeem'() {
      const input = G.document.getElementById('p-code'), err = G.document.getElementById('p-code-err');
      try { await API.redeem(input.value); UI.toast('Linked! Welcome back'); await refresh(); }
      catch (e) { if (err) err.textContent = e.message; }
    },
  });
  UI.form({
    async 'p-onboard'(form, fd) {
      const dob = fd.get('dob') ? U.fromDayKey(String(fd.get('dob'))) : NaN;
      if (!String(fd.get('child') || '').trim()) return UI.formError(form, 'Please add your child’s name.');
      if (!isFinite(dob)) return UI.formError(form, 'Please add your child’s date of birth.');
      try {
        await API.saveProfile({ name: fd.get('name'), phone: fd.get('phone'), area: fd.get('area'), society: fd.get('society'), address: fd.get('address'), language: fd.get('language') });
        await API.saveChild({ name: fd.get('child'), dob });
        await refresh();
        UI.toast('All set! You can book now');
      } catch (e) { UI.formError(form, e.message); }
    },
    async 'p-profile'(form, fd) {
      try { await API.saveProfile({ name: fd.get('name'), partner: fd.get('partner'), phone: fd.get('phone'), area: fd.get('area'), society: fd.get('society'), address: fd.get('address'), notes: fd.get('notes') }); UI.toast('Saved'); await refresh(true, false); goBack(); }
      catch (e) { UI.formError(form, e.message); }
    },
    async 'p-child'(form, fd) {
      const dob = fd.get('cdob') ? U.fromDayKey(String(fd.get('cdob'))) : NaN;
      try { await API.saveChild({ id: form.dataset.id || null, name: fd.get('cname'), dob }); UI.toast('Saved'); await refresh(true, false); goBack(); }
      catch (e) { UI.formError(form, e.message); }
    },
    async 'p-rate'(form, fd) {
      if (!P.stars) return;
      try { await API.rate(form.dataset.id, P.stars, fd.get('review')); P.stars = 0; UI.toast('Thank you! Your rating helps caregivers grow'); await refresh(); }
      catch (e) { UI.toast(e.message, 'error'); }
    },
    async 'p-reply'(form, fd) {
      try { await API.send(form.dataset.id, null, fd.get('text'), null); await refresh(); }
      catch (e) { UI.formError(form, e.message); }
    },
    async 'p-newmsg'(form, fd) {
      try { const r = await API.send(null, fd.get('subject'), fd.get('text'), form.dataset.booking || null); UI.toast('Sent · we usually reply within minutes'); await refresh(true, false); navigate('messages', { type: 'thread', id: r.id }, { replace: true }); }
      catch (e) { UI.formError(form, e.message); }
    },
  });
  // Keep the booking notes in sync without re-rendering on every key press.
  G.document.addEventListener('input', (e) => { dirty = true; if (e.target.id === 'p-notes') P.notes = e.target.value; }, true);

  // ---------- live updates ----------
  // The database bumps a small "signal" row for this account whenever its family, bookings or messages change
  // (see supabase/migrations/…_live_updates.sql); Realtime pushes that here and we fetch fresh data at once.
  function startLive(uid) {
    if (P.live) P.live.stop();
    P.live = B.live('parent-' + uid, [{ table: 'app_signals', filter: 'user_id=eq.' + uid }],
      () => { clearTimeout(P.liveT); P.liveT = setTimeout(() => refresh(true), 120); },
      (status) => { if (status === 'SUBSCRIBED') refresh(true); });
  }
  function schedulePoll() {
    clearTimeout(P.timer);
    const every = P.live && P.live.status === 'SUBSCRIBED' ? 30000 : 12000;
    P.timer = setTimeout(async () => { if (!G.document.hidden && (P.phase === 'ready' || P.phase === 'onboard')) await refresh(true); schedulePoll(); }, every);
  }

  // ---------- start-up ----------
  function stopPolling() { clearTimeout(P.timer); P.timer = null; if (P.live) { P.live.stop(); P.live = null; } }
  async function start() {
    stopPolling();
    P.phase = 'loading';
    render();
    try {
      const session = await B.auth.session();
      if (B.recovery) { B.recovery = false; if (session) { AU.mode = 'newpass'; P.phase = 'auth'; render(); return; } }
      if (!session) { P.phase = 'auth'; render(); return; }
      await refresh();
      applyRoute(routeFromHash());
      render();
      startLive(session.user.id);
      schedulePoll();
      G.dispatchEvent(new G.CustomEvent('careops:ready', { detail: { app: 'parent' } }));
    } catch (e) { P.phase = 'error'; P.error = e.message; render(); }
  }
  async function boot() {
    root = G.document.getElementById('app');
    AU.setup({ title: 'CareOps', tagline: 'Trusted babysitters at your door', onSignedIn: () => start() });
    if (!B.isConfigured()) { P.phase = 'connect'; render(); return; }
    try { await B.init('parent'); } catch (e) { P.phase = 'error'; P.error = e.message; render(); return; }
    B.auth.onChange((event) => {
      if (event === 'PASSWORD_RECOVERY') { stopPolling(); AU.mode = 'newpass'; P.phase = 'auth'; render(); }
    });
    try { const c = await API.config(); AU.setup({ title: c.brand || 'CareOps' }); } catch (e) { /* offline: keep defaults */ }
    G.addEventListener('focus', () => { if (P.phase === 'ready') refresh(true); });
    await start();
  }
  G.addEventListener('error', (e) => UI.error(e.error || e.message));
  G.addEventListener('unhandledrejection', (e) => UI.error(e.reason));
  SN.parentApp = { state: P, render, refresh };
  if (G.document.readyState === 'loading') G.document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
