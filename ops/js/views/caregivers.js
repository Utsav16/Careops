/* CareOps — Caregivers (roster + profile) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { DAY, HOUR } = U;

  UI.views.caregivers = {
    title: () => (UI.st.params[0] ? 'Caregiver profile' : 'Caregivers'),
    sub: () => (UI.st.params[0] ? '' : 'Verified, trained and rated — the supply engine behind every booking'),
    render(params, now) { return params[0] ? profile(params[0], now) : roster(now); },
  };

  function todayState(s, c, now) {
    if (c.status !== 'active') return ['Inactive', 'muted'];
    const lv = E.onLeave(s, c.id, U.startOfDay(now), U.addDays(U.startOfDay(now), 1));
    if (lv && lv.from <= now + 12 * HOUR) return ['On leave', 'serious'];
    const sh = c.shifts[new Date(now).getDay()];
    const mine = E.dayList(s, now).filter((b) => b.cgId === c.id && b.status !== 'cancelled');
    const live = mine.find((b) => b.status === 'checked_in');
    if (live) return ['On a visit', 'good'];
    if (mine.some((b) => b.status === 'en_route')) return ['On the way', 'violet'];
    if (!sh) return ['Day off', 'muted'];
    const left = mine.filter((b) => b.start > now).length;
    return left ? [U.plural(left, 'visit') + ' later', 'info'] : ['Free', 'muted'];
  }

  function roster(now) {
    const s = UI.S();
    const f = UI.f('caregivers', { q: '', area: 'all', skill: 'all', status: 'active', sort: 'rating' });
    const stats = E.cgStats(s, now);
    let list = s.caregivers.slice();
    if (f.status === 'active') list = list.filter((c) => c.status === 'active');
    if (f.status === 'leave') list = list.filter((c) => c.status === 'active' && E.onLeave(s, c.id, now - DAY, now + 7 * DAY));
    if (f.status === 'inactive') list = list.filter((c) => c.status !== 'active');
    if (f.area !== 'all') list = list.filter((c) => c.area === f.area);
    if (f.skill !== 'all') list = list.filter((c) => c.skills.includes(f.skill));
    if (f.q) { const q = f.q.toLowerCase(); list = list.filter((c) => c.name.toLowerCase().includes(q) || c.languages.join(' ').toLowerCase().includes(q)); }
    const adj = (c) => { const st = stats.get(c.id) || {}; return st.ratingN ? (st.ratingSum + 4.6 * 8) / (st.ratingN + 8) : 0; };
    const key = { rating: (c) => -adj(c), visits: (c) => -((stats.get(c.id) || {}).visits30 || 0), repeat: (c) => -((stats.get(c.id) || {}).repeatFamilies || 0), joined: (c) => -c.joinedAt, name: (c) => c.name }[f.sort];
    list.sort((a, b) => { const x = key(a), y = key(b); return typeof x === 'string' ? x.localeCompare(y) : x - y; });

    const active = s.caregivers.filter((c) => c.status === 'active');
    const rated = active.map((c) => stats.get(c.id)).filter((x) => x && x.rating);
    const working = active.filter((c) => { const st = todayState(s, c, now)[0]; return st !== 'Day off' && st !== 'On leave'; }).length;
    const tiles = '<div class="kpis k5">' + [
      UI.kpi({ label: 'Active caregivers', value: U.num(active.length), sub: U.plural(s.caregivers.length - active.length, 'former caregiver') }),
      UI.kpi({ label: 'Newborn-certified', value: U.num(active.filter((c) => c.skills.includes('newborn')).length), sub: 'Can take babies under 6 months' }),
      UI.kpi({ label: 'Average rating', value: rated.length ? (U.sum(rated, (x) => x.rating * x.ratingN) / U.sum(rated, (x) => x.ratingN)).toFixed(2) : '—', sub: 'Across ' + U.num(U.sum(rated, (x) => x.ratingN)) + ' parent ratings' }),
      UI.kpi({ label: 'Working today', value: U.num(working), sub: 'On shift and not on leave' }),
      UI.kpi({ label: 'Verified', value: '100%', sub: 'ID + police check + 48h training before the first visit' }),
    ].join('') + '</div>';
    const filters = '<div class="filters">' + UI.seg('caregivers.status', f.status, [{ v: 'active', label: 'Active' }, { v: 'leave', label: 'On leave this week' }, { v: 'inactive', label: 'Former' }, { v: 'all', label: 'All' }]) +
      '<input type="search" class="sm search-inline" id="b-cg-q" data-bind="caregivers.q" value="' + esc(f.q) + '" placeholder="Name or language" aria-label="Filter caregivers">' +
      '<select class="sm" style="width:160px" data-bind="caregivers.area" aria-label="Cluster">' + UI.areaOptions(f.area, true) + '</select>' +
      '<select class="sm" style="width:170px" data-bind="caregivers.skill" aria-label="Skill"><option value="all">Any skill</option>' + E.SKILLS.map((k) => '<option value="' + k.key + '"' + (f.skill === k.key ? ' selected' : '') + '>' + esc(k.label) + '</option>').join('') + '</select>' +
      '<span class="spacer"></span><label class="small muted" for="cg-sort">Sort</label><select id="cg-sort" class="sm" style="width:150px" data-bind="caregivers.sort">' + [['rating', 'Rating'], ['visits', 'Visits (30 days)'], ['repeat', 'Repeat families'], ['joined', 'Newest first'], ['name', 'Name']].map((o) => '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select><button class="btn primary" data-act="cg-add">' + UI.icon('plus', 15) + 'Add caregiver</button></div>';
    const rows = list.map((c) => {
      const st = stats.get(c.id) || {};
      const t = todayState(s, c, now);
      return '<tr class="click" tabindex="0" data-act="go" data-href="#/caregivers/' + c.id + '"><td><div class="who">' + UI.avatar(c) + '<div><div class="who-t">' + esc(c.name) + '</div><div class="who-s">' + esc(U.maskPhone(c.phone)) + ' · ' + c.experienceYears + ' yrs exp.</div></div></div></td>' +
        '<td>' + esc(GEO.name(c.area)) + '</td><td class="nowrap">' + UI.skills(c) + '</td><td class="small">' + esc(c.languages.join(', ')) + '</td><td>' + UI.rating(st.rating, st.ratingN) + '</td>' +
        '<td class="num">' + (st.visits30 || 0) + '</td><td class="num">' + (st.repeatFamilies || 0) + '</td><td class="num">' + E.weekHours(s, c.id, now) + 'h</td><td>' + UI.pill(t[0], t[1], { sm: true }) + '</td>' +
        '<td>' + verifiedBadges(c) + '</td><td>' + (c.userId ? UI.pill('Linked', 'good', { sm: true }) : '<span class="muted small">—</span>') + '</td></tr>';
    }).join('');
    return tiles + filters + UI.card({ flush: true, body: list.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Caregiver</th><th>Cluster</th><th>Skills</th><th>Languages</th><th>Rating</th><th class="num">Visits 30d</th><th class="num">Repeat families</th><th class="num">This week</th><th>Today</th><th>Verified</th><th>App</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : (s.caregivers.length ? UI.empty('No caregivers match these filters') : UI.empty('No caregivers yet. Add your team with “Add caregiver”, or hire through the pipeline.', 'users')) });
  }
  function verifiedBadges(c) {
    const v = c.verification || {};
    const item = (on, label) => '<span class="' + (on ? '' : 'off') + '">' + UI.icon(on ? 'check' : 'x', 13) + label + '</span>';
    return '<span class="vchk">' + item(!!v.idAt, 'ID') + item(!!v.policeAt, 'Police') + item((v.trainingHours || 0) >= 48, '48h') + '</span>';
  }

  function profile(id, now) {
    const s = UI.S(), c = E.cg(s, id);
    if (!c) return '<a class="back" href="#/caregivers">' + UI.icon('arrowL', 15) + 'All caregivers</a>' + UI.card({ body: UI.empty('Caregiver not found') });
    const st = E.cgStats(s, now).get(c.id) || { fam: new Map() };
    const t = todayState(s, c, now);
    const mine = E.cgBookings(s, c.id);
    const upcoming = mine.filter((b) => b.start > now - 3 * HOUR && b.status !== 'cancelled' && b.status !== 'completed' && b.start < now + 8 * DAY);
    const reviews = mine.filter((b) => b.rating && b.ratedAt).sort((a, b) => b.ratedAt - a.ratedAt).slice(0, 6);
    const month0 = new Date(now); month0.setDate(1); month0.setHours(0, 0, 0, 0);
    const monthDone = mine.filter((b) => b.status === 'completed' && b.start >= month0.getTime());
    const earned = U.sum(monthDone, (b) => b.payout || 0) + monthDone.filter((b) => b.rating === 5).length * s.settings.fiveStarBonus;
    const header = '<a class="back" href="#/caregivers">' + UI.icon('arrowL', 15) + 'All caregivers</a><div class="profile-h">' + UI.avatar(c, 'xl') +
      '<div class="grow"><div class="row wrap"><h2 style="font-size:22px">' + esc(c.name) + '</h2>' + UI.pill(t[0], t[1]) + (c.urgentOptIn ? UI.pill('Takes urgent jobs', 'info') : '') + '</div>' +
      '<div class="ink2" style="margin-top:4px">' + esc(GEO.name(c.area)) + ' · ' + esc(c.languages.join(', ')) + ' · ' + c.experienceYears + ' years experience · joined ' + esc(U.fmtDateShort(c.joinedAt)) + (c.phone ? ' · ' + esc(c.phone) : '') + (c.email ? ' · ' + esc(c.email) : '') + '</div>' +
      '<div class="row wrap" style="margin-top:8px">' + UI.skills(c) + ' <span class="muted small">' + esc(E.SKILLS.filter((k) => c.skills.includes(k.key)).map((k) => k.label).join(' · ')) + '</span></div></div>' +
      '<div class="row wrap"><button class="btn" data-act="cg-edit" data-id="' + c.id + '">' + UI.icon('edit', 14) + 'Edit details</button><button class="btn" data-act="call" data-cg="' + c.id + '">' + UI.icon('call', 14) + 'Call</button><button class="btn" data-act="cg-urgent" data-id="' + c.id + '">' + (c.urgentOptIn ? 'Stop urgent jobs' : 'Allow urgent jobs') + '</button><button class="btn" data-act="cg-leave" data-id="' + c.id + '">Add leave</button>' +
      (c.status === 'active' ? '<button class="btn danger" data-act="cg-deactivate" data-id="' + c.id + '">Deactivate</button>' : '<button class="btn" data-act="cg-activate" data-id="' + c.id + '">Reactivate</button>') + '</div></div>';
    const tiles = '<div class="kpis">' + [
      UI.kpi({ label: 'Visits completed', value: U.num(st.visits || 0), sub: (st.visits30 || 0) + ' in the last 30 days' }),
      UI.kpi({ label: 'Rating', value: st.rating ? st.rating.toFixed(2) : '—', sub: st.ratingN ? U.plural(st.ratingN, 'rating') + ' · ' + U.pct(st.five / st.ratingN) + ' five-star' : 'No ratings yet' }),
      UI.kpi({ label: 'On-time arrivals', value: U.pct(st.onTime), sub: 'Checked in ≤5 min after start' }),
      UI.kpi({ label: 'Families served', value: U.num(st.families || 0), sub: (st.repeatFamilies || 0) + ' came back for her' }),
      UI.kpi({ label: 'Hours this week', value: E.weekHours(s, c.id, now) + 'h', sub: 'Cap ' + s.settings.maxHoursPerDay + 'h per day' }),
      UI.kpi({ label: 'Earned this month', value: U.inrCompact(earned), sub: 'Incl. 5★ bonus · ' + U.inr(s.settings.payoutPerHour) + '/hour' }),
    ].join('') + '</div>';
    const upRows = upcoming.length ? '<div class="list">' + upcoming.map((b) => {
      const L = E.live(s, b, now);
      return '<button class="li" data-act="open-booking" data-id="' + b.id + '"><div class="li-time">' + esc(U.fmtDay(b.start, now)) + '<span>' + esc(UI.range(b.start, b.end)) + '</span></div><div class="li-main"><div class="li-t">' + esc(UI.famShort(b.familyId)) + ' · ' + esc(E.childLabel(s, b)) + '</div><div class="li-s">' + esc(GEO.name(b.area)) + '</div></div><div class="li-r">' + UI.statusPill(L, true) + '</div></button>';
    }).join('') + '</div>' : UI.empty('No upcoming visits');
    const revRows = reviews.length ? '<div class="list">' + reviews.map((b) => '<div class="li"><div class="li-main"><div class="li-t">' + UI.stars(b.rating) + ' <span class="muted small">' + esc(UI.famShort(b.familyId) + ' · ' + U.fmtDateShort(b.start)) + '</span></div><div class="li-s" style="white-space:normal">' + esc(b.review || 'No comment') + '</div></div></div>').join('') + '</div>' : UI.empty('No reviews yet');
    const famRows = [...st.fam.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const trusted = famRows.length ? '<div class="list">' + famRows.map(([fid, n]) => { const f = E.family(s, fid); return '<a class="li" href="#/families/' + fid + '">' + UI.avatar(f, 'sm', 'fam') + '<div class="li-main"><div class="li-t">' + esc(f.name) + '</div><div class="li-s">' + esc(f.children.map((k) => k.name).join(', ') + ' · ' + GEO.name(f.area)) + '</div></div><div class="li-r"><b>' + n + '×</b></div></a>'; }).join('') + '</div>' : UI.empty('No completed visits yet');
    const shiftRows = U.WD_LONG.map((d, wd) => {
      const sh = c.shifts[wd];
      const sel = (name, v, lo, hi) => '<select class="sm" name="' + name + wd + '"' + (sh ? '' : ' disabled') + '>' + Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((h) => '<option value="' + h + '"' + (v === h ? ' selected' : '') + '>' + U.fmtHour(h) + '</option>').join('') + '</select>';
      return '<div class="week-grid"><span class="strong">' + d + '</span>' + sel('from', sh ? sh[0] : 8, 6, 19) + sel('to', sh ? sh[1] : 20, 9, 22) + '<label class="switch small"><input type="checkbox" name="on' + wd + '"' + (sh ? ' checked' : '') + ' data-change="shift-toggle"> On</label></div>';
    }).join('');
    const leaves = s.leaves.filter((l) => l.cgId === c.id && l.to > now - 30 * DAY).sort((a, b) => a.from - b.from);
    const leaveRows = leaves.length ? leaves.map((l) => '<div class="li"><div class="li-main"><div class="li-t">' + esc(l.reason) + '</div><div class="li-s">' + esc(U.fmtWhen(l.from, now) + ' → ' + U.fmtDate(l.to - 1)) + '</div></div>' + (l.to > now ? '<button class="btn xs ghost" data-act="cg-leave-remove" data-id="' + l.id + '">Remove</button>' : '<span class="muted small">Past</span>') + '</div>').join('') : '<div class="muted small" style="padding:4px 0">No leave in the last 30 days.</div>';
    const v = c.verification || {};
    const hrs = v.trainingHours || 0;
    const verify = '<dl class="kv"><dt>ID & documents</dt><dd>' + (v.idAt ? UI.icon('check', 14) + ' Verified ' + esc(U.fmtDateShort(v.idAt)) : '<span class="muted">Not recorded</span>') + '</dd><dt>Police verification</dt><dd>' + (v.policeAt ? UI.icon('check', 14) + ' Cleared ' + esc(U.fmtDateShort(v.policeAt)) : '<span class="muted">Not recorded</span>') + '</dd><dt>Training</dt><dd>' + hrs + ' / 48 hours<div class="progress" style="margin-top:4px;max-width:220px"><i style="width:' + (hrs / 48) * 100 + '%"></i></div></dd>' +
      '<dt>Modules</dt><dd class="small ink2">' + esc(E.MODULES.map((m) => m.label).join(' · ')) + '</dd></dl>';
    return header + tiles + '<div class="g-2"><div class="stack">' + UI.card({ title: 'Upcoming visits', sub: 'Next 7 days', flush: true, body: upRows }) + UI.card({ title: 'What parents say', flush: true, body: revRows }) + UI.card({ title: 'Families who trust her', sub: 'Completed visits per family', flush: true, body: trusted }) + '</div>' +
      '<div class="stack">' + UI.card({ title: 'Weekly availability', sub: 'Matching only offers visits inside these hours', body: '<form data-form="shifts" data-id="' + c.id + '" class="stack tight">' + shiftRows + '<div class="row" style="margin-top:6px"><button class="btn primary sm" type="submit">Save availability</button></div></form>' }) +
      appCard(c) + UI.card({ title: 'Verification & training', body: verify, foot: '<button class="btn sm" data-act="cg-edit" data-id="' + c.id + '">Update</button>' }) + UI.card({ title: 'Leave', body: leaveRows }) + '</div></div>';
  }
  function appCard(c) {
    const team = Store.team;
    const invite = team && team.invites.find((i) => i.kind === 'caregiver' && i.targetId === c.id);
    let body, foot;
    if (c.userId) {
      body = '<div class="row">' + UI.pill('Using the caregiver app', 'good', { icon: 'check' }) + '</div><p class="muted small" style="margin-top:8px">Her visits, check-ins and messages flow in automatically.</p>';
      foot = '<button class="btn sm ghost danger" data-act="cg-unlink" data-id="' + c.id + '">Unlink account</button>';
    } else {
      body = '<p class="ink2">Not signed in yet. Create an invite code and send it to ' + esc(U.firstName(c.name)) + '. She signs up in the caregiver app and enters the code.</p>' +
        (invite ? '<div class="row" style="margin-top:8px"><span class="code" style="font-size:15px">' + esc(invite.code) + '</span><span class="muted small">expires ' + esc(U.fmtDate(invite.expiresAt)) + '</span></div>' : '');
      foot = '<button class="btn sm primary" data-act="cg-invite" data-id="' + c.id + '">' + UI.icon('phone', 14) + (invite ? 'New invite code' : 'Create invite code') + '</button>' +
        (invite ? '<button class="btn sm" data-act="copy" data-label="Message copied" data-text="' + esc(cgInviteMessage(c, invite.code)) + '">' + UI.icon('copy', 13) + 'Copy message</button>' : '');
    }
    return UI.card({ title: 'Caregiver app', body, foot });
  }

  const LANGS = ['Kannada', 'Hindi', 'English', 'Telugu', 'Tamil', 'Malayalam', 'Bengali', 'Odia', 'Marathi', 'Urdu'];
  const cgInviteMessage = (c, code) => 'Namaste ' + U.firstName(c.name) + ' 🙏 Please install the ' + ((UI.S().settings || {}).brandName || 'CareOps') + ' caregiver app: ' + UI.appUrl('caregiver') + ' — create an account with your email, then enter this code: ' + code + ' (valid 7 days).';
  const dateVal = (ms) => (ms ? U.dayKey(ms) : '');
  UI.overlays.cgEdit = {
    type: 'modal', static: true,
    render(p) {
      const s = UI.S(), c = p.id ? E.cg(s, p.id) : null;
      const v = (c && c.verification) || {};
      const areas = s.areas.map((a) => '<option value="' + esc(a.id) + '"' + ((c ? c.area : (E.liveAreas(s)[0] || {}).id) === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');
      const skills = E.SKILLS.map((k) => '<label><input type="checkbox" name="skill" value="' + k.key + '"' + ((c ? c.skills : ['infant', 'toddler', 'school']).includes(k.key) ? ' checked' : '') + '> ' + esc(k.label) + '</label>').join('');
      const langs = LANGS.map((l) => '<label><input type="checkbox" name="lang" value="' + l + '"' + (c && c.languages.includes(l) ? ' checked' : '') + '> ' + l + '</label>').join('');
      const shift = c ? '' : '<div class="field"><label for="ce-shift">Usual shift</label><select id="ce-shift" name="shiftType"><option value="full">Full day · 8 AM–8 PM</option><option value="morning">Mornings · 7 AM–4 PM</option><option value="evening">Afternoons & evenings · 12–10 PM</option><option value="flex">Flexible · 9 AM–7 PM</option></select></div>';
      const body = '<div class="form-grid"><div class="field"><label for="ce-name">Full name</label><input id="ce-name" name="name" type="text" maxlength="80" value="' + esc(c ? c.name : '') + '" autofocus></div>' +
        '<div class="field"><label for="ce-area">Home cluster</label><select id="ce-area" name="area">' + areas + '</select></div>' +
        '<div class="field"><label for="ce-phone">Phone</label><input id="ce-phone" name="phone" type="tel" maxlength="20" value="' + esc(c ? c.phone : '') + '" placeholder="+91"></div>' +
        '<div class="field"><label for="ce-email">Email (optional)</label><input id="ce-email" name="email" type="email" maxlength="120" value="' + esc(c ? c.email : '') + '"></div>' +
        '<div class="field"><label for="ce-exp">Years of experience</label><input id="ce-exp" name="experienceYears" type="number" min="0" max="60" value="' + (c ? c.experienceYears : 0) + '"></div>' +
        '<div class="field"><label for="ce-age">Age (optional)</label><input id="ce-age" name="age" type="number" min="16" max="90" value="' + (c && c.age ? c.age : '') + '"></div>' + shift + '</div>' +
        '<div class="field"><span class="lbl-t">Trained for</span><div class="checks">' + skills + '</div></div>' +
        '<div class="field"><span class="lbl-t">Languages</span><div class="checks">' + langs + '</div></div>' +
        '<div class="form-grid"><div class="field"><label for="ce-id">ID verified on</label><input id="ce-id" name="idAt" type="date" value="' + dateVal(v.idAt) + '"></div>' +
        '<div class="field"><label for="ce-pol">Police verification cleared on</label><input id="ce-pol" name="policeAt" type="date" value="' + dateVal(v.policeAt) + '"></div>' +
        '<div class="field"><label for="ce-hrs">Training hours completed</label><input id="ce-hrs" name="trainingHours" type="number" min="0" max="48" value="' + (v.trainingHours || 0) + '"></div></div>' +
        '<div class="field"><label for="ce-notes">Notes</label><textarea id="ce-notes" name="notes" maxlength="500">' + esc(c ? c.notes : '') + '</textarea></div>';
      return UI.formModal('cgEdit', c ? 'Edit ' + esc(c.name) : 'Add a caregiver', body, c ? 'Save changes' : 'Add caregiver', { wide: true });
    },
  };
  UI.form({
    cgEdit(form, fd) {
      const id = UI.st.overlay.props.id;
      const day = (k) => { const v = fd.get(k); return v ? U.fromDayKey(String(v)) : null; };
      const o = {
        name: fd.get('name'), area: fd.get('area'), phone: fd.get('phone'), email: fd.get('email'), experienceYears: fd.get('experienceYears'), age: fd.get('age'),
        skills: fd.getAll('skill'), languages: fd.getAll('lang'), notes: fd.get('notes'), shiftType: fd.get('shiftType'),
        verification: { idAt: day('idAt'), policeAt: day('policeAt'), trainingHours: fd.get('trainingHours') },
      };
      const res = id ? A.updateCaregiver(id, o) : A.addCaregiver(o);
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      if (id) UI.toast('Saved');
      else { UI.toast(res.cg.name + ' added'); G.location.hash = '#/caregivers/' + res.cg.id; }
    },
  });

  UI.act({
    'cg-add'() { UI.open('cgEdit', {}); },
    'cg-edit'(el) { UI.open('cgEdit', { id: el.dataset.id }); },
    async 'cg-invite'(el) {
      const c = E.cg(UI.S(), el.dataset.id);
      try {
        const inv = await SN.backend.rpc('create_invite', { p_kind: 'caregiver', p_target_id: c.id, p_role: 'ops' });
        await SN.sync.loadTeam();
        UI.open('inviteCode', { code: inv.code, expiresAt: inv.expiresAt, title: 'Caregiver app invite', who: c.name, message: cgInviteMessage(c, inv.code) });
      } catch (e) { UI.toast(e.message, 'error'); }
    },
    'cg-unlink'(el) {
      UI.confirm('Unlink this caregiver’s app account?', 'She will be signed out of her visits. Use this if she changed phones or the wrong account was linked. You can send a new invite code afterwards.', 'Unlink', async () => {
        try { await SN.backend.rpc('unlink_app_account', { p_kind: 'caregiver', p_target_id: el.dataset.id }); await SN.sync.poll(); await SN.sync.loadTeam(); UI.render(); UI.toast('Unlinked'); } catch (e) { UI.toast(e.message, 'error'); }
      }, true);
    },
    'shift-toggle'(el) {
      const wd = el.name.replace('on', '');
      const form = el.closest('form');
      form.querySelector('[name=from' + wd + ']').disabled = !el.checked;
      form.querySelector('[name=to' + wd + ']').disabled = !el.checked;
    },
    'cg-urgent'(el) { const r = A.toggleUrgentOptIn(el.dataset.id); UI.result(r, r.on ? 'Will be offered urgent same-day jobs' : 'Removed from urgent jobs'); },
    'cg-leave'(el) { UI.open('leave', { id: el.dataset.id }); },
    'cg-leave-remove'(el) { UI.result(A.removeLeave(el.dataset.id), 'Leave removed'); },
    'cg-deactivate'(el) {
      const c = E.cg(UI.S(), el.dataset.id);
      UI.confirm('Deactivate ' + c.name + '?', 'She will stop receiving visits. Her history and ratings stay on record.', 'Deactivate', () => UI.result(A.setCaregiverStatus(c.id, 'inactive'), c.name + ' deactivated'), true);
    },
    'cg-activate'(el) { UI.result(A.setCaregiverStatus(el.dataset.id, 'active'), 'Reactivated'); },
  });
  UI.form({
    shifts(form, fd) {
      const id = form.dataset.id;
      for (let wd = 0; wd < 7; wd++) {
        const on = !!fd.get('on' + wd);
        const r = on ? A.setShift(id, wd, fd.get('from' + wd), fd.get('to' + wd)) : A.setShift(id, wd, null);
        if (r.error) return UI.toast(U.WD_LONG[wd] + ': ' + r.error, 'error');
      }
      UI.toast('Availability saved');
    },
    leave(form, fd) {
      const id = UI.st.overlay.props.id;
      const from = U.fromDayKey(String(fd.get('from') || ''));
      const to = U.addDays(U.fromDayKey(String(fd.get('to') || '')), 1);
      if (!isFinite(from) || !isFinite(to)) return UI.formError(form, 'Pick both dates');
      const res = A.addLeave(id, Math.max(from, UI.now()), to, fd.get('reason'));
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      UI.toast(res.affected ? 'Leave added · ' + U.plural(res.affected, 'visit') + ' moved to Needs caregiver' : 'Leave added · no visits affected', res.affected ? 'warn' : 'ok', res.affected ? { action: { label: 'Open dispatch', fn: () => { location.hash = '#/dispatch'; } } } : null);
    },
  });
  UI.overlays.leave = {
    type: 'modal', static: true,
    render(p) {
      const c = E.cg(UI.S(), p.id);
      if (!c) return null;
      const today = U.dayKey(UI.now());
      return UI.formModal('leave', 'Add leave for ' + esc(U.firstName(c.name)), '<div class="form-grid"><div class="field"><label for="lv-f">From</label><input id="lv-f" type="date" name="from" value="' + today + '" min="' + today + '"></div><div class="field"><label for="lv-t">To (inclusive)</label><input id="lv-t" type="date" name="to" value="' + today + '" min="' + today + '"></div>' +
        '<div class="field full"><label for="lv-r">Reason</label><select id="lv-r" name="reason"><option>Unwell</option><option>Family function</option><option>Festival — native place</option><option>Village visit</option><option>Personal</option></select></div></div>' +
        '<p class="muted small">Any visits in this window go back to Needs caregiver, flagged for backup.</p>', 'Add leave');
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
