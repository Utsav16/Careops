/* CareOps — Families (customers) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { DAY } = U;

  UI.views.families = {
    title: () => (UI.st.params[0] ? 'Family' : 'Families'),
    sub: () => (UI.st.params[0] ? '' : 'Who books, who comes back, and who is quietly drifting away'),
    render(params, now) { return params[0] ? profile(params[0], now) : list(now); },
  };

  function list(now) {
    const s = UI.S();
    const f = UI.f('families', { q: '', area: 'all', status: 'all', sort: 'recent' });
    const fs = E.familyStats(s, now);
    const rb = E.rebook(s, now);
    let rows = s.families.slice();
    const counts = U.countBy(rows, (x) => fs.get(x.id).status);
    if (f.status !== 'all') rows = rows.filter((x) => fs.get(x.id).status === f.status);
    if (f.area !== 'all') rows = rows.filter((x) => x.area === f.area);
    if (f.q) { const q = f.q.toLowerCase(); rows = rows.filter((x) => x.name.toLowerCase().includes(q) || x.partner.toLowerCase().includes(q) || x.society.toLowerCase().includes(q) || x.children.some((c) => c.name.toLowerCase().includes(q))); }
    const sorters = { recent: (x) => -(fs.get(x.id).last || 0), bookings: (x) => -fs.get(x.id).total, ltv: (x) => -fs.get(x.id).ltv, name: (x) => x.name };
    rows.sort((a, b) => { const x = sorters[f.sort](a), y = sorters[f.sort](b); return typeof x === 'string' ? x.localeCompare(y) : x - y; });
    const atRisk = s.families.filter((x) => fs.get(x.id).status === 'at_risk' && !(x.contactedAt > now - 14 * DAY));
    const total = rows.length;
    const shown = rows.slice(0, UI.st.open['fam-all'] ? rows.length : 80);
    const tiles = '<div class="kpis k4">' + [
      UI.kpi({ label: 'Families served', value: U.num(s.families.filter((x) => fs.get(x.id).total > 0).length), sub: U.num(s.bookings.filter((b) => b.status === 'completed').length) + ' visits completed' }),
      UI.kpi({ label: 'Active families', value: U.num(counts.get('active') || 0), sub: 'Booked in the last 30 days, or booked ahead' }),
      UI.kpi({ label: 'Rebook rate', value: U.pct(rb.rate), sub: U.pct(rb.newFaceRate) + ' rebook even after meeting a new caregiver' }),
      UI.kpi({ label: 'At risk', value: U.num(counts.get('at_risk') || 0), sub: 'No booking in 30–60 days', alarm: false }),
    ].join('') + '</div>';
    const filters = '<div class="filters">' + UI.seg('families.status', f.status, [{ v: 'all', label: 'All' }, { v: 'active', label: 'Active', n: counts.get('active') || 0 }, { v: 'new', label: 'New', n: counts.get('new') || 0 }, { v: 'at_risk', label: 'At risk', n: counts.get('at_risk') || 0 }, { v: 'lapsed', label: 'Lapsed', n: counts.get('lapsed') || 0 }]) +
      '<input type="search" class="sm search-inline" id="b-fam-q" data-bind="families.q" value="' + esc(f.q) + '" placeholder="Parent, child or society" aria-label="Filter families">' +
      '<select class="sm" style="width:160px" data-bind="families.area" aria-label="Cluster">' + UI.areaOptions(f.area, true) + '</select>' +
      '<select class="sm" style="width:150px" data-bind="families.sort" aria-label="Sort">' + [['recent', 'Most recent'], ['bookings', 'Most bookings'], ['ltv', 'Lifetime value'], ['name', 'Name']].map((o) => '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' +
      '<span class="spacer"></span><button class="btn" data-act="winback"' + (atRisk.length ? '' : ' disabled') + '>' + UI.icon('heart', 14) + 'Win back ' + atRisk.length + ' at-risk</button><button class="btn primary" data-act="fam-add">' + UI.icon('plus', 15) + 'Add family</button></div>';
    const body = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Family</th><th>Children</th><th>Cluster</th><th class="num">Visits</th><th>Last visit</th><th>Usual caregiver</th><th>Rating given</th><th class="num">Lifetime value</th><th>Status</th></tr></thead><tbody>' +
      shown.map((x) => {
        const st = fs.get(x.id), fav = st.favCg && E.cg(s, st.favCg), stl = E.FAMILY_STATUS[st.status];
        return '<tr class="click" tabindex="0" data-act="go" data-href="#/families/' + x.id + '"><td><div class="who">' + UI.avatar(x, 'sm', 'fam') + '<div><div class="who-t">' + esc(x.name) + '</div><div class="who-s">' + esc(x.society) + '</div></div></div></td>' +
          '<td class="small">' + esc(x.children.map((c) => c.name + ' (' + E.fmtAge(E.ageMonths(c.dob, now)) + ')').join(', ')) + '</td><td>' + esc(GEO.short(x.area)) + '</td><td class="num">' + st.total + (st.upcoming ? ' <span class="muted">+' + st.upcoming + '</span>' : '') + '</td>' +
          '<td class="small nowrap">' + (st.last ? esc(U.daysBetween(st.last, now) === 0 ? 'Today' : U.fmtRel(st.last, now)) : '—') + '</td><td class="small">' + (fav ? esc(U.shortName(fav.name)) + ' <span class="muted">' + st.favN + '×</span>' : '—') + '</td><td>' + (st.rating ? UI.stars(st.rating) : '<span class="muted">—</span>') + '</td>' +
          '<td class="num">' + U.inr(st.ltv) + '</td><td>' + UI.pill(stl[0], stl[1], { sm: true }) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + (total > shown.length ? '<div class="card-f"><span class="muted small">Showing ' + shown.length + ' of ' + total + '</span><button class="btn sm" data-act="toggle" data-k="fam-all">Show all</button></div>' : '');
    return tiles + filters + UI.card({ flush: true, body: total ? body : s.families.length ? UI.empty('No families match') : UI.empty('No families yet. Share the parent app, or add families who book on WhatsApp with “Add family”.', 'heart') });
  }

  function profile(id, now) {
    const s = UI.S(), f = E.family(s, id);
    if (!f) return '<a class="back" href="#/families">' + UI.icon('arrowL', 15) + 'All families</a>' + UI.card({ body: UI.empty('Family not found') });
    const st = E.familyStats(s, now).get(f.id);
    const stl = E.FAMILY_STATUS[st.status];
    const bookings = E.familyBookings(s, f.id).slice().reverse();
    const upcoming = bookings.filter((b) => b.start > now && b.status !== 'cancelled' && b.status !== 'completed').reverse();
    const past = bookings.filter((b) => !(b.start > now && b.status !== 'cancelled' && b.status !== 'completed')).slice(0, 12);
    const tickets = s.tickets.filter((t) => t.familyId === f.id).sort((a, b) => b.createdAt - a.createdAt);
    const header = '<a class="back" href="#/families">' + UI.icon('arrowL', 15) + 'All families</a><div class="profile-h">' + UI.avatar(f, 'xl', 'fam') + '<div class="grow"><div class="row wrap"><h2 style="font-size:22px">' + esc(f.name) + '</h2>' + UI.pill(stl[0], stl[1]) + '</div>' +
      '<div class="ink2" style="margin-top:4px">' + (f.partner ? esc('with ' + f.partner + ' · ') : '') + esc(f.address) + '</div><div class="muted small" style="margin-top:4px">' + esc('Joined ' + U.fmtDateShort(f.joinedAt) + (f.source ? ' via ' + f.source : '') + ' · prefers ' + f.language + (f.phone ? ' · ' + f.phone : '') + (f.email ? ' · ' + f.email : '')) + '</div></div>' +
      '<div class="row wrap"><button class="btn" data-act="fam-edit" data-id="' + f.id + '">' + UI.icon('edit', 14) + 'Edit details</button><button class="btn" data-act="call" data-fam="' + f.id + '">' + UI.icon('call', 14) + 'Call</button><button class="btn primary" data-act="fam-book" data-id="' + f.id + '">' + UI.icon('plus', 14) + 'New booking</button></div></div>';
    const tiles = '<div class="kpis k4">' + [
      UI.kpi({ label: 'Visits', value: U.num(st.total), sub: st.upcoming ? st.upcoming + ' upcoming' : 'None upcoming' }),
      UI.kpi({ label: 'Lifetime value', value: U.inrCompact(st.ltv), sub: 'Completed visits' }),
      UI.kpi({ label: 'Average rating given', value: st.rating ? st.rating.toFixed(1) : '—', sub: 'Across their visits' }),
      UI.kpi({ label: 'Last visit', value: st.last ? esc(U.fmtDateShort(st.last)) : '—', sub: st.last ? U.fmtRel(st.last, now) : '' }),
    ].join('') + '</div>';
    const kids = '<div class="list">' + f.children.map((c) => { const m = E.ageMonths(c.dob, now); return '<div class="li">' + UI.icon('smile', 18) + '<div class="li-main"><div class="li-t">' + esc(c.name) + '</div><div class="li-s">' + esc(E.fmtAge(m) + ' · born ' + U.fmtDateShort(c.dob) + ' · ' + E.CARE[E.careTypeFor(m)].label) + '</div></div><button class="btn xs ghost" data-act="child-edit" data-id="' + f.id + '" data-child="' + esc(c.id) + '">Edit</button>' + (f.children.length > 1 ? '<button class="btn xs ghost danger" data-act="child-remove" data-id="' + f.id + '" data-child="' + esc(c.id) + '">Remove</button>' : '') + '</div>'; }).join('') + '</div>';
    const cgRows = [...st.cgCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([cid, n]) => {
      const c = E.cg(s, cid);
      if (!c) return '';
      const fav = f.preferredCgIds.includes(cid), blk = f.blockedCgIds.includes(cid);
      return '<div class="li">' + UI.avatar(c, 'sm') + '<div class="li-main"><div class="li-t"><a href="#/caregivers/' + c.id + '">' + esc(c.name) + '</a></div><div class="li-s">' + U.plural(n, 'visit') + '</div></div><button class="btn xs' + (fav ? ' primary' : '') + '" data-act="fam-fav" data-id="' + f.id + '" data-cg="' + cid + '">' + UI.icon('heart', 12) + (fav ? 'Favourite' : 'Make favourite') + '</button><button class="btn xs ghost' + (blk ? ' danger' : '') + '" data-act="fam-block" data-id="' + f.id + '" data-cg="' + cid + '">' + (blk ? 'Blocked' : 'Don’t send') + '</button></div>';
    }).join('');
    const bRow = (b) => '<button class="li" data-act="open-booking" data-id="' + b.id + '"><div class="li-time">' + esc(U.fmtDateShort(b.start)) + '<span>' + esc(UI.range(b.start, b.end)) + '</span></div><div class="li-main"><div class="li-t">' + esc(UI.cgShort(b.cgId)) + ' · ' + esc(E.CARE[b.careType].short) + '</div><div class="li-s">' + esc(b.review || (b.notes ? '“' + b.notes + '”' : b.id)) + '</div></div><div class="li-r">' + (b.rating ? UI.stars(b.rating) : '') + UI.statusPill(E.live(s, b, now), true) + '</div></button>';
    const notes = '<form data-form="famNotes" data-id="' + f.id + '" class="stack tight"><textarea name="notes" maxlength="500" id="fam-notes-' + f.id + '" placeholder="Routines, allergies, house rules">' + esc(f.notes) + '</textarea><div><button class="btn sm primary" type="submit">Save notes</button> <span class="muted small">Shown to every caregiver before the visit.</span></div></form>';
    const tk = tickets.length ? '<div class="list">' + tickets.map((t) => '<button class="li" data-act="open-ticket" data-id="' + t.id + '"><div class="li-main"><div class="li-t">' + esc(t.subject) + '</div><div class="li-s">' + esc(U.fmtWhen(t.createdAt, now) + ' · ' + E.CHANNELS[t.channel]) + '</div></div>' + UI.pill(t.status, t.status === 'resolved' ? 'muted' : 'info', { sm: true }) + '</button>').join('') + '</div>' : UI.empty('No conversations');
    return header + tiles + '<div class="g-2"><div class="stack">' + UI.card({ title: 'Upcoming', flush: true, body: upcoming.length ? '<div class="list">' + upcoming.map(bRow).join('') + '</div>' : UI.empty('Nothing booked') }) + UI.card({ title: 'Recent visits', flush: true, body: past.length ? '<div class="list">' + past.map(bRow).join('') + '</div>' : UI.empty('No visits yet') }) + '</div>' +
      '<div class="stack">' + appCard(f) + UI.card({ title: 'Children', flush: true, body: kids, foot: f.children.length < 8 ? '<button class="btn sm" data-act="child-edit" data-id="' + f.id + '">' + UI.icon('plus', 13) + 'Add child</button>' : '' }) + UI.card({ title: 'Caregivers who have visited', sub: 'Favourites are matched first; blocked caregivers are never suggested', flush: true, body: cgRows || UI.empty('No completed visits yet') }) + UI.card({ title: 'Family notes', body: notes }) + UI.card({ title: 'Conversations', flush: true, body: tk }) + '</div></div>';
  }

  const famInviteMessage = (f, code) => 'Hi ' + U.firstName(f.name) + '! You can now book and track visits in the ' + ((UI.S().settings || {}).brandName || 'CareOps') + ' app: ' + UI.appUrl('parent') + ' — create an account, then enter this code to see your bookings: ' + code + ' (valid 7 days).';
  function appCard(f) {
    const team = SN.store.team;
    const invite = team && team.invites.find((i) => i.kind === 'family' && i.targetId === f.id);
    if (f.userId) return UI.card({ title: 'Parent app', body: '<div class="row">' + UI.pill('Using the parent app', 'good', { icon: 'check' }) + '</div>', foot: '<button class="btn sm ghost danger" data-act="fam-unlink" data-id="' + f.id + '">Unlink account</button>' });
    return UI.card({ title: 'Parent app', body: '<p class="ink2">This family books through you. Invite them to the parent app so they can book, track visits and see the visit code themselves.</p>' + (invite ? '<div class="row" style="margin-top:8px"><span class="code" style="font-size:15px">' + esc(invite.code) + '</span><span class="muted small">expires ' + esc(U.fmtDate(invite.expiresAt)) + '</span></div>' : ''),
      foot: '<button class="btn sm primary" data-act="fam-invite" data-id="' + f.id + '">' + (invite ? 'New invite code' : 'Create invite code') + '</button>' + (invite ? '<button class="btn sm" data-act="copy" data-label="Message copied" data-text="' + esc(famInviteMessage(f, invite.code)) + '">' + UI.icon('copy', 13) + 'Copy message</button>' : '') });
  }
  const LANGS = ['English', 'Hindi', 'Kannada', 'Telugu', 'Tamil', 'Malayalam', 'Bengali', 'Marathi'];
  UI.overlays.famEdit = {
    type: 'modal', static: true,
    render(p) {
      const s = UI.S(), f = p.id ? E.family(s, p.id) : null;
      const areas = s.areas.filter((a) => a.status === 'live' || (f && f.area === a.id)).map((a) => '<option value="' + esc(a.id) + '"' + (f && f.area === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('');
      const field = (name, label, val, attrs) => '<div class="field"><label for="fe-' + name + '">' + esc(label) + '</label><input id="fe-' + name + '" name="' + name + '" value="' + esc(val || '') + '" ' + (attrs || 'type="text"') + '></div>';
      let body = '<div class="form-grid">' + field('name', 'Parent name', f && f.name, 'type="text" maxlength="80" autofocus') + field('partner', 'Partner (optional)', f && f.partner, 'type="text" maxlength="80"') +
        field('phone', 'Phone', f && f.phone, 'type="tel" maxlength="20" placeholder="+91"') + field('email', 'Email (optional)', f && f.email, 'type="email" maxlength="120"') +
        '<div class="field"><label for="fe-area">Cluster</label><select id="fe-area" name="area">' + (areas || '<option value="">Add a live area in Settings first</option>') + '</select></div>' +
        field('society', 'Society / building', f && f.society, 'type="text" maxlength="80"') +
        '<div class="field full"><label for="fe-address">Full address</label><input id="fe-address" name="address" type="text" maxlength="240" value="' + esc(f ? f.address : '') + '" placeholder="Tower, flat, landmark"></div>' +
        '<div class="field"><label for="fe-lang">Preferred language</label><select id="fe-lang" name="language">' + LANGS.map((l) => '<option' + ((f ? f.language : 'English') === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
        field('source', 'How they found you', f ? f.source : 'WhatsApp', 'type="text" maxlength="60"') + '</div>';
      if (!f) body += '<div class="form-grid"><div class="field"><label for="fe-child">First child’s name</label><input id="fe-child" name="childName" type="text" maxlength="40"></div><div class="field"><label for="fe-dob">Date of birth</label><input id="fe-dob" name="childDob" type="date" max="' + U.dayKey(Date.now()) + '"></div></div>';
      body += '<div class="field"><label for="fe-notes">Notes for caregivers</label><textarea id="fe-notes" name="notes" maxlength="500" placeholder="Routines, allergies, house rules">' + esc(f ? f.notes : '') + '</textarea></div>';
      return UI.formModal('famEdit', f ? 'Edit ' + esc(f.name) : 'Add a family', body, f ? 'Save changes' : 'Add family', { wide: true });
    },
  };
  UI.overlays.childEdit = {
    type: 'modal', static: true,
    render(p) {
      const f = E.family(UI.S(), p.id);
      if (!f) return null;
      const c = p.child ? f.children.find((x) => x.id === p.child) : null;
      return UI.formModal('childEdit', c ? 'Edit ' + esc(c.name) : 'Add a child', '<div class="form-grid"><div class="field"><label for="ch-name">Name</label><input id="ch-name" name="name" type="text" maxlength="40" value="' + esc(c ? c.name : '') + '" autofocus></div>' +
        '<div class="field"><label for="ch-dob">Date of birth</label><input id="ch-dob" name="dob" type="date" max="' + U.dayKey(Date.now()) + '" value="' + (c ? U.dayKey(c.dob) : '') + '"></div></div><p class="muted small">Age decides the care type: under 6 months needs a newborn-certified caregiver.</p>', c ? 'Save' : 'Add child');
    },
  };
  UI.form({
    famEdit(form, fd) {
      const id = UI.st.overlay.props.id;
      const o = { name: fd.get('name'), partner: fd.get('partner'), phone: fd.get('phone'), email: fd.get('email'), area: fd.get('area'), society: fd.get('society'), address: fd.get('address'), language: fd.get('language'), source: fd.get('source'), notes: fd.get('notes') };
      if (id) {
        const res = A.updateFamily(id, o);
        if (res.error) return UI.formError(form, res.error);
        UI.close(); UI.toast('Saved');
      } else {
        const res = A.createFamily(Object.assign(o, { childName: fd.get('childName'), childDob: fd.get('childDob') }));
        if (res.error) return UI.formError(form, res.error);
        UI.close(); UI.toast(res.f.name + ' added');
        G.location.hash = '#/families/' + res.f.id;
      }
    },
    childEdit(form, fd) {
      const p = UI.st.overlay.props;
      const res = A.saveChild(p.id, { id: p.child || null, name: fd.get('name'), dob: fd.get('dob') });
      if (res.error) return UI.formError(form, res.error);
      UI.close(); UI.toast('Saved');
    },
  });

  UI.overlays.winback = {
    type: 'modal',
    render() {
      const s = UI.S(), now = UI.now(), fs = E.familyStats(s, now);
      const list = s.families.filter((x) => fs.get(x.id).status === 'at_risk' && !(x.contactedAt > now - 14 * DAY));
      const msg = 'Hi! We miss you at CareOps 🧡 It has been a while since your last visit. Here is ₹200 off your next booking with code COMEBACK200 (valid 14 days). Your favourite caregiver is just a tap away.';
      const rows = list.slice(0, 40).map((x) => { const st = fs.get(x.id); const fav = st.favCg && E.cg(s, st.favCg); return '<div class="li"><div class="li-main"><div class="li-t">' + esc(x.name) + '</div><div class="li-s">' + esc(st.total + ' visits · last ' + U.fmtRel(st.last, now) + (fav ? ' · usually ' + U.firstName(fav.name) : '')) + '</div></div><span class="muted small">' + esc(GEO.short(x.area)) + '</span></div>'; }).join('');
      return UI.modal('Win back ' + U.plural(list.length, 'family', 'families'), '<p class="ink2">These families booked at least once but not in the last 30 days. A personal nudge with their usual caregiver’s name works better than a discount alone.</p>' +
        '<div class="field"><span class="lbl-t">Message</span><textarea readonly rows="3">' + esc(msg) + '</textarea></div><div class="cands" style="max-height:280px;overflow:auto">' + rows + '</div>',
        '<button class="btn" data-act="copy" data-text="' + esc(msg) + '" data-label="Win-back message copied">' + UI.icon('copy', 14) + 'Copy message</button><button class="btn primary" data-act="winback-done">Mark ' + list.length + ' as contacted</button>', { wide: true, label: 'Win back families' });
    },
  };
  UI.act({
    winback() { UI.open('winback', {}); },
    'winback-done'() {
      const s = UI.S(), now = UI.now(), fs = E.familyStats(s, now);
      const ids = s.families.filter((x) => fs.get(x.id).status === 'at_risk' && !(x.contactedAt > now - 14 * DAY)).map((x) => x.id);
      A.markContacted(ids);
      UI.close();
      UI.toast(U.plural(ids.length, 'family', 'families') + ' marked as contacted');
    },
    'fam-book'(el) { UI.open('newBooking', { familyId: el.dataset.id }); },
    'fam-add'() { UI.open('famEdit', {}); },
    'fam-edit'(el) { UI.open('famEdit', { id: el.dataset.id }); },
    'child-edit'(el) { UI.open('childEdit', { id: el.dataset.id, child: el.dataset.child || null }); },
    'child-remove'(el) {
      UI.confirm('Remove this child?', 'Past visits stay on record.', 'Remove', () => UI.result(A.removeChild(el.dataset.id, el.dataset.child), 'Removed'), true);
    },
    async 'fam-invite'(el) {
      const f = E.family(UI.S(), el.dataset.id);
      try {
        const inv = await SN.backend.rpc('create_invite', { p_kind: 'family', p_target_id: f.id, p_role: 'ops' });
        await SN.sync.loadTeam();
        UI.open('inviteCode', { code: inv.code, expiresAt: inv.expiresAt, title: 'Parent app invite', who: f.name, message: famInviteMessage(f, inv.code) });
      } catch (e) { UI.toast(e.message, 'error'); }
    },
    'fam-unlink'(el) {
      UI.confirm('Unlink this family’s app account?', 'They will no longer see their bookings in the parent app until you send a new invite code.', 'Unlink', async () => {
        try { await SN.backend.rpc('unlink_app_account', { p_kind: 'family', p_target_id: el.dataset.id }); await SN.sync.poll(); await SN.sync.loadTeam(); UI.render(); UI.toast('Unlinked'); } catch (e) { UI.toast(e.message, 'error'); }
      }, true);
    },
    'fam-fav'(el) { UI.result(A.toggleFavourite(el.dataset.id, el.dataset.cg)); },
    'fam-block'(el) { UI.result(A.toggleBlocked(el.dataset.id, el.dataset.cg)); },
  });
  UI.form({ famNotes(form, fd) { UI.result(A.saveFamilyNotes(form.dataset.id, fd.get('notes')), 'Notes saved'); } });
})(typeof window !== 'undefined' ? window : globalThis);
