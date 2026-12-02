/* CareOps — Settings: team, service areas, prices, pay, dispatch rules, data, backend. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui, B = SN.backend, Sync = SN.sync;
  const esc = U.esc, A = Store.actions;

  UI.views.settings = {
    title: 'Settings',
    sub: 'Team, service areas, prices, pay and dispatch rules. Changes save automatically.',
    render() {
      const s = UI.S(), S = s.settings;
      const num = (path, label, unit, o) => {
        o = o || {};
        const v = path.split('.').reduce((x, k) => (x == null ? x : x[k]), S);
        const id = 'set-' + path.replace(/\./g, '-');
        return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><div class="row"><input id="' + id + '" type="number" min="0" step="' + (o.step || 1) + '" value="' + esc(v == null ? '' : v) + '" data-change="set-setting" data-path="' + path + '"' + (o.max ? ' max="' + o.max + '"' : '') + '><span class="muted small nowrap">' + esc(unit) + '</span></div>' + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div>';
      };
      const text = (path, label, o) => {
        o = o || {};
        const id = 'set-' + path;
        return '<div class="field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="text" maxlength="80" value="' + esc(S[path] || '') + '" data-change="set-setting" data-path="' + path + '"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div>';
      };
      const weight = (key, label, hint) => '<div class="field"><label for="w-' + key + '">' + esc(label) + ' <span class="muted">×' + Number(S.weights[key] || 0).toFixed(2) + '</span></label><input id="w-' + key + '" type="range" min="0" max="2" step="0.25" value="' + S.weights[key] + '" data-change="set-setting" data-path="weights.' + key + '"><span class="hint">' + esc(hint) + '</span></div>';
      const isAdmin = Store.access && Store.access.staffRole === 'admin';
      const cfg = B.config();

      const account = UI.card({ title: 'Your account', body: '<dl class="kv"><dt>Signed in as</dt><dd>' + esc((Store.access && Store.access.email) || '') + '</dd><dt>Role</dt><dd>' + (isAdmin ? 'Admin' : 'Ops team') + '</dd></dl>',
        foot: '<button class="btn" data-act="sign-out">Sign out</button>' });

      const team = Store.team;
      const myId = Store.access && Store.access.userId;
      let teamBody;
      if (!team) teamBody = '<p class="muted">Loading the team…</p>';
      else {
        const members = team.members.map((m) => '<div class="li"><div class="li-main"><div class="li-t">' + esc(m.email || 'Team member') + (m.userId === myId ? ' <span class="muted">(you)</span>' : '') + '</div><div class="li-s">' + (m.role === 'admin' ? 'Admin' : 'Ops') + ' · joined ' + esc(U.fmtDateShort(m.createdAt)) + '</div></div>' +
          (isAdmin && m.userId !== myId ? '<button class="btn xs ghost danger" data-act="team-remove" data-id="' + esc(m.userId) + '">Remove</button>' : '') + '</div>').join('');
        const invites = team.invites.filter((i) => i.kind === 'staff').map((i) => '<div class="li"><div class="li-main"><div class="li-t"><span class="code" style="font-size:14px">' + esc(i.code) + '</span> <span class="muted small">' + (i.role === 'admin' ? 'Admin' : 'Ops') + ' invite</span></div><div class="li-s">Expires ' + esc(U.fmtDate(i.expiresAt)) + '</div></div><button class="btn xs" data-act="copy" data-label="Invite message copied" data-text="' + esc(teamMessage(i.code)) + '">' + UI.icon('copy', 12) + 'Copy</button><button class="btn xs ghost" data-act="invite-revoke" data-code="' + esc(i.code) + '">Revoke</button></div>').join('');
        teamBody = '<div class="list">' + members + invites + '</div>';
      }
      const teamCard = UI.card({ title: 'Team', sub: 'People who can use this ops console', flush: true, body: teamBody,
        foot: isAdmin ? '<label class="small muted" for="inv-role">New teammate is</label><select id="inv-role" class="sm" style="width:auto"><option value="ops">Ops</option><option value="admin">Admin</option></select><button class="btn sm primary" data-act="invite-staff">' + UI.icon('userPlus', 14) + 'Create invite code</button>' : '<span class="muted small">Only admins can invite teammates.</span>' });

      const used = (id) => s.caregivers.filter((c) => c.area === id).length + s.families.filter((f) => f.area === id).length;
      const areaRows = s.areas.slice().sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'live' ? -1 : b.status === 'live' ? 1 : a.status.localeCompare(b.status))).map((a) => '<tr><td class="strong">' + esc(a.name) + '</td><td><select class="sm" data-change="area-status" data-id="' + esc(a.id) + '" aria-label="Status of ' + esc(a.name) + '">' + [['live', 'Live — taking bookings'], ['next', 'Next — waitlist only'], ['paused', 'Paused']].map((o) => '<option value="' + o[0] + '"' + (a.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></td>' +
        '<td><input type="number" class="sm" style="width:80px" min="0" value="' + (a.waitlist || 0) + '" data-change="area-waitlist" data-id="' + esc(a.id) + '" aria-label="Waitlist for ' + esc(a.name) + '"></td><td class="num">' + used(a.id) + '</td><td class="tight">' + (used(a.id) ? '' : '<button class="btn xs ghost danger" data-act="area-remove" data-id="' + esc(a.id) + '">Remove</button>') + '</td></tr>').join('');
      const presets = GEO.CATALOG.filter((p) => !s.areas.some((a) => a.id === p.id));
      const areasCard = UI.card({ title: 'Service areas', sub: 'Live areas take bookings. Parents in “next” areas can only join the waitlist.', flush: true,
        body: (s.areas.length ? '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Area</th><th>Status</th><th>Waitlist</th><th class="num">People</th><th></th></tr></thead><tbody>' + areaRows + '</tbody></table></div>' : '<div class="empty">No service areas yet. Add the first one below.</div>') +
          '<form class="stack tight" data-form="area-add" data-live="area-add" style="padding:12px 16px 16px;border-top:1px solid var(--line)"><div class="sec-t" style="margin:0">Add an area</div><div class="form-grid">' +
          '<div class="field"><label for="ar-preset">Area</label><select id="ar-preset" name="preset">' + presets.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>').join('') + '<option value="__custom">Other (enter location)</option></select></div>' +
          '<div class="field"><label for="ar-status">Status</label><select id="ar-status" name="status"><option value="live">Live</option><option value="next">Next (waitlist)</option></select></div>' +
          '<div class="field full" data-custom style="display:' + (presets.length ? 'none' : 'flex') + '"><label for="ar-name">Name</label><input id="ar-name" name="name" type="text" maxlength="60" placeholder="e.g. Sahakar Nagar"></div>' +
          '<div class="field" data-custom style="display:' + (presets.length ? 'none' : 'flex') + '"><label for="ar-lat">Latitude</label><input id="ar-lat" name="lat" type="number" step="0.0001" placeholder="12.9716"></div>' +
          '<div class="field" data-custom style="display:' + (presets.length ? 'none' : 'flex') + '"><label for="ar-lon">Longitude</label><input id="ar-lon" name="lon" type="number" step="0.0001" placeholder="77.5946"></div>' +
          '</div><div class="form-err" data-err></div><div><button class="btn sm primary" type="submit">' + UI.icon('plus', 14) + 'Add area</button> <span class="muted small">Tip: in Google Maps, right-click a place to copy its latitude and longitude.</span></div></form>' });

      const brand = UI.card({ title: 'Brand & support', body: '<div class="form-grid">' + text('brandName', 'Brand name', { hint: 'Shown in the parent and caregiver apps' }) + text('supportPhone', 'Support phone (WhatsApp)', { placeholder: '+91 …', hint: 'Shown to parents and caregivers' }) + text('timezone', 'Time zone', { hint: 'Used to check booking hours, e.g. Asia/Kolkata' }) + '</div>' });
      const pricing = UI.card({ title: 'Prices', sub: 'What parents pay. Checked again on the server for every booking.', body: '<div class="form-grid">' + num('pricing.3', '3-hour visit', '₹') + num('pricing.6', '6-hour visit', '₹') + num('pricing.9', '9-hour visit', '₹') + num('urgentFee', 'Same-day surcharge', '₹', { hint: 'Booked less than 12 hours ahead' }) + num('newbornFee', 'Newborn care surcharge', '₹', { hint: 'Child under 6 months' }) + num('siblingFee', 'Each additional child', '₹') + num('extraHourRate', 'Extension, per extra hour', '₹') + '</div>' });
      const pay = UI.card({ title: 'Caregiver pay', body: '<div class="form-grid">' + num('payoutPerHour', 'Hourly pay', '₹ / hour') + num('travelAllowance', 'Travel allowance', '₹ / visit') + num('fiveStarBonus', 'Bonus per 5★ rating', '₹') + num('cgWeeklyHours', 'Planned hours per caregiver', 'hours / week') + '</div>' });
      const rules = UI.card({ title: 'Dispatch rules', sub: 'Hard limits applied before any caregiver is suggested', body: '<div class="form-grid">' + num('maxHoursPerDay', 'Max hours per caregiver per day', 'hours', { max: 14 }) + num('bufferMin', 'Buffer between visits', 'minutes', { hint: 'Added on top of travel time' }) + num('maxTravelMin', 'Longest trip allowed', 'minutes') + num('lateThresholdMin', 'Escalate late check-ins after', 'minutes') + num('utilizationCap', 'Bookable share of shift hours', '0–1', { step: 0.05, max: 1, hint: 'Used by the supply planner' }) + '</div>' });
      const weights = UI.card({ title: 'Matching weights', sub: 'How the match score balances what matters. 1× is the default.', body: '<div class="stack">' + weight('continuity', 'Continuity', 'Families who have met a caregiver before, or marked her as a favourite') + weight('proximity', 'Proximity', 'Shorter trips, including from the previous visit') + weight('rating', 'Rating', 'Parent ratings, once a caregiver has 3 or more') + weight('fairness', 'Fair workload', 'Spreads hours so nobody burns out and everyone earns') + '</div>' });
      const apps = UI.card({ title: 'Share the apps', body: '<dl class="kv"><dt>Parent app</dt><dd><a href="' + esc(UI.appUrl('parent')) + '" target="_blank" rel="noopener">' + esc(UI.appUrl('parent')) + '</a> <button class="btn xs" data-act="copy" data-label="Link copied" data-text="' + esc(UI.appUrl('parent')) + '">' + UI.icon('copy', 12) + 'Copy</button></dd>' +
        '<dt>Caregiver app</dt><dd><a href="' + esc(UI.appUrl('caregiver')) + '" target="_blank" rel="noopener">' + esc(UI.appUrl('caregiver')) + '</a> <button class="btn xs" data-act="copy" data-label="Link copied" data-text="' + esc(UI.appUrl('caregiver')) + '">' + UI.icon('copy', 12) + 'Copy</button></dd></dl><p class="muted small" style="margin-top:8px">Parents sign up on their own. Caregivers sign up, then enter the invite code you create on their profile.</p>' });
      const data = UI.card({ title: 'Data', body: '<div class="row wrap"><button class="btn" data-act="export-json">' + UI.icon('download', 14) + 'Export everything (JSON)</button><button class="btn" data-act="export-bookings">' + UI.icon('download', 14) + 'Bookings (CSV)</button></div><p class="muted small" style="margin-top:8px">Everything is stored in your Supabase project. Supabase’s own backups cover restores.</p>' });
      const backend = UI.card({ title: 'Backend', body: '<dl class="kv"><dt>Supabase project</dt><dd>' + esc(cfg.url || 'test database') + '</dd><dt>Configured in</dt><dd>' + (cfg.fromFile ? '<code>shared/config.js</code>' : 'this browser only') + '</dd><dt>Sync</dt><dd>' + esc(Sync.status === 'idle' ? 'Up to date' + (Sync.lastOk ? ' · ' + U.fmtTime(Sync.lastOk) : '') : Sync.status) + '</dd></dl>',
        foot: cfg.fromFile ? '' : '<button class="btn sm ghost danger" data-act="backend-forget">Disconnect this browser</button>' });
      const about = UI.card({ title: 'About', body: '<p class="ink2">CareOps runs operations for on-demand, at-home childcare: dispatch with explainable matching, live risk alerts, hiring, supply planning, support, payouts and insights, with apps for parents and caregivers.</p><p class="muted small" style="margin-top:8px">' + U.num(s.bookings.length) + ' bookings · ' + s.families.length + ' families · ' + s.caregivers.length + ' caregivers · ' + s.applicants.length + ' applicants</p>' });
      return '<div class="g-2"><div class="stack">' + account + teamCard + areasCard + apps + brand + '</div><div class="stack">' + pricing + pay + rules + weights + data + backend + about + '</div></div>';
    },
  };

  const teamMessage = (code) => 'You are invited to the CareOps ops team. Open ' + UI.appUrl('ops') + ', create an account (or sign in), then enter this invite code: ' + code + ' (valid for 7 days).';
  UI.live['area-add'] = (form) => {
    const custom = form.querySelector('[name=preset]').value === '__custom';
    form.querySelectorAll('[data-custom]').forEach((el) => { el.style.display = custom ? 'flex' : 'none'; });
  };

  UI.act({
    'set-setting'(el) {
      const v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.path === 'utilizationCap' && (Number(v) > 1 || Number(v) < 0.1)) { UI.toast('Use a value between 0.1 and 1', 'error'); UI.render(); return; }
      if (UI.result(A.setSetting(el.dataset.path, v))) UI.toast('Saved');
    },
    'area-status'(el) { UI.result(A.updateArea(el.dataset.id, { status: el.value }), 'Area updated'); },
    'area-waitlist'(el) { UI.result(A.updateArea(el.dataset.id, { waitlist: el.value }), 'Waitlist updated'); },
    'area-remove'(el) { UI.result(A.removeArea(el.dataset.id), 'Area removed'); },
    async 'invite-staff'() {
      const role = (G.document.getElementById('inv-role') || {}).value || 'ops';
      try {
        const inv = await B.rpc('create_invite', { p_kind: 'staff', p_target_id: null, p_role: role });
        await Sync.loadTeam();
        UI.open('inviteCode', { code: inv.code, expiresAt: inv.expiresAt, title: 'Team invite code', who: 'your new teammate', message: teamMessage(inv.code) });
      } catch (e) { UI.toast(e.message, 'error'); }
    },
    async 'invite-revoke'(el) {
      try { await B.rpc('revoke_invite', { p_code: el.dataset.code }); await Sync.loadTeam(); UI.render(); UI.toast('Invite revoked'); } catch (e) { UI.toast(e.message, 'error'); }
    },
    'team-remove'(el) {
      UI.confirm('Remove this teammate?', 'They will lose access to the ops console immediately.', 'Remove', async () => {
        try { await B.rpc('remove_team_member', { p_user_id: el.dataset.id }); await Sync.loadTeam(); UI.render(); UI.toast('Removed from the team'); } catch (e) { UI.toast(e.message, 'error'); }
      }, true);
    },
    'backend-forget'() {
      UI.confirm('Disconnect this browser?', 'You will be signed out and asked for the Supabase project details again. Nothing in the database changes.', 'Disconnect', async () => {
        await B.auth.signOut(); B.forgetConfig(); G.location.reload();
      }, true);
    },
    'export-json'() { U.download('careops-export-' + U.dayKey(Store.now()) + '.json', Store.exportJSON(), 'application/json'); },
    'export-bookings'() {
      const s = UI.S();
      const rows = [['Booking', 'Status', 'Date', 'Start', 'Hours', 'Cluster', 'Family', 'Children', 'Care type', 'Caregiver', 'Channel', 'Price', 'Payout', 'Rating', 'Cancel reason']]
        .concat(s.bookings.map((b) => [b.id, b.status, U.dayKey(b.start), U.fmtTime(b.start), b.hours, GEO.name(b.area), UI.famShort(b.familyId), E.childLabel(s, b), E.CARE[b.careType].label, UI.cgShort(b.cgId), E.CHANNELS[b.channel], b.price, b.payout || '', b.rating || '', b.cancelReason || '']));
      U.download('careops-bookings-' + U.dayKey(Store.now()) + '.csv', U.toCSV(rows), 'text/csv');
    },
  });
  UI.form({
    'area-add'(form, fd) {
      const preset = fd.get('preset');
      const p = GEO.CATALOG.find((x) => x.id === preset);
      const res = p ? A.addArea({ id: p.id, name: p.name, short: p.short, lat: p.lat, lon: p.lon, status: fd.get('status') })
        : A.addArea({ name: fd.get('name'), lat: fd.get('lat'), lon: fd.get('lon'), status: fd.get('status') });
      if (res.error) return UI.formError(form, res.error);
      UI.toast('Area added');
    },
  });

  // Shared modal for every invite code (team, caregiver, family).
  UI.overlays.inviteCode = {
    type: 'modal',
    render(p) {
      return UI.modal(esc(p.title || 'Invite code'), '<p class="ink2">Give this code to ' + esc(p.who) + '. It works once and expires on ' + esc(U.fmtDate(p.expiresAt)) + '.</p>' +
        '<div class="invite-code">' + esc(p.code) + '</div><div class="field"><span class="lbl-t">Message to send</span><textarea readonly rows="4">' + esc(p.message) + '</textarea></div>',
        '<button class="btn ghost" data-act="close">Close</button><button class="btn primary" data-act="copy" data-label="Message copied" data-text="' + esc(p.message) + '">' + UI.icon('copy', 14) + 'Copy message</button>', { label: 'Invite code' });
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
