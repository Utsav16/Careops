/* CareOps — Parent app simulator (feeds the ops console) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { MIN, HOUR, DAY } = U;

  function defaultFamily(s) {
    const sc = s.meta.scenario || {};
    const b = [sc.repeat, sc.late, sc.newborn].map((id) => id && E.booking(s, id)).find(Boolean);
    return b ? b.familyId : s.families[0].id;
  }
  const F = () => UI.f('pa', {});

  UI.views['parent-app'] = {
    device: true,
    title: 'Parent app',
    sub: 'A parent’s view: request, track live, share the visit code, rate. Requests land in Dispatch instantly.',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('pa', { fam: null, screen: 'home', bid: null, stars: 0 });
      if (!f.fam || !E.family(s, f.fam)) f.fam = defaultFamily(s);
      const fam = E.family(s, f.fam);
      if (f.screen === 'track' && !(f.bid && E.booking(s, f.bid) && E.booking(s, f.bid).familyId === fam.id)) f.screen = 'home';
      if (f.screen === 'book' && f.draft && !f.draft.kids.every((id) => fam.children.some((c) => c.id === id))) f.draft = null;
      let body;
      if (f.screen === 'book') body = bookScreen(s, fam, f, now);
      else if (f.screen === 'track' && f.bid && E.booking(s, f.bid)) body = trackScreen(s, fam, E.booking(s, f.bid), f, now);
      else body = homeScreen(s, fam, f, now);
      const phone = UI.phoneStatus(now) + '<div class="ph-body" data-sk="pa-body">' + body + '</div>';
      const fams = s.families.slice().sort((a, b) => {
        const ua = E.familyBookings(s, a.id).some((x) => x.start > now - 3 * HOUR && x.status !== 'cancelled' && x.status !== 'completed');
        const ub = E.familyBookings(s, b.id).some((x) => x.start > now - 3 * HOUR && x.status !== 'cancelled' && x.status !== 'completed');
        return (ub - ua) || a.name.localeCompare(b.name);
      }).slice(0, 250);
      const left = '<h2>Parent app (simulator)</h2><p class="lead">This simulator stands in for the parent app, so the ops flow can be shown end to end: a request made here appears on the Dispatch board straight away.</p>' +
        '<div class="field"><label for="pa-fam">Signed in as</label><select id="pa-fam" data-bind="pa.fam">' + fams.map((x) => '<option value="' + x.id + '"' + (x.id === fam.id ? ' selected' : '') + '>' + esc(x.name + ' · ' + GEO.short(x.area)) + '</option>').join('') + '</select></div>' +
        '<ul><li>Prices are shown before confirming: duration, same-day and newborn charges.</li><li>The visit code appears once a caregiver is confirmed.</li><li>After the visit the parent sees the caregiver’s checklist and can rate it.</li></ul>';
      const live = E.familyBookings(s, fam.id).filter((b) => b.start > now - 12 * HOUR && b.status !== 'cancelled' && b.status !== 'completed');
      const right = '<h2>What ops sees</h2>' + (live.length ? live.map((b) => '<div class="card mb"><div class="card-b" style="padding-top:12px"><div class="row">' + UI.statusPill(E.live(s, b, now)) + '</div><div class="strong" style="margin-top:6px">' + esc(b.id + ' · ' + UI.when(b, now)) + '</div><div class="muted small">' + esc(b.cgId ? 'Caregiver: ' + UI.cgShort(b.cgId) : 'Waiting for a caregiver') + '</div><div style="margin-top:10px"><button class="btn sm" data-act="open-booking" data-id="' + b.id + '">Open in dispatch</button></div></div></div>').join('') : '<p class="lead">No open bookings for this family. Request one in the phone.</p>');
      return UI.device(left, phone, right);
    },
  };

  function trustStrip() { return '<div class="ph-trust"><span>' + UI.icon('shield', 12) + 'Police verified</span><span>' + UI.icon('book', 12) + '48h trained</span><span>' + UI.icon('star', 12) + 'Top 1% selected</span></div>'; }
  function statusLine(s, b, now) {
    const cg = b.cgId && E.cg(s, b.cgId);
    switch (b.status) {
      case 'unassigned': return b.flags && b.flags.needsBackup ? 'Arranging a replacement babysitter' : 'Finding your babysitter…';
      case 'assigned': return (cg ? U.firstName(cg.name) + ' is confirmed' : 'Confirmed');
      case 'en_route': return (cg ? U.firstName(cg.name) : 'Your babysitter') + ' is on the way' + (b.eta ? ' · arrives ' + U.fmtTime(b.eta) : '');
      case 'checked_in': return (cg ? U.firstName(cg.name) : 'Your babysitter') + ' is with ' + E.children(s, b).map((c) => c.name).join(' & ');
      case 'completed': return 'Visit complete';
      default: return 'Cancelled';
    }
  }
  function homeScreen(s, fam, f, now) {
    const list = E.familyBookings(s, fam.id);
    const open = list.filter((b) => b.status !== 'cancelled' && b.status !== 'completed' && b.end > now - HOUR).sort((a, b) => a.start - b.start);
    const lastDone = list.filter((b) => b.status === 'completed').pop();
    const st = E.familyStats(s, now).get(fam.id);
    const fav = fam.preferredCgIds[0] ? E.cg(s, fam.preferredCgIds[0]) : st && st.favCg ? E.cg(s, st.favCg) : null;
    const cards = open.map((b) => {
      const cg = b.cgId && E.cg(s, b.cgId);
      return '<button class="ph-card" style="text-align:left;border:0;cursor:pointer" data-act="pa-track" data-id="' + b.id + '"><div class="ph-row"><span class="ph-k grow">' + esc(U.fmtDay(b.start, now)) + '</span><span class="ph-sub">' + esc(UI.range(b.start, b.end)) + '</span></div>' +
        '<div class="strong">' + esc(statusLine(s, b, now)) + '</div>' + (cg ? '<div class="ph-row">' + UI.avatar(cg, 'sm') + '<span class="small">' + esc(cg.name) + '</span></div>' : '<div class="progress info"><i style="width:35%"></i></div>') +
        (cg && (b.status === 'assigned' || b.status === 'en_route') ? '<div class="ph-row small"><span class="grow">Visit code</span><span class="code" style="font-size:18px">' + esc(b.visitCode) + '</span></div>' : '') + '</button>';
    }).join('');
    return '<div><div class="ph-sub">Hi ' + esc(U.firstName(fam.name)) + ' 👋</div><div class="ph-h">Need a hand today?</div></div>' +
      '<button class="ph-btn go" data-act="pa-book">' + UI.icon('plus', 18) + 'Book a babysitter</button>' +
      (fav ? '<button class="ph-btn line" data-act="pa-book" data-fav="' + fav.id + '">' + UI.avatar(fav, 'sm') + 'Book ' + esc(U.firstName(fav.name)) + ' again</button>' : '') +
      (cards ? '<div class="ph-k">Your bookings</div>' + cards : '') +
      (lastDone && !lastDone.rating ? '<button class="ph-card" style="text-align:left;border:0;cursor:pointer;background:#fff7ef" data-act="pa-track" data-id="' + lastDone.id + '"><div class="ph-row">' + UI.icon('star', 18) + '<span class="strong grow">How was ' + esc(U.firstName(UI.cgShort(lastDone.cgId))) + '’s visit?</span></div><div class="ph-sub">Tap to rate · ' + esc(U.fmtDay(lastDone.start, now)) + '</div></button>' : '') +
      '<div class="ph-card"><div class="strong">Why parents trust CareOps</div>' + trustStrip() + '<div class="ph-sub">Every caregiver arrives with a play kit and handles play, feeding and clean-up within the booked window.</div></div>';
  }
  function bookScreen(s, fam, f, now) {
    const S = s.settings;
    const d = f.draft || (f.draft = { kids: [fam.children[0].id], day: U.hourOf(now) > 18 ? 1 : 0, start: null, hours: 3, fav: null });
    if (!d.kids.length) d.kids = [fam.children[0].id];
    const kids = fam.children.filter((c) => d.kids.includes(c.id));
    const dayTs = U.addDays(U.startOfDay(now), d.day);
    const slots = [];
    for (let h = 7; h <= 19; h += 0.5) { const ts = U.atHour(dayTs, h); slots.push({ h, ok: ts >= now + 45 * MIN && h + d.hours <= 22 }); }
    if (d.start == null || !slots.find((x) => x.h === d.start && x.ok)) { const first = slots.find((x) => x.ok); d.start = first ? first.h : null; }
    const start = d.start != null ? U.atHour(dayTs, d.start) : null;
    const care = kids.length ? E.careTypeForChildren(kids, start || dayTs) : 'toddler';
    const urgent = start ? E.isUrgent(now, start) : false;
    const parts = E.priceParts(S, d.hours, { urgent, careType: care, kids: kids.length });
    const total = parts.reduce((t, x) => t + x[1], 0);
    const fav = d.fav && E.cg(s, d.fav);
    return '<div class="ph-row"><button class="icon-btn" data-act="pa-home" aria-label="Back">' + UI.icon('arrowL', 20) + '</button><div class="ph-h">Book a babysitter</div></div>' +
      (fav ? '<div class="ph-card" style="padding:10px 14px;background:#fff7ef"><div class="ph-row">' + UI.avatar(fav, 'sm') + '<span class="small">We’ll ask for <b>' + esc(U.firstName(fav.name)) + '</b> first</span></div></div>' : '') +
      '<div class="ph-k">Who needs care?</div><div class="ph-chips">' + fam.children.map((c) => '<button class="' + (d.kids.includes(c.id) ? 'on' : '') + '" data-act="pa-kid" data-id="' + c.id + '">' + esc(c.name + ' · ' + E.fmtAge(E.ageMonths(c.dob, now))) + '</button>').join('') + '</div>' +
      '<div class="ph-k">When?</div><div class="ph-chips">' + [0, 1, 2].map((i) => '<button class="' + (d.day === i ? 'on' : '') + '" data-act="pa-set" data-k="day" data-v="' + i + '">' + esc(U.fmtDay(U.addDays(U.startOfDay(now), i), now)) + '</button>').join('') + '</div>' +
      '<div class="ph-slots">' + slots.map((x) => '<button' + (x.h === d.start ? ' class="on"' : '') + (x.ok ? '' : ' disabled') + ' data-act="pa-set" data-k="start" data-v="' + x.h + '">' + esc(U.fmtHour(x.h).replace(' AM', 'a').replace(' PM', 'p')) + '</button>').join('') + '</div>' +
      '<div class="ph-k">How long?</div><div class="ph-dur">' + [3, 6, 9].map((h) => '<button class="' + (d.hours === h ? 'on' : '') + '" data-act="pa-set" data-k="hours" data-v="' + h + '"><b>' + h + ' hrs</b><span>' + U.inr(S.pricing[h]) + '</span></button>').join('') + '</div>' +
      '<label class="ph-k" for="pa-notes">Anything she should know?</label><textarea id="pa-notes" data-bind="pa.notes" rows="2" maxlength="300" placeholder="Nap at 1, allergic to peanuts…">' + esc(f.notes || '') + '</textarea>' +
      '<div class="ph-card" style="gap:6px">' + parts.map((x) => '<div class="ph-row small"><span class="grow">' + esc(x[0]) + '</span><span>' + U.inr(x[1]) + '</span></div>').join('') + '<div class="ph-row"><b class="grow">Total</b><b>' + U.inr(total) + '</b></div><div class="ph-sub xs">No hidden fees. Pay after the visit.</div></div>' +
      '<button class="ph-btn go" data-act="pa-submit"' + (start ? '' : ' disabled') + '>' + (start ? 'Request for ' + esc(U.fmtDay(start, now) + ' ' + U.fmtTime(start)) : 'No slots left today') + '</button>';
  }
  function trackScreen(s, fam, b, f, now) {
    const cg = b.cgId && E.cg(s, b.cgId);
    const st = cg && E.cgStats(s, now).get(cg.id);
    const order = ['unassigned', 'assigned', 'en_route', 'checked_in', 'completed'];
    const at = b.status === 'cancelled' ? -1 : order.indexOf(b.status);
    const steps = [
      ['Request received', U.fmtTime(b.createdAt)],
      [cg ? U.firstName(cg.name) + ' confirmed' : 'Matching a babysitter', b.assignedAt && cg ? U.fmtTime(b.assignedAt) : 'Usually within 15 minutes'],
      ['On the way', b.enRouteAt ? 'Left at ' + U.fmtTime(b.enRouteAt) + (b.eta ? ' · arrives ' + U.fmtTime(b.eta) : '') : 'We’ll tell you when she leaves'],
      ['Arrived · code checked', b.checkInAt ? U.fmtTime(b.checkInAt) : 'Share your visit code at the door'],
      ['Visit complete', b.completedAt ? U.fmtTime(b.completedAt) : 'Until ' + U.fmtTime(b.end)],
    ];
    const stepHtml = '<div class="ph-steps">' + steps.map((x, i) => '<div class="ph-step' + (i < at || (i === at && i === 4) ? ' done' : i === at ? ' now' : '') + '"><span class="b">' + (i < at || (i === 4 && at === 4) ? UI.icon('check', 12) : '') + '</span><div><div class="st">' + esc(x[0]) + '</div><div class="ss">' + esc(x[1]) + '</div></div></div>').join('') + '</div>';
    const cgCard = cg ? '<div class="ph-card"><div class="ph-row">' + UI.avatar(cg, 'lg') + '<div class="grow"><div class="strong" style="font-size:16px">' + esc(cg.name) + '</div><div class="ph-sub">' + esc((st && st.rating ? '★ ' + st.rating.toFixed(1) + ' · ' : '') + U.plural(st ? st.visits : 0, 'visit') + ' · speaks ' + cg.languages.slice(0, 2).join(', ')) + '</div></div></div>' + trustStrip() + '</div>' : '';
    const code = cg && (b.status === 'assigned' || b.status === 'en_route') ? '<div class="ph-card hero"><div class="ph-k" style="text-align:center">Your visit code</div><div class="ph-code">' + esc(b.visitCode) + '</div><div class="ph-sub" style="text-align:center">Share it only when ' + esc(U.firstName(cg.name)) + ' is at your door</div></div>' : '';
    let tail = '';
    if (b.status === 'checked_in') tail = '<div class="ph-card"><div class="ph-row"><span class="strong grow">Visit in progress</span><span class="ph-sub">' + esc(U.fmtMins(Math.max(0, (b.end - now) / MIN))) + ' left</span></div><div class="progress"><i style="width:' + U.clamp(((now - b.start) / (b.end - b.start)) * 100, 0, 100).toFixed(0) + '%"></i></div></div>';
    if (b.status === 'completed') {
      const c = b.checklist;
      tail = '<div class="ph-card"><div class="strong">Visit summary</div>' + (c ? '<div class="ph-chips">' + (c.fed ? '<button class="on" disabled>✓ Fed</button>' : '') + (c.nap ? '<button class="on" disabled>✓ Nap</button>' : '') + (c.diaper ? '<button class="on" disabled>✓ Changes</button>' : '') + (c.activities || []).map((a) => '<button disabled>' + esc(a) + '</button>').join('') + '</div>' + (c.note ? '<div class="small">“' + esc(c.note) + '”</div>' : '') : '<div class="ph-sub">No summary saved for this visit.</div>') + '</div>';
      tail += b.rating ? '<div class="ph-card"><div class="ph-row"><span class="strong grow">Your rating</span>' + UI.stars(b.rating) + '</div>' + (b.review ? '<div class="small">“' + esc(b.review) + '”</div>' : '') + '</div>'
        : '<form class="ph-card" data-form="pa-rate"><div class="strong">How was ' + esc(cg ? U.firstName(cg.name) : 'the visit') + '?</div><div class="ph-stars">' + [1, 2, 3, 4, 5].map((n) => '<button type="button" class="' + (n <= f.stars ? 'on' : '') + '" data-act="pa-star" data-v="' + n + '" aria-label="' + n + ' stars">★</button>').join('') + '</div><textarea name="review" rows="2" maxlength="300" placeholder="Anything we should know?"></textarea><button class="ph-btn go" type="submit"' + (f.stars ? '' : ' disabled') + '>Submit rating</button></form>';
    }
    if (b.status === 'cancelled') tail = '<div class="ph-card"><div class="strong">This booking was cancelled</div><div class="ph-sub">' + esc(b.cancelReason || '') + '</div></div>';
    return '<div class="ph-row"><button class="icon-btn" data-act="pa-home" aria-label="Back">' + UI.icon('arrowL', 20) + '</button><div class="grow"><div class="ph-h" style="font-size:19px">' + esc(statusLine(s, b, now)) + '</div><div class="ph-sub">' + esc(U.fmtDay(b.start, now) + ' · ' + UI.range(b.start, b.end) + ' · ' + E.childLabel(s, b)) + '</div></div></div>' +
      code + cgCard + '<div class="ph-card">' + stepHtml + '</div>' + tail +
      '<div class="ph-card" style="padding:10px 14px"><div class="ph-row small">' + UI.icon('message', 16) + '<span class="grow">Need anything? Message us on WhatsApp</span></div></div>';
  }

  UI.act({
    'pa-book'(el) {
      const f = F(), s = UI.S(), fam = E.family(s, f.fam), now = UI.now(), fav = el.dataset.fav && E.cg(s, el.dataset.fav);
      f.screen = 'book';
      f.draft = { kids: [fam.children[0].id], day: U.hourOf(now) > 18 ? 1 : 0, start: null, hours: 3, fav: fav ? fav.id : null };
      f.notes = fav ? 'Please send ' + U.firstName(fav.name) + ' didi if she is free 🙏' : '';
      UI.render();
    },
    'pa-home'() { F().screen = 'home'; F().stars = 0; UI.render(); },
    'pa-track'(el) { const f = F(); f.screen = 'track'; f.bid = el.dataset.id; f.stars = 0; UI.render(); },
    'pa-kid'(el) { const d = F().draft; const i = d.kids.indexOf(el.dataset.id); if (i >= 0) { if (d.kids.length > 1) d.kids.splice(i, 1); } else d.kids.push(el.dataset.id); UI.render(); },
    'pa-set'(el) { const d = F().draft; d[el.dataset.k] = Number(el.dataset.v); UI.render(); },
    'pa-star'(el) { F().stars = Number(el.dataset.v); UI.render(); },
    'pa-submit'() {
      const f = F(), d = f.draft, s = UI.S(), now = UI.now();
      if (d.start == null) return;
      const start = U.atHour(U.addDays(U.startOfDay(now), d.day), d.start);
      const res = A.createBooking({ familyId: f.fam, childIds: d.kids, start, hours: d.hours, channel: 'app', notes: f.notes || '' });
      if (!UI.result(res)) return;
      if (d.fav) { const fam = E.family(s, f.fam); if (!fam.preferredCgIds.includes(d.fav)) A.toggleFavourite(f.fam, d.fav); }
      f.screen = 'track'; f.bid = res.b.id; f.draft = null; f.notes = '';
      UI.render();
      UI.toast('Request sent · it is now on the Dispatch board', 'ok', { action: { label: 'Open in dispatch', fn: () => UI.open('booking', { id: res.b.id }) } });
    },
  });
  UI.form({
    'pa-rate'(form, fd) {
      const f = F();
      if (!UI.result(A.rate(f.bid, f.stars, fd.get('review')), 'Thank you! Your rating helps caregivers grow')) return;
      f.stars = 0;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
