/* CareOps — booking drawer, lifecycle modals and the new-booking form */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { MIN, HOUR, DAY } = U;
  const bn = (tone, icon, html) => '<div class="banner ' + tone + '">' + UI.icon(icon, 18) + '<div>' + html + '</div></div>';

  // ---------- drawer ----------
  UI.overlays.booking = {
    type: 'drawer',
    render(p) {
      const s = UI.S(), now = UI.now(), b = E.booking(s, p.id);
      if (!b) return null;
      const fam = E.family(s, b.familyId), cg = b.cgId ? E.cg(s, b.cgId) : null, L = E.live(s, b, now);
      const showCands = b.status === 'unassigned' || (p.mode === 'reassign' && (b.status === 'assigned' || b.status === 'en_route'));
      const head = '<div class="dr-h"><div class="row"><span class="muted small strong">' + b.id + '</span>' + UI.statusPill(L, true) + (b.urgent ? UI.pill('Same-day', 'warning', { sm: true }) : '') + UI.careTag(b) +
        '<span class="spacer"></span><button class="icon-btn x-btn" data-act="close" aria-label="Close">' + UI.icon('x', 18) + '</button></div>' +
        '<div class="dr-title">' + esc(fam.name) + ' · ' + esc(E.childLabel(s, b)) + '</div><div class="dr-sub">' + esc(UI.when(b, now)) + ' · ' + b.hours + 'h · ' + esc(GEO.name(b.area)) + '</div></div>';
      const parts = [banner(s, b, L, now, fam, cg), showCands ? candidates(s, b, now) : cg ? caregiverCard(s, b, cg, now) : '', details(s, b, fam, now), summary(b), templates(s, b, fam, cg, now), timeline(s, b)];
      return '<aside class="drawer" role="dialog" aria-modal="true" aria-label="Booking ' + b.id + '">' + head + '<div class="dr-b" data-sk="drawer-' + b.id + '">' + parts.filter(Boolean).join('') + '</div><div class="dr-f">' + footer(s, b, L, now, p) + '</div></aside>';
    },
  };

  function banner(s, b, L, now, fam, cg) {
    const pref = fam.preferredCgIds.length ? E.cg(s, fam.preferredCgIds[0]) : null;
    if (L.key === 'late' && cg) {
      const left = b.enRouteAt ? 'Left at ' + U.fmtTime(b.enRouteAt) + ' for a ' + E.travelFor(s, b) + '-minute trip' : "She hasn't started travel";
      return bn('critical', 'alert', '<b>' + esc(U.firstName(cg.name)) + ' is ' + U.fmtMins(L.late) + ' late.</b> ' + esc(left) + (b.eta ? ' · new ETA ' + U.fmtTime(b.eta) : '') + '. Call her, log a delay for the parent, or send a backup.');
    }
    if (L.key === 'at_risk' && cg) return bn('serious', 'clock', '<b>' + esc(U.firstName(cg.name)) + " hasn't left yet.</b> She needs to leave by " + U.fmtTime(E.leaveBy(s, b)) + ' to arrive on time (' + E.travelFor(s, b) + '-minute trip).');
    if (L.key === 'backup') { const d = (b.log || []).filter((l) => l.kind === 'drop').pop(); return bn('critical', 'alert', '<b>' + esc(d ? d.text : 'Caregiver dropped') + '.</b> Pick a backup below, then copy the swap message for the family.'); }
    if (L.key === 'missed' || L.key === 'unassigned_soon') return bn('critical', 'alert', '<b>' + esc(L.label) + '.</b> Assign someone now. The best match is ready below.');
    if (L.key === 'overrun') return bn('serious', 'clock', '<b>' + esc(L.label) + '.</b> Confirm an extension with the parent or close the visit.');
    if (b.status === 'unassigned' && pref) return bn('good', 'heart', '<b>' + esc(U.shortName(fam.name)) + ' asked for ' + esc(U.firstName(pref.name)) + ' again.</b> Continuity is the strongest signal in matching.');
    if (b.careType === 'newborn' && b.status === 'unassigned') return bn('info', 'shield', '<b>Newborn visit.</b> Only newborn-certified caregivers are suggested.');
    return '';
  }

  function candidates(s, b, now) {
    const list = E.suggest(s, b, { now });
    const ok = list.filter((x) => x.ok), bad = list.filter((x) => !x.ok).sort((a, c) => a.rank - c.rank);
    const more = UI.st.open['more-' + b.id], showBad = UI.st.open['unav-' + b.id];
    const top = ok.length ? Math.max(1, ok[0].score) : 1;
    const okRows = ok.slice(0, more ? 15 : 5).map((x, i) => candRow(b, x, i === 0, top)).join('');
    const badRows = showBad ? bad.slice(0, 40).map((x) => '<div class="unav">' + UI.avatar(x.cg, 'sm') + '<span class="strong" style="color:var(--ink-2)">' + esc(U.shortName(x.cg.name)) + '</span><span>' + esc(x.reason) + '</span><span class="spacer"></span><span class="small">' + esc(GEO.short(x.cg.area)) + '</span></div>').join('') : '';
    const title = b.flags && b.flags.needsBackup ? 'Backup caregivers' : b.status === 'unassigned' ? 'Best matches' : 'Reassign to';
    const none = ok.length ? '' : bn('warning', 'alert', '<b>No one can take this visit as booked.</b> ' + esc(E.whyNoMatch(list)) + '. Try another start time, borrow from a nearby cluster, or call caregivers on their day off.');
    return '<div><div class="sec-t">' + title + ' <span style="text-transform:none;letter-spacing:0;font-weight:500">· ' + ok.length + ' of ' + list.length + ' available</span></div>' + none +
      (ok.length || badRows ? '<div class="cands">' + okRows + (ok.length > 5 && !more ? '<button class="btn sm ghost block" style="border-radius:0" data-act="toggle" data-k="more-' + b.id + '">Show ' + (ok.length - 5) + ' more</button>' : '') + badRows + '</div>' : '') +
      '<button class="btn xs ghost" style="margin-top:6px" data-act="toggle" data-k="unav-' + b.id + '">' + (showBad ? 'Hide' : 'Show') + ' ' + bad.length + ' unavailable and why</button></div>';
  }
  UI.scoreTip = (x) => { const p = x.parts || {}; return 'Continuity ' + Math.round(p.continuity || 0) + ' · Distance ' + Math.round(p.distance || 0) + ' · Rating ' + Math.round(p.rating || 0) + ' · Workload ' + Math.round(p.workload || 0) + (p.language ? ' · Language ' + Math.round(p.language) : ''); };
  function candRow(b, x, best, top) {
    return '<div class="cand' + (best ? ' best' : '') + '">' + UI.avatar(x.cg) + '<div class="cand-main"><div class="cand-name">' + esc(x.cg.name) + (best ? UI.pill('Best match', 'brand', { sm: true }) : '') + '</div>' +
      '<div class="small muted">' + esc(GEO.name(x.cg.area) + ' · ' + x.cg.languages.slice(0, 3).join(', ') + ' · ' + x.cg.experienceYears + ' yrs experience') + '</div>' +
      '<div class="cand-reasons">' + x.reasons.map((r) => '<span class="reason ' + r[1] + '">' + esc(r[0]) + '</span>').join('') + '</div></div>' +
      '<div class="cand-side"><div class="score" tabindex="0" data-tip="Match score, relative to the best option" data-tv="' + x.score + ' points" data-ts="' + esc(UI.scoreTip(x)) + '">Match<span class="score-bar"><i style="width:' + Math.round((x.score / top) * 100) + '%"></i></span></div>' +
      '<button class="btn sm' + (best ? ' primary' : '') + '" data-act="assign" data-id="' + b.id + '" data-cg="' + x.cg.id + '">Assign</button></div></div>';
  }
  function caregiverCard(s, b, cg, now) {
    const st = E.cgStats(s, now).get(cg.id);
    const served = st ? st.fam.get(b.familyId) || 0 : 0;
    const prev = E.prevVisit(s, b);
    const reasons = [
      [st && st.rating ? '★ ' + st.rating.toFixed(1) + ' (' + st.ratingN + ')' : 'New caregiver', ''],
      [U.plural(st ? st.visits : 0, 'visit'), ''],
      [E.travelFor(s, b) + ' min ' + (prev ? 'from previous visit' : 'from home'), ''],
      [served ? 'Served this family ' + served + '×' : 'First visit with this family', served ? 'good' : ''],
      ['Police verified · 48h trained', 'good'],
    ];
    const canSwap = b.status === 'assigned' || b.status === 'en_route';
    return '<div><div class="sec-t">Caregiver</div><div class="cands"><div class="cand">' + UI.avatar(cg) + '<div class="cand-main"><div class="cand-name"><a href="#/caregivers/' + cg.id + '">' + esc(cg.name) + '</a></div>' +
      '<div class="small muted">' + esc(GEO.name(cg.area) + ' · ' + U.maskPhone(cg.phone) + ' · ' + cg.languages.join(', ')) + '</div><div class="cand-reasons">' + reasons.map((r) => '<span class="reason ' + r[1] + '">' + esc(r[0]) + '</span>').join('') + '</div></div>' +
      '<div class="cand-side"><button class="btn sm" data-act="call" data-cg="' + cg.id + '">' + UI.icon('call', 13) + 'Call</button>' + (canSwap ? '<button class="btn sm ghost" data-act="reassign-mode" data-id="' + b.id + '">Reassign</button>' : '') + '</div></div></div></div>';
  }
  function details(s, b, fam, now) {
    const S = s.settings;
    const parts = E.priceParts(S, b.hours, { urgent: b.urgent, careType: b.careType, kids: b.childIds.length });
    const reveal = UI.st.open['code-' + b.id];
    const rows = [
      ['Care', esc(E.CARE[b.careType].label) + ' <span class="muted">· ' + esc(E.CARE[b.careType].range) + '</span>'],
      ['Children', esc(E.childLabel(s, b))],
      ['Family', '<a href="#/families/' + fam.id + '">' + esc(fam.name) + '</a>' + (fam.partner ? ' <span class="muted">& ' + esc(fam.partner) + '</span>' : '') + ' <span class="muted">· ' + esc(U.maskPhone(fam.phone)) + '</span>'],
      ['Address', esc(fam.address)],
      ['Visit code', reveal ? '<span class="code">' + esc(b.visitCode) + '</span> <button class="btn xs ghost" data-act="toggle" data-k="code-' + b.id + '">Hide</button>' : '<span class="code">••••</span> <button class="btn xs ghost" data-act="toggle" data-k="code-' + b.id + '">' + UI.icon('eye', 13) + 'Reveal</button> <span class="muted small">Caregiver enters it on arrival</span>'],
      ['Price', '<b>' + U.inr(b.price) + '</b> <span class="muted small">' + esc(parts.map((x) => x[0] + ' ' + U.inr(x[1])).join(' + ')) + (b.price !== parts.reduce((t, x) => t + x[1], 0) ? ' + extension' : '') + '</span>'],
      ['Requested', esc(E.CHANNELS[b.channel] + ' · ' + U.fmtWhen(b.createdAt, now) + ' · ' + U.fmtMins((b.start - b.createdAt) / MIN) + ' ahead')],
    ];
    if (b.notes) rows.push(['Booking notes', '“' + esc(b.notes) + '”']);
    if (fam.notes) rows.push(['Family notes', esc(fam.notes)]);
    return '<div><div class="sec-t">Details</div><dl class="kv">' + rows.map((r) => '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>').join('') + '</dl></div>';
  }
  function summary(b) {
    if (b.status !== 'completed') return '';
    const c = b.checklist;
    const yes = (v, t) => '<span class="reason ' + (v ? 'good' : '') + '">' + (v ? '✓ ' : '– ') + esc(t) + '</span>';
    const items = c ? yes(c.fed, 'Fed') + yes(c.nap, 'Nap') + yes(c.diaper, 'Changes') + (c.activities || []).map((a) => '<span class="reason">' + esc(a) + '</span>').join('') : '<span class="muted small">Older visits keep only the rating.</span>';
    return '<div><div class="sec-t">Visit summary</div><div class="cand-reasons" style="margin:0 0 8px">' + items + '</div>' + (c && c.note ? '<p class="ink2">“' + esc(c.note) + '”</p>' : '') +
      '<div class="row" style="margin-top:8px">' + (b.rating ? UI.stars(b.rating) + (b.review ? ' <span class="ink2">“' + esc(b.review) + '”</span>' : '') : '<span class="muted">Not rated yet</span>') + '</div></div>';
  }
  UI.messages = (s, b, fam, cg, now) => {
    const first = U.firstName(fam.name);
    const brand = (s.settings && s.settings.brandName) || 'CareOps';
    const when = U.fmtDay(b.start, now) + ' ' + UI.range(b.start, b.end);
    const st = cg && E.cgStats(s, now).get(cg.id);
    const out = [];
    if (cg) out.push({ label: 'Confirmation to parent', text: 'Hi ' + first + '! 🧡 Your ' + brand + ' babysitter for ' + when + ' is ' + cg.name + (st && st.rating ? ' (★' + st.rating.toFixed(1) + ')' : '') + '.\n✓ Police verified  ✓ 48 hours of training\nPlease share this visit code when she arrives: ' + b.visitCode + '\n— Team ' + brand });
    if (cg) out.push({ label: 'Visit brief to caregiver', text: 'Namaste ' + U.firstName(cg.name) + ' didi 🙏 Visit on ' + when + ' (' + b.hours + 'h).\nFamily: ' + U.shortName(fam.name) + ' · ' + E.childLabel(s, b) + '\nAddress: ' + fam.address + (b.notes ? '\nNotes: ' + b.notes : '') + (fam.notes ? '\nRemember: ' + fam.notes : '') + '\nCollect the visit code from the parent on arrival. Please reply 👍 to confirm.' });
    if (cg && (b.status === 'en_route' || b.status === 'assigned') && (b.eta || now > b.start)) out.push({ label: 'Delay update to parent', text: 'Hi ' + first + ', ' + U.firstName(cg.name) + ' is running a little late because of traffic' + (b.eta ? ' and will reach by ' + U.fmtTime(b.eta) : '') + '. So sorry for the wait — we are tracking her live 🙏' });
    if (cg && b.prevCgIds && b.prevCgIds.length) { const prev = E.cg(s, b.prevCgIds[b.prevCgIds.length - 1]); out.push({ label: 'Caregiver swap notice', text: 'Hi ' + first + ', ' + (prev ? U.firstName(prev.name) : 'your caregiver') + ' is unwell today, so ' + cg.name + ' will come instead for ' + when + '. She is police verified and 48h trained' + (st && st.rating ? ', rated ★' + st.rating.toFixed(1) + ' by other parents' : '') + '. Same visit code: ' + b.visitCode + ' 🧡' }); }
    if (b.status === 'completed') out.push({ label: 'Thank-you & rating ask', text: 'Hi ' + first + ', hope ' + E.children(s, b).map((c) => c.name).join(' & ') + ' had a lovely time with ' + (cg ? U.firstName(cg.name) : 'us') + ' today! 🧡 Could you rate the visit in the ' + brand + ' app? It helps us keep our caregivers amazing.' });
    return out;
  };
  function templates(s, b, fam, cg, now) {
    const msgs = UI.messages(s, b, fam, cg, now);
    if (!msgs.length) return '';
    return '<div><div class="sec-t">WhatsApp messages</div><div class="tpl">' + msgs.map((m) => '<button class="btn sm" data-act="copy" data-label="' + esc(m.label) + ' copied" data-text="' + esc(m.text) + '">' + UI.icon('copy', 13) + esc(m.label) + '</button>').join('') + '</div></div>';
  }
  function timeline(s, b) {
    const ev = E.timeline(s, b);
    const now = UI.now();
    return '<div><div class="sec-t">Timeline</div><div class="timeline">' + ev.map((e) => '<div class="tl-i ' + (e.who || 'ops') + '"><span class="t">' + esc(U.daysBetween(e.t, now) ? U.fmtDateShort(e.t) + ' ' : '') + esc(U.fmtTime(e.t)) + '</span><span class="d"></span><span class="x">' + esc(e.text) + '</span></div>').join('') + '</div></div>';
  }
  function footer(s, b, L, now, p) {
    const btn = (act, label, cls, icon, extra) => '<button class="btn sm ' + (cls || '') + '" data-act="' + act + '" data-id="' + b.id + '"' + (extra || '') + '>' + (icon ? UI.icon(icon, 14) : '') + label + '</button>';
    switch (b.status) {
      case 'unassigned': {
        const best = E.suggest(s, b, { now }).find((x) => x.ok);
        return (best ? btn('assign', 'Assign ' + esc(U.firstName(best.cg.name)), 'primary', 'zap', ' data-cg="' + best.cg.id + '"') : '') + '<span class="spacer"></span>' + btn('cancel', 'Cancel booking', 'danger');
      }
      case 'assigned':
        return btn('start-travel', 'Mark as left', '', 'nav') + btn('checkin', 'Check in', '', 'check') + btn('delay', 'Running late') + btn('drop', "Can't make it", 'danger') + (p.mode === 'reassign' ? '' : btn('reassign-mode', 'Reassign', 'ghost')) + '<span class="spacer"></span>' + btn('cancel', 'Cancel', 'ghost');
      case 'en_route':
        return btn('checkin', 'Check in', 'primary', 'check') + btn('delay', 'Running late') + btn('drop', "Can't make it", 'danger') + (p.mode === 'reassign' ? '' : btn('reassign-mode', 'Send backup', 'ghost')) + '<span class="spacer"></span>' + btn('cancel', 'Cancel', 'ghost');
      case 'checked_in':
        return btn('complete', 'Complete visit', 'primary', 'check') + btn('extend', '+1 hour', '', '', ' data-h="1"') + btn('extend', '+2 hours', '', '', ' data-h="2"');
      case 'completed':
        return (b.rating ? '' : btn('rate', 'Record rating', '', 'star')) + btn('book-again', 'Book again', 'primary', 'refresh');
      default:
        return btn('book-again', 'Book again', 'primary', 'refresh');
    }
  }

  // ---------- actions ----------
  const bid = (el) => el.dataset.id || (UI.st.overlay && UI.st.overlay.props.id);
  UI.act({
    'open-booking'(el) { UI.open('booking', { id: el.dataset.id }, { stack: !!el.dataset.stack }); },
    'find-backup'(el) { UI.open('booking', { id: el.dataset.id, mode: 'reassign' }); },
    'reassign-mode'(el) { if (UI.st.overlay && UI.st.overlay.kind === 'booking') { UI.st.overlay.props.mode = 'reassign'; UI.render(); } else UI.open('booking', { id: el.dataset.id, mode: 'reassign' }); },
    assign(el) {
      const s = UI.S(), id = bid(el), cg = E.cg(s, el.dataset.cg);
      const res = A.assign(id, el.dataset.cg);
      if (!UI.result(res)) return;
      if (UI.st.overlay && UI.st.overlay.kind === 'booking') UI.st.overlay.props.mode = null;
      UI.render();
      const b = E.booking(UI.S(), id), fam = E.family(UI.S(), b.familyId);
      const want = b.prevCgIds && b.prevCgIds.length ? 'Caregiver swap notice' : 'Confirmation to parent';
      const msg = UI.messages(UI.S(), b, fam, cg, UI.now()).find((x) => x.label === want);
      UI.toast(U.firstName(cg.name) + ' assigned to ' + U.shortName(fam.name), 'ok', msg ? { action: { label: 'Copy message for parent', fn: () => UI.copy(msg.text, 'Message copied') } } : null);
    },
    'start-travel'(el) { UI.result(A.startTravel(bid(el)), 'Marked as on the way'); },
    extend(el) { UI.result(A.extend(bid(el), Number(el.dataset.h || 1)), 'Visit extended by ' + U.plural(Number(el.dataset.h || 1), 'hour')); },
    delay(el) { UI.open('delay', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    checkin(el) { UI.open('checkin', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    complete(el) { UI.open('complete', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    cancel(el) { UI.open('cancelBooking', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    drop(el) { UI.open('drop', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    rate(el) { UI.open('rate', { id: bid(el) }, { stack: !!UI.st.overlay }); },
    'book-again'(el) {
      const b = E.booking(UI.S(), bid(el));
      UI.open('newBooking', { familyId: b.familyId, childIds: b.childIds, hours: b.hours, startH: U.hourOf(b.start) }, { stack: !!UI.st.overlay });
    },
    'new-booking'() { UI.open('newBooking', {}); },
    'delay-go'(el) {
      const id = UI.st.overlay.props.id, m = Number(el.dataset.m);
      if (!UI.result(A.reportDelay(id, m, 'ops'))) return;
      UI.close();
      const s = UI.S(), b = E.booking(s, id), fam = E.family(s, b.familyId), cg = E.cg(s, b.cgId);
      const msg = UI.messages(s, b, fam, cg, UI.now()).find((x) => x.label.indexOf('Delay') === 0);
      UI.toast('New ETA ' + U.fmtTime(b.eta) + ' logged', 'ok', msg ? { action: { label: 'Copy update for parent', fn: () => UI.copy(msg.text, 'Delay update copied') } } : null);
    },
  });

  // ---------- modals ----------
  const target = (p) => E.booking(UI.S(), p.id);
  UI.overlays.delay = {
    type: 'modal',
    render(p) {
      const b = target(p);
      if (!b) return null;
      const cg = b.cgId && E.cg(UI.S(), b.cgId);
      return UI.modal('How late will ' + esc(cg ? U.firstName(cg.name) : 'the caregiver') + ' be?', '<p class="ink2">We will show the new arrival time to ops and give you a message for the parent.</p><div class="row wrap">' +
        [10, 20, 30, 45].map((m) => '<button class="btn" data-act="delay-go" data-m="' + m + '">' + m + ' min</button>').join('') + '</div>', '', { label: 'Log a delay' });
    },
  };
  UI.overlays.checkin = {
    type: 'modal', static: true,
    render(p) {
      const b = target(p);
      if (!b) return null;
      return UI.formModal('checkin', 'Check in with the visit code', '<p class="ink2">The caregiver asks the parent for the 4-digit code shown in their app. This proves she is at the right door.</p>' +
        '<div class="field"><label for="ci-code">Visit code</label><input id="ci-code" name="code" type="text" inputmode="numeric" maxlength="4" autocomplete="off" class="code" style="height:44px;font-size:20px" autofocus></div>' +
        '<p class="muted small">Use this when a caregiver cannot check in from her phone. The code is shown under Details if the parent cannot find it.</p>', 'Check in');
    },
  };
  UI.overlays.complete = {
    type: 'modal', static: true,
    render(p) {
      const b = target(p);
      if (!b) return null;
      const s = UI.S();
      const young = Math.min.apply(null, E.children(s, b).map((c) => E.ageMonths(c.dob, b.start)));
      return UI.formModal('complete', 'Complete the visit', '<div class="field"><span class="lbl-t">Care checklist</span><div class="checks"><label><input type="checkbox" name="fed" checked> Fed / snack</label><label><input type="checkbox" name="nap"' + (b.hours >= 6 || young < 24 ? ' checked' : '') + '> Nap</label><label><input type="checkbox" name="diaper"' + (young < 36 ? ' checked' : '') + '> Diaper / changes</label></div></div>' +
        '<div class="field"><span class="lbl-t">Activities from the play kit</span><div class="checks">' + E.ACTIVITIES.map((a, i) => '<label><input type="checkbox" name="act" value="' + esc(a) + '"' + (i < 2 ? ' checked' : '') + '> ' + esc(a) + '</label>').join('') + '</div></div>' +
        '<div class="field"><label for="cp-note">Note for the parent</label><textarea id="cp-note" name="note" maxlength="300" placeholder="Ate well, napped 1–2:30, loved the kitchen set"></textarea></div>', 'Complete visit');
    },
  };
  UI.overlays.cancelBooking = {
    type: 'modal', static: true,
    render(p) {
      const b = target(p);
      if (!b) return null;
      const opts = (by) => E.CANCEL_REASONS[by].map((r) => '<option value="' + by + '|' + esc(r) + '">' + esc(r) + '</option>').join('');
      return UI.formModal('cancelBooking', 'Cancel ' + b.id + '?', '<div class="field"><label for="cx-r">Reason</label><select id="cx-r" name="reason"><optgroup label="Parent cancelled">' + opts('parent') + '</optgroup><optgroup label="We cancelled">' + opts('company') + '</optgroup></select></div>' +
        '<p class="muted small">Cancellations are tracked by reason in Insights, so the team can see what is driving them.</p>', 'Cancel booking', { danger: true });
    },
  };
  UI.overlays.drop = {
    type: 'modal', static: true,
    render(p) {
      const b = target(p);
      if (!b) return null;
      const cg = E.cg(UI.S(), b.cgId);
      return UI.formModal('drop', esc(cg ? U.firstName(cg.name) : 'Caregiver') + ' can’t make it', '<p class="ink2">The visit goes back to <b>Needs caregiver</b>, flagged for backup. ' + esc(cg ? U.firstName(cg.name) : 'She') + ' is excluded from the suggestions.</p><div class="checks">' +
        E.DROP_REASONS.map((r, i) => '<label><input type="radio" name="reason" value="' + esc(r) + '"' + (i === 0 ? ' checked' : '') + '> ' + esc(r) + '</label>').join('') + '</div>', 'Find a backup', { danger: true });
    },
  };
  UI.overlays.rate = {
    type: 'modal', static: true,
    render(p) {
      const b = target(p);
      if (!b) return null;
      return UI.formModal('rate', 'Record the parent’s rating', '<div class="checks">' + [5, 4, 3, 2, 1].map((n) => '<label><input type="radio" name="stars" value="' + n + '"' + (n === 5 ? ' checked' : '') + '> ' + '★'.repeat(n) + '</label>').join('') + '</div>' +
        '<div class="field"><label for="rt-r">What did they say?</label><textarea id="rt-r" name="review" maxlength="300"></textarea></div>', 'Save rating');
    },
  };

  const afterBookingModal = (msg) => { UI.close(); if (msg) UI.toast(msg); };
  UI.form({
    checkin(form, fd) {
      const res = A.checkIn(UI.st.overlay.props.id, fd.get('code'), 'ops');
      if (res.error) return UI.formError(form, res.error);
      afterBookingModal(res.late > 5 ? 'Checked in · ' + res.late + ' min late' : 'Checked in on time');
    },
    complete(form, fd) {
      const res = A.complete(UI.st.overlay.props.id, { fed: !!fd.get('fed'), nap: !!fd.get('nap'), diaper: !!fd.get('diaper'), activities: fd.getAll('act'), note: String(fd.get('note') || '').trim().slice(0, 300) });
      if (res.error) return UI.formError(form, res.error);
      afterBookingModal('Visit completed · summary ready for the parent');
    },
    cancelBooking(form, fd) {
      const [by, reason] = String(fd.get('reason') || '').split('|');
      const res = A.cancel(UI.st.overlay.props.id, reason, by);
      if (res.error) return UI.formError(form, res.error);
      afterBookingModal('Booking cancelled');
    },
    drop(form, fd) {
      const id = UI.st.overlay.props.id;
      const res = A.drop(id, fd.get('reason'), 'ops');
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      if (UI.st.overlay && UI.st.overlay.kind === 'booking') { UI.st.overlay.props.mode = 'reassign'; UI.render(); }
      UI.toast('Flagged for backup · pick someone from the list', 'warn');
    },
    rate(form, fd) {
      const res = A.rate(UI.st.overlay.props.id, fd.get('stars'), fd.get('review'));
      if (res.error) return UI.formError(form, res.error);
      afterBookingModal('Rating saved');
    },
  });

  // ---------- new booking ----------
  function famOptions(sel) {
    const s = UI.S();
    const groups = E.liveAreas(s).map((a) => {
      const list = s.families.filter((f) => f.area === a.id).sort((x, y) => x.name.localeCompare(y.name));
      return '<optgroup label="' + esc(GEO.name(a.id)) + '">' + list.map((f) => '<option value="' + f.id + '"' + (f.id === sel ? ' selected' : '') + '>' + esc(f.name + ' · ' + f.children.map((c) => c.name).join(', ')) + '</option>').join('') + '</optgroup>';
    }).join('');
    return '<option value="">Choose a family…</option><option value="__new"' + (sel === '__new' ? ' selected' : '') + '>+ New family</option>' + groups;
  }
  function childChecks(famId, childIds) {
    const f = famId && famId !== '__new' ? E.family(UI.S(), famId) : null;
    if (!f) return '<span class="muted small">' + (famId === '__new' ? 'Add the child below.' : 'Pick a family first.') + '</span>';
    const now = UI.now();
    return f.children.map((c, i) => '<label><input type="checkbox" name="child" value="' + c.id + '"' + (!childIds || childIds.includes(c.id) || (!childIds.length && i === 0) ? ' checked' : '') + '> ' + esc(c.name) + ' <span class="muted">(' + esc(E.fmtAge(E.ageMonths(c.dob, now))) + ')</span></label>').join('');
  }
  function startOptions(dayOff, sel) {
    const now = UI.now();
    let html = '';
    for (let h = 7; h <= 19; h += 0.5) {
      const ts = U.atHour(U.addDays(U.startOfDay(now), dayOff), h);
      const past = ts < now + 30 * MIN;
      html += '<option value="' + h + '"' + (past ? ' disabled' : '') + (h === sel && !past ? ' selected' : '') + '>' + U.fmtHour(h) + (past ? ' (passed)' : '') + '</option>';
    }
    return html;
  }
  function defaultStart(dayOff) {
    const now = UI.now();
    for (let h = 7; h <= 19; h += 0.5) if (U.atHour(U.addDays(U.startOfDay(now), dayOff), h) >= now + 60 * MIN) return h;
    return 9;
  }
  UI.overlays.newBooking = {
    type: 'modal', static: true,
    render(p) {
      const s = UI.S(), now = UI.now(), S = s.settings;
      const late = U.hourOf(now) > 18.5;
      const day = p.day != null ? p.day : late ? 1 : 0;
      const startH = p.startH && U.atHour(U.addDays(U.startOfDay(now), day), p.startH) > now + 30 * MIN ? p.startH : defaultStart(day);
      const hours = p.hours || 3;
      const dayOpts = [0, 1, 2, 3, 4, 5, 6].map((i) => '<option value="' + i + '"' + (i === day ? ' selected' : '') + '>' + esc(U.fmtDay(U.addDays(U.startOfDay(now), i), now) + (i > 1 ? '' : ' · ' + U.fmtDate(U.addDays(U.startOfDay(now), i)))) + '</option>').join('');
      const body = '<div class="field"><label for="nb-fam">Family</label><select id="nb-fam" name="familyId" autofocus>' + famOptions(p.familyId) + '</select></div>' +
        '<div class="form-grid" data-newfam style="' + (p.familyId === '__new' ? '' : 'display:none') + '"><div class="field"><label for="nb-pn">Parent name</label><input id="nb-pn" name="parentName" type="text" maxlength="60"></div>' +
        '<div class="field"><label for="nb-ar">Cluster</label><select id="nb-ar" name="area">' + UI.areaOptions('hsr') + '</select></div><div class="field"><label for="nb-so">Society / building</label><input id="nb-so" name="society" type="text" maxlength="80"></div>' +
        '<div class="field"><label for="nb-cn">Child name</label><input id="nb-cn" name="childName" type="text" maxlength="40"></div><div class="field"><label for="nb-ca">Child age (months)</label><input id="nb-ca" name="childAge" type="number" min="0" max="144" value="24"></div></div>' +
        '<div class="field"><span class="lbl-t">Children</span><div class="checks" data-kids>' + childChecks(p.familyId, p.childIds) + '</div></div>' +
        '<div class="form-grid"><div class="field"><label for="nb-day">Day</label><select id="nb-day" name="day">' + dayOpts + '</select></div><div class="field"><label for="nb-st">Start</label><select id="nb-st" name="startH">' + startOptions(day, startH) + '</select></div></div>' +
        '<div class="field"><span class="lbl-t">Duration</span><div class="choice">' + [3, 6, 9].map((h) => '<label><input type="radio" name="hours" value="' + h + '"' + (h === hours ? ' checked' : '') + '><span class="c-t">' + h + ' hours</span><span class="c-s">from ' + U.inr(S.pricing[h]) + '</span></label>').join('') + '</div></div>' +
        '<div class="form-grid"><div class="field"><label for="nb-ch">Came in via</label><select id="nb-ch" name="channel"><option value="whatsapp">WhatsApp</option><option value="call">Phone call</option><option value="app">App</option></select></div><div class="field"><span class="lbl-t">Price</span><div class="strong" data-price style="padding-top:7px"></div></div></div>' +
        '<div class="field"><label for="nb-no">Notes for the caregiver</label><textarea id="nb-no" name="notes" maxlength="300" placeholder="Routines, allergies, pick-up details…"></textarea></div>';
      return UI.formModal('newBooking', 'New booking', body, 'Create booking', { live: 'newBooking', wide: true, sub: 'For requests that come in on WhatsApp or a call. Parent-app requests appear on their own.' });
    },
  };
  function priceFor(form) {
    const s = UI.S(), now = UI.now();
    const fd = new FormData(form);
    const hours = Number(fd.get('hours') || 3), day = Number(fd.get('day') || 0), h = Number(fd.get('startH'));
    const start = U.atHour(U.addDays(U.startOfDay(now), day), h);
    let kids = 1, care = 'toddler';
    const famId = fd.get('familyId');
    if (famId && famId !== '__new') {
      const f = E.family(s, famId), ids = fd.getAll('child');
      const list = f ? f.children.filter((c) => ids.includes(c.id)) : [];
      if (list.length) { kids = list.length; care = E.careTypeForChildren(list, start); }
    } else if (famId === '__new') care = E.careTypeFor(Number(fd.get('childAge') || 24));
    const urgent = E.isUrgent(now, start);
    const parts = E.priceParts(s.settings, hours, { urgent, careType: care, kids });
    return { total: parts.reduce((t, x) => t + x[1], 0), parts, start };
  }
  UI.live.newBooking = (form, t) => {
    if (t && t.name === 'familyId') {
      form.querySelector('[data-kids]').innerHTML = childChecks(t.value, []);
      form.querySelector('[data-newfam]').style.display = t.value === '__new' ? '' : 'none';
    }
    if (t && t.name === 'day') {
      const sel = form.querySelector('[name=startH]');
      const keep = Number(sel.value);
      sel.innerHTML = startOptions(Number(t.value), keep);
      if (sel.selectedIndex < 0 || sel.options[sel.selectedIndex].disabled) sel.value = String(defaultStart(Number(t.value)));
    }
    const p = priceFor(form);
    form.querySelector('[data-price]').textContent = U.inr(p.total) + (p.parts.length > 1 ? '  (' + p.parts.map((x) => x[0] + ' ' + U.inr(x[1])).join(' + ') + ')' : '');
  };
  UI.after.push(() => { const f = document.querySelector('form[data-form=newBooking]'); if (f && !f.dataset.init) { f.dataset.init = '1'; UI.live.newBooking(f, null); } });
  UI.form({
    newBooking(form, fd) {
      let famId = fd.get('familyId');
      if (!famId) return UI.formError(form, 'Choose a family');
      let childIds = fd.getAll('child');
      if (famId === '__new') {
        const r = A.createFamily({ name: fd.get('parentName'), area: fd.get('area'), society: fd.get('society'), childName: fd.get('childName'), childAgeMonths: fd.get('childAge') });
        if (r.error) return UI.formError(form, r.error);
        famId = r.f.id; childIds = [r.f.children[0].id];
      }
      const p = priceFor(form);
      const res = A.createBooking({ familyId: famId, childIds, start: p.start, hours: Number(fd.get('hours')), channel: fd.get('channel'), notes: fd.get('notes') });
      if (res.error) return UI.formError(form, res.error);
      UI.st.stack = [];
      UI.st.overlay = null;
      UI.open('booking', { id: res.b.id });
      UI.toast('Booking ' + res.b.id + ' created · pick a caregiver');
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
