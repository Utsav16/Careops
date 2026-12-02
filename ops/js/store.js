/* CareOps — ops console state and every action. The database (via ops/js/sync.js) is the source of truth:
   actions change the in-memory state, then commit() pushes exactly what changed to Supabase. */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const U = SN.util, E = SN.engine, GEO = SN.geo;
  const { MIN, HOUR, DAY } = U;

  const Store = { state: null, listeners: new Set(), access: null, team: null };
  SN.store = Store;

  Store.now = () => Date.now();
  Store.subscribe = (fn) => { Store.listeners.add(fn); return () => Store.listeners.delete(fn); };
  Store.emit = (info) => { for (const fn of Store.listeners) fn(info || {}); };
  Store.setState = (state) => { Store.state = state; GEO.setAreas(state.areas); Store.emit({ reset: true }); };
  Store.commit = function (info) {
    Store.state.meta.rev++;
    Store.emit(info);
    if (SN.sync && SN.sync.schedulePush) SN.sync.schedulePush();
  };
  Store.blank = () => ({
    meta: { rev: 1 }, settings: {}, areas: [], caregivers: [], families: [], bookings: [],
    applicants: [], tickets: [], payouts: [], leaves: [], events: [],
  });

  const S = () => Store.state;
  const B = (id) => E.booking(S(), id);
  const fail = (msg) => ({ error: msg });
  const pushLog = (b, entry) => { (b.log || (b.log = [])).push(entry); };
  const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 200);
  const hue = () => Math.floor(Math.random() * 360);
  function event(kind, tone, text, sub, ref) {
    S().events.push({ id: U.newId('EV'), t: Store.now(), kind, tone, text, sub: sub || '', ref: ref || null });
  }
  function emptyChecklist() { return { fed: false, nap: false, diaper: false, activities: [], note: '' }; }
  const SHIFT_PRESETS = {
    full: [8, 20], morning: [7, 16], evening: [12, 22], flex: [9, 19],
  };
  Store.SHIFT_PRESETS = SHIFT_PRESETS;
  function shiftsFor(type) {
    const base = SHIFT_PRESETS[type] || SHIFT_PRESETS.full;
    return [null, base.slice(), base.slice(), base.slice(), base.slice(), base.slice(), [Math.max(base[0], 9), Math.min(base[1], 17)]];
  }

  // ---------------- actions ----------------
  const A = (Store.actions = {});

  // ---- families ----
  function familyFields(o) {
    const st = S();
    const name = clean(o.name, 80);
    if (name.length < 2) return fail('Enter the parent’s name');
    const area = E.area(st, o.area);
    if (!area) return fail('Pick a cluster');
    return {
      name, partner: clean(o.partner, 80), phone: clean(o.phone, 20), email: clean(o.email, 120).toLowerCase(),
      area: area.id, society: clean(o.society, 80), address: clean(o.address, 240), language: clean(o.language, 20) || 'English',
      notes: clean(o.notes, 500), source: clean(o.source, 60),
    };
  }
  function childDob(o) {
    if (o.childDob != null && o.childDob !== '') {
      const t = typeof o.childDob === 'number' ? o.childDob : U.fromDayKey(String(o.childDob));
      return isFinite(t) ? t : NaN;
    }
    const months = Number(o.childAgeMonths);
    return isFinite(months) ? Store.now() - months * 30.44 * DAY : NaN;
  }
  A.createFamily = function (o) {
    const st = S(), now = Store.now();
    const f0 = familyFields(o);
    if (f0.error) return f0;
    const child = clean(o.childName, 40);
    if (!child) return fail('Enter the child’s name');
    const dob = childDob(o);
    if (!isFinite(dob) || dob > now || dob < now - 14 * 365.25 * DAY) return fail('Enter a valid date of birth (up to 14 years)');
    const area = E.area(st, f0.area);
    if (area.status !== 'live') return fail('Pick a live cluster');
    const id = U.newId('FM');
    const f = Object.assign(f0, {
      id, address: f0.address || [f0.society, GEO.name(f0.area)].filter(Boolean).join(', '), joinedAt: now,
      children: [{ id: U.newId('CH'), name: child, dob }], hue: hue(), source: f0.source || 'Added by ops',
      preferredCgIds: [], blockedCgIds: [], userId: null,
    });
    st.families.push(f);
    Store.commit({ type: 'family:new', id });
    return { f };
  };
  A.updateFamily = function (fid, o) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    const f0 = familyFields(Object.assign({}, f, o));
    if (f0.error) return f0;
    Object.assign(f, f0);
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.saveChild = function (fid, o) {
    const f = E.family(S(), fid), now = Store.now();
    if (!f) return fail('Family not found');
    const name = clean(o.name, 40);
    if (!name) return fail('Enter the child’s name');
    const dob = childDob({ childDob: o.dob });
    if (!isFinite(dob) || dob > now || dob < now - 14 * 365.25 * DAY) return fail('Enter a valid date of birth (up to 14 years)');
    if (o.id) {
      const c = f.children.find((x) => x.id === o.id);
      if (!c) return fail('Child not found');
      c.name = name; c.dob = dob;
      f.children = f.children.slice();
    } else {
      if (f.children.length >= 8) return fail('Up to 8 children per family');
      f.children = f.children.concat([{ id: U.newId('CH'), name, dob }]);
    }
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.removeChild = function (fid, childId) {
    const st = S(), f = E.family(st, fid);
    if (!f) return fail('Family not found');
    if (f.children.length <= 1) return fail('A family needs at least one child');
    const busy = st.bookings.some((b) => b.familyId === fid && b.childIds.includes(childId) && b.status !== 'completed' && b.status !== 'cancelled');
    if (busy) return fail('This child has an upcoming booking. Cancel it first.');
    f.children = f.children.filter((c) => c.id !== childId);
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };

  // ---- bookings ----
  A.createBooking = function (o) {
    const st = S(), now = Store.now();
    const f = E.family(st, o.familyId);
    if (!f) return fail('Pick a family');
    const kids = f.children.filter((c) => (o.childIds || []).includes(c.id));
    if (!kids.length) return fail('Pick at least one child');
    const hours = Number(o.hours);
    if (!(hours >= 3 && hours <= 9)) return fail('Pick a duration');
    const start = Number(o.start);
    if (!isFinite(start) || start < now - 5 * MIN) return fail('Start time is in the past');
    if (U.hourOf(start) < 7 || U.hourOf(start) + hours > 22.01) return fail('Visits run between 7 AM and 10 PM');
    const end = start + hours * HOUR;
    if (st.bookings.some((x) => x.familyId === f.id && x.status !== 'cancelled' && x.start < end && x.end > start)) return fail('This family already has a booking at that time');
    const careType = E.careTypeForChildren(kids, start);
    const urgent = E.isUrgent(now, start);
    const b = {
      id: U.newId('BK'), familyId: f.id, childIds: kids.map((c) => c.id), area: f.area,
      start, end, hours, careType, urgent, status: 'unassigned', cgId: null, createdAt: now,
      channel: o.channel || 'app', visitCode: String(1000 + Math.floor(Math.random() * 9000)).slice(-4),
      price: E.price(st.settings, hours, { urgent, careType, kids: kids.length }), payout: 0,
      notes: clean(o.notes, 300), flags: {}, log: [], prevCgIds: [],
    };
    st.bookings.push(b);
    Store.commit({ type: 'booking:new', id: b.id });
    return { b };
  };

  A.assign = function (bid, cgId, via) {
    const st = S(), now = Store.now();
    const b = B(bid), cg = E.cg(st, cgId);
    if (!b || !cg) return fail('Booking or caregiver not found');
    if (b.status === 'completed' || b.status === 'cancelled') return fail('This booking is closed');
    if (b.status === 'checked_in') return fail('The visit is already in progress');
    const av = E.check(st, cg, b);
    if (!av.ok) return fail(U.firstName(cg.name) + ' is not available · ' + av.reason);
    const prev = b.cgId ? E.cg(st, b.cgId) : null;
    if (prev && prev.id !== cg.id) pushLog(b, { t: now, kind: 'reassign', tone: 'info', who: 'ops', text: 'Reassigned from ' + prev.name });
    const backup = !!(b.flags && b.flags.needsBackup) || (prev && b.status === 'en_route');
    Object.assign(b, { cgId: cg.id, status: 'assigned', assignedAt: now, assignedBy: via || (backup ? 'backup' : 'ops'), enRouteAt: null, eta: null });
    b.flags = Object.assign({}, b.flags, { needsBackup: false });
    Store.commit({ type: 'assign', id: b.id });
    return { ok: true };
  };

  A.autoAssign = function (ids) {
    const st = S(), now = Store.now();
    const res = E.planAutoAssign(st, now, ids);
    for (const p of res.plan) {
      const backup = !!(p.b.flags && p.b.flags.needsBackup);
      Object.assign(p.b, { cgId: p.cg.id, status: 'assigned', assignedAt: now, assignedBy: backup ? 'backup' : 'auto', enRouteAt: null, eta: null });
      p.b.flags = Object.assign({}, p.b.flags, { needsBackup: false });
    }
    if (res.plan.length) event('dispatch', 'good', 'Auto-assigned ' + U.plural(res.plan.length, 'booking'), res.failed.length ? res.failed.length + ' still need attention' : 'Every request matched');
    Store.commit({ type: 'autoassign' });
    return res;
  };

  A.startTravel = function (bid) {
    const b = B(bid);
    if (!b || b.status !== 'assigned') return fail('Only assigned visits can start travel');
    b.status = 'en_route'; b.enRouteAt = Store.now();
    Store.commit({ type: 'travel', id: bid });
    return { ok: true };
  };

  A.reportDelay = function (bid, minutes, by) {
    const b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('Delay can only be reported before check-in');
    if (b.status === 'assigned') { b.status = 'en_route'; b.enRouteAt = now; }
    b.eta = now + Number(minutes) * MIN;
    pushLog(b, { t: now, kind: 'delay', tone: 'serious', who: by || 'ops', text: 'Delay reported · new ETA ' + U.fmtTime(b.eta) });
    Store.commit({ type: 'delay', id: bid });
    return { ok: true };
  };

  // Ops can check a caregiver in on her behalf (for example, if her phone died), with the parent's code.
  A.checkIn = function (bid, code) {
    const b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('This visit is not waiting for check-in');
    if (b.start - now > 60 * MIN) return fail('Check-in opens 1 hour before the visit');
    if (String(code || '').trim() !== b.visitCode) return fail('That code doesn’t match. Ask the parent for the 4-digit visit code in their app.');
    if (!b.enRouteAt) b.enRouteAt = now;
    b.status = 'checked_in'; b.checkInAt = now; b.eta = null;
    pushLog(b, { t: now, kind: 'note', tone: 'info', who: 'ops', text: 'Checked in by ops with the parent’s code' });
    Store.commit({ type: 'checkin', id: bid });
    return { ok: true, late: Math.round((now - b.start) / MIN) };
  };

  A.complete = function (bid, checklist) {
    const b = B(bid), now = Store.now();
    if (!b || b.status !== 'checked_in') return fail('Only live visits can be completed');
    b.status = 'completed'; b.completedAt = now;
    b.checklist = checklist || emptyChecklist();
    b.payout = E.payout(S().settings, b.hours);
    Store.commit({ type: 'complete', id: bid });
    return { ok: true };
  };

  A.cancel = function (bid, reason, by) {
    const b = B(bid), now = Store.now();
    if (!b || b.status === 'completed' || b.status === 'cancelled') return fail('This booking is already closed');
    if (b.status === 'checked_in') return fail('The visit is in progress — complete it instead');
    if (!reason) return fail('Pick a reason');
    Object.assign(b, { status: 'cancelled', cancelledAt: now, cancelReason: reason, cancelledBy: by || 'parent' });
    b.flags = Object.assign({}, b.flags, { needsBackup: false });
    Store.commit({ type: 'cancel', id: bid });
    return { ok: true };
  };

  A.drop = function (bid, reason, by) {
    const st = S(), b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('Only upcoming visits can be dropped');
    const cg = E.cg(st, b.cgId);
    b.prevCgIds = (b.prevCgIds || []).concat([b.cgId]);
    pushLog(b, { t: now, kind: 'drop', tone: 'critical', who: by || 'ops', text: U.firstName(cg ? cg.name : 'Caregiver') + ' dropped · ' + reason });
    Object.assign(b, { cgId: null, status: 'unassigned', assignedAt: null, enRouteAt: null, eta: null });
    b.flags = Object.assign({}, b.flags, { needsBackup: true });
    Store.commit({ type: 'drop', id: bid });
    return { ok: true };
  };

  A.extend = function (bid, extra) {
    const st = S(), b = B(bid), now = Store.now();
    extra = Number(extra);
    if (!b || b.status === 'completed' || b.status === 'cancelled') return fail('This booking is closed');
    const hours = b.hours + extra;
    if (U.hourOf(b.start) + hours > 22.01) return fail('Visits must end by 10 PM');
    if (b.cgId) {
      const cg = E.cg(st, b.cgId);
      const av = E.check(st, cg, Object.assign({}, b, { hours, end: b.start + hours * HOUR }));
      if (!av.ok) return fail(U.firstName(cg.name) + ' can’t stay longer · ' + av.reason);
    }
    b.hours = hours; b.end = b.start + hours * HOUR;
    b.price += extra * (st.settings.extraHourRate || 0);
    pushLog(b, { t: now, kind: 'extend', tone: 'info', who: 'ops', text: 'Extended by ' + extra + 'h · now until ' + U.fmtTime(b.end) });
    Store.commit({ type: 'extend', id: bid });
    return { ok: true };
  };

  A.rate = function (bid, stars, review) {
    const b = B(bid);
    stars = Number(stars);
    if (!b || b.status !== 'completed') return fail('Only completed visits can be rated');
    if (!(stars >= 1 && stars <= 5)) return fail('Pick 1–5 stars');
    b.rating = stars; b.review = clean(review, 300); b.ratedAt = Store.now();
    Store.commit({ type: 'rate', id: bid });
    return { ok: true };
  };

  // ---- hiring ----
  A.addApplicant = function (o) {
    const st = S(), now = Store.now();
    const name = clean(o.name, 80);
    if (name.length < 2) return fail('Enter the applicant’s name');
    if (!E.area(st, o.area)) return fail('Pick an area');
    if (!E.SOURCES.includes(o.source)) return fail('Pick a source');
    const a = {
      id: U.newId('AP'), name, phone: clean(o.phone, 20), email: clean(o.email, 120).toLowerCase(), area: o.area, source: o.source,
      appliedAt: now, stage: 'screen', stageAt: now, history: [{ stage: 'screen', at: now }],
      languages: o.languages && o.languages.length ? o.languages : ['Kannada'], experienceYears: Number(o.experienceYears) || 0, age: Number(o.age) || null,
      modules: {}, test: null, reason: null, notes: clean(o.notes, 500),
    };
    st.applicants.push(a);
    event('hiring', 'info', 'New application · ' + U.shortName(name), o.source + ' · ' + GEO.name(o.area), { type: 'applicant', id: a.id });
    Store.commit({ type: 'applicant:new', id: a.id });
    return { a };
  };
  A.advance = function (aid) {
    const a = E.applicant(S(), aid), now = Store.now();
    if (!a) return fail('Applicant not found');
    const i = E.STAGE_INDEX[a.stage];
    if (i == null || a.stage === 'active') return fail('Nothing to advance');
    if (a.stage === 'skills' && !(a.test && a.test.pass)) return fail('Record a passing skills test first');
    if (a.stage === 'training') return A.activate(aid);
    const next = E.STAGES[i + 1].key;
    a.stage = next; a.stageAt = now; a.history = a.history.concat([{ stage: next, at: now }]);
    event('hiring', 'info', U.shortName(a.name) + ' moved to ' + E.STAGES[i + 1].label, 'Hiring pipeline', { type: 'applicant', id: a.id });
    Store.commit({ type: 'applicant', id: aid });
    return { ok: true };
  };
  A.reject = function (aid, reason) {
    const a = E.applicant(S(), aid), now = Store.now();
    if (!a || a.stage === 'active' || a.stage === 'rejected' || a.stage === 'withdrawn') return fail('Applicant is not in progress');
    if (!reason) return fail('Pick a reason');
    a.failedAt = a.stage; a.reason = reason;
    a.stage = E.WITHDRAW_REASONS.has(reason) ? 'withdrawn' : 'rejected';
    a.stageAt = now; a.history = a.history.concat([{ stage: a.stage, at: now }]);
    event('hiring', 'muted', U.shortName(a.name) + ' · ' + reason, 'Hiring pipeline', { type: 'applicant', id: a.id });
    Store.commit({ type: 'applicant', id: aid });
    return { ok: true };
  };
  A.recordTest = function (aid, answers) {
    const a = E.applicant(S(), aid), now = Store.now();
    if (!a || a.stage !== 'skills') return fail('Applicant is not at the skills test');
    const score = E.SKILLS_TEST.filter((q) => answers[q.key]).length;
    const critical = E.SKILLS_TEST.filter((q) => q.critical).every((q) => answers[q.key]);
    const pass = critical && score >= 4;
    a.test = { at: now, answers, pass, score };
    Store.state.meta.rev++;
    if (pass) return Object.assign(A.advance(aid), { pass });
    const reason = !answers.choking ? "Couldn't explain choking response" : !answers.sleep ? 'Unsafe sleep-practice answer' : 'Failed baby-care test';
    return Object.assign(A.reject(aid, reason), { pass, reason });
  };
  A.toggleModule = function (aid, key) {
    const a = E.applicant(S(), aid);
    if (!a || a.stage !== 'training') return fail('Applicant is not in training');
    a.modules = Object.assign({}, a.modules, { [key]: !a.modules[key] });
    Store.commit({ type: 'applicant', id: aid });
    return { ok: true };
  };
  A.activate = function (aid, area) {
    const st = S(), a = E.applicant(st, aid), now = Store.now();
    if (!a || a.stage !== 'training') return fail('Only applicants in training can be activated');
    if (E.trainingHours(a) < 48) return fail('Finish all 48 hours of training first');
    let home = area || a.area;
    const homeArea = E.area(st, home);
    if (!homeArea || homeArea.status !== 'live') {
      let best = null, bt = 1e9;
      for (const x of E.liveAreas(st)) { const t = GEO.travelMin(home, x.id); if (t < bt) { bt = t; best = x.id; } }
      if (!best) return fail('Add a live service area first (Settings → Service areas)');
      home = best;
    }
    const skills = ['infant', 'toddler', 'school'];
    if (a.test && a.test.answers.sleep && a.test.answers.bottle) skills.unshift('newborn');
    const policeH = a.history.find((h) => h.stage === 'training');
    const idH = a.history.find((h) => h.stage === 'skills');
    const cg = {
      id: U.newId('CG'), name: a.name, area: home, joinedAt: now, status: 'active', phone: a.phone || '', email: a.email || '',
      age: a.age || null, experienceYears: a.experienceYears || 0, languages: a.languages, skills,
      shifts: shiftsFor('full'), shiftType: 'full', urgentOptIn: true,
      hue: hue(), verification: { idAt: idH ? idH.at : now, policeAt: policeH ? policeH.at : now, trainingHours: 48 },
      notes: '', applicantId: a.id, userId: null, leftAt: null,
    };
    st.caregivers.push(cg);
    a.stage = 'active'; a.activatedAt = now; a.stageAt = now; a.caregiverId = cg.id; a.history = a.history.concat([{ stage: 'active', at: now }]);
    event('hiring', 'good', U.shortName(a.name) + ' is now live in ' + GEO.name(home), '48h trained · police verified', { type: 'caregiver', id: cg.id });
    Store.commit({ type: 'activate', id: cg.id });
    return { ok: true, cg };
  };

  // ---- caregivers ----
  function caregiverFields(o) {
    const st = S();
    const name = clean(o.name, 80);
    if (name.length < 2) return fail('Enter the caregiver’s name');
    if (!E.area(st, o.area)) return fail('Pick a home cluster');
    const skills = E.SKILLS.map((k) => k.key).filter((k) => (o.skills || []).includes(k));
    if (!skills.length) return fail('Pick at least one skill');
    const v = o.verification || {};
    const hours = Math.max(0, Math.min(48, Number(v.trainingHours) || 0));
    const exp = Math.max(0, Math.min(60, Number(o.experienceYears) || 0));
    const age = o.age === '' || o.age == null ? null : Number(o.age);
    if (age != null && !(age >= 16 && age <= 90)) return fail('Age must be between 16 and 90');
    return {
      name, area: o.area, phone: clean(o.phone, 20), email: clean(o.email, 120).toLowerCase(), skills,
      languages: (o.languages || []).map((l) => clean(l, 20)).filter(Boolean).slice(0, 8), experienceYears: exp, age,
      notes: clean(o.notes, 500), verification: { idAt: v.idAt || null, policeAt: v.policeAt || null, trainingHours: hours },
    };
  }
  A.addCaregiver = function (o) {
    const st = S(), now = Store.now();
    const f = caregiverFields(o);
    if (f.error) return f;
    const type = SHIFT_PRESETS[o.shiftType] ? o.shiftType : 'full';
    const cg = Object.assign(f, {
      id: U.newId('CG'), status: 'active', shifts: shiftsFor(type), shiftType: type, urgentOptIn: true, hue: hue(),
      joinedAt: o.joinedAt && isFinite(o.joinedAt) ? o.joinedAt : now, applicantId: null, userId: null, leftAt: null,
    });
    st.caregivers.push(cg);
    event('caregiver', 'good', cg.name + ' added to the team', GEO.name(cg.area), { type: 'caregiver', id: cg.id });
    Store.commit({ type: 'caregiver:new', id: cg.id });
    return { cg };
  };
  A.updateCaregiver = function (cgId, o) {
    const cg = E.cg(S(), cgId);
    if (!cg) return fail('Caregiver not found');
    const f = caregiverFields(Object.assign({}, cg, o));
    if (f.error) return f;
    Object.assign(cg, f);
    Store.commit({ type: 'caregiver', id: cgId });
    return { ok: true };
  };
  A.setShift = function (cgId, wd, from, to) {
    const cg = E.cg(S(), cgId);
    if (!cg) return fail('Caregiver not found');
    const shifts = cg.shifts.slice();
    if (from == null) shifts[wd] = null;
    else {
      from = Number(from); to = Number(to);
      if (!(from >= 6 && to <= 22 && to - from >= 3)) return fail('Shifts must be at least 3 hours, between 6 AM and 10 PM');
      shifts[wd] = [from, to];
    }
    cg.shifts = shifts;
    Store.commit({ type: 'caregiver', id: cgId });
    return { ok: true };
  };
  A.addLeave = function (cgId, from, to, reason) {
    const st = S(), cg = E.cg(st, cgId), now = Store.now();
    from = Number(from); to = Number(to);
    if (!cg) return fail('Caregiver not found');
    if (!(to > from)) return fail('Leave must end after it starts');
    if (!clean(reason)) return fail('Add a reason');
    st.leaves.push({ id: U.newId('LV'), cgId, from, to, reason: clean(reason, 80), createdAt: now });
    let affected = 0;
    for (const b of st.bookings) {
      if (b.cgId !== cgId || (b.status !== 'assigned' && b.status !== 'en_route') || b.start >= to || b.end <= from) continue;
      affected++;
      pushLog(b, { t: now, kind: 'drop', tone: 'critical', who: 'ops', text: U.firstName(cg.name) + ' on leave · ' + reason, feed: false });
      b.prevCgIds = (b.prevCgIds || []).concat([cgId]);
      Object.assign(b, { cgId: null, status: 'unassigned', assignedAt: null, enRouteAt: null, eta: null });
      b.flags = Object.assign({}, b.flags, { needsBackup: true });
    }
    event('caregiver', affected ? 'serious' : 'info', U.firstName(cg.name) + ' on leave · ' + reason, affected ? U.plural(affected, 'visit') + ' need re-matching' : 'No visits affected', { type: 'caregiver', id: cgId });
    Store.commit({ type: 'leave', id: cgId });
    return { ok: true, affected };
  };
  A.removeLeave = function (id) {
    const st = S();
    const i = st.leaves.findIndex((l) => l.id === id);
    if (i < 0) return fail('Leave not found');
    st.leaves.splice(i, 1);
    Store.commit({ type: 'leave' });
    return { ok: true };
  };
  A.setCaregiverStatus = function (cgId, status) {
    const st = S(), cg = E.cg(st, cgId), now = Store.now();
    if (!cg) return fail('Caregiver not found');
    if (status === 'inactive') {
      const future = st.bookings.filter((b) => b.cgId === cgId && (b.status === 'assigned' || b.status === 'en_route'));
      if (future.length) return fail('Re-match ' + U.plural(future.length, 'upcoming visit') + ' first');
      cg.leftAt = now;
    } else cg.leftAt = null;
    cg.status = status;
    Store.commit({ type: 'caregiver', id: cgId });
    return { ok: true };
  };
  A.toggleUrgentOptIn = function (cgId) {
    const cg = E.cg(S(), cgId);
    if (!cg) return fail('Caregiver not found');
    cg.urgentOptIn = !cg.urgentOptIn;
    Store.commit({ type: 'caregiver', id: cgId });
    return { ok: true, on: cg.urgentOptIn };
  };

  // ---- family preferences ----
  A.toggleFavourite = function (fid, cgId) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    if (f.preferredCgIds.includes(cgId)) f.preferredCgIds = f.preferredCgIds.filter((x) => x !== cgId);
    else { f.preferredCgIds = f.preferredCgIds.concat([cgId]); f.blockedCgIds = f.blockedCgIds.filter((x) => x !== cgId); }
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.toggleBlocked = function (fid, cgId) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    if (f.blockedCgIds.includes(cgId)) f.blockedCgIds = f.blockedCgIds.filter((x) => x !== cgId);
    else { f.blockedCgIds = f.blockedCgIds.concat([cgId]); f.preferredCgIds = f.preferredCgIds.filter((x) => x !== cgId); }
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.saveFamilyNotes = function (fid, notes) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    f.notes = clean(notes, 500);
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.markContacted = function (fids) {
    const st = S(), now = Store.now();
    for (const id of fids) { const f = E.family(st, id); if (f) f.contactedAt = now; }
    event('family', 'info', 'Win-back message sent to ' + U.plural(fids.length, 'family', 'families'), 'Retention');
    Store.commit({ type: 'family' });
    return { ok: true };
  };

  // ---- support ----
  A.reply = function (tid, text) {
    const t = E.ticket(S(), tid), now = Store.now();
    text = clean(text, 1000);
    if (!t) return fail('Conversation not found');
    if (!text) return fail('Type a message');
    t.messages = t.messages.concat([{ from: 'ops', text, at: now }]);
    if (!t.firstResponseAt) t.firstResponseAt = now;
    if (t.status === 'resolved') { t.status = 'open'; t.resolvedAt = null; }
    Store.commit({ type: 'ticket', id: tid });
    return { ok: true };
  };
  A.setTicketStatus = function (tid, status) {
    const t = E.ticket(S(), tid), now = Store.now();
    if (!t) return fail('Conversation not found');
    t.status = status;
    t.resolvedAt = status === 'resolved' ? now : null;
    Store.commit({ type: 'ticket', id: tid });
    return { ok: true };
  };
  A.createTicket = function (o) {
    const st = S(), now = Store.now();
    const text = clean(o.text, 1000), subject = clean(o.subject, 120);
    if (!subject) return fail('Add a subject');
    const fam = o.familyId ? E.family(st, o.familyId) : null, cg = o.cgId ? E.cg(st, o.cgId) : null;
    if (!fam && !cg) return fail('Pick who the conversation is with');
    const t = {
      id: U.newId('TK'), createdAt: now, channel: o.channel || 'whatsapp', from: fam ? 'parent' : 'caregiver',
      fromName: U.shortName((fam || cg).name), familyId: fam ? fam.id : null, cgId: cg ? cg.id : null, bookingId: o.bookingId || null,
      type: o.type || 'request', priority: o.priority || 'normal', status: 'open', subject,
      messages: text ? [{ from: fam ? 'parent' : 'caregiver', text, at: now }] : [], firstResponseAt: null, resolvedAt: null,
    };
    st.tickets.push(t);
    Store.commit({ type: 'ticket:new', id: t.id });
    return { t };
  };

  // ---- payouts ----
  A.markPaid = function (cgIds, weekStart) {
    const st = S(), now = Store.now();
    const rows = E.payoutRows(st, weekStart).filter((r) => cgIds.includes(r.cgId) && !r.paid);
    if (!rows.length) return fail('Nothing to pay');
    for (const r of rows) st.payouts.push({ id: U.newId('PO'), cgId: r.cgId, weekStart, amount: r.total, visits: r.visits, paidAt: now, ref: '' });
    event('finance', 'good', 'Marked ' + U.plural(rows.length, 'caregiver') + ' as paid · ' + U.inr(U.sum(rows, (r) => r.total)), 'Week of ' + U.fmtDateShort(weekStart));
    Store.commit({ type: 'payout' });
    return { ok: true, n: rows.length };
  };

  // ---- service areas ----
  A.addArea = function (o) {
    const st = S();
    const name = clean(o.name, 60);
    const lat = Number(o.lat), lon = Number(o.lon);
    if (name.length < 2) return fail('Enter the area name');
    if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) || (lat === 0 && lon === 0)) return fail('Enter a valid latitude and longitude');
    const id = GEO.slug(o.id || name);
    if (id.length < 2) return fail('Use a name with letters or numbers');
    if (st.areas.some((a) => a.id === id)) return fail(name + ' is already on the list');
    const status = ['live', 'next', 'paused'].includes(o.status) ? o.status : 'live';
    st.areas.push({ id, name, short: clean(o.short, 20) || name, lat, lon, status, waitlist: 0, societies: [], launchedAt: status === 'live' ? Store.now() : null });
    GEO.setAreas(st.areas);
    Store.commit({ type: 'area', id });
    return { ok: true, id };
  };
  A.updateArea = function (id, patch) {
    const st = S(), a = E.area(st, id);
    if (!a) return fail('Area not found');
    if (patch.status && !['live', 'next', 'paused'].includes(patch.status)) return fail('Unknown status');
    if (patch.status === 'live' && a.status !== 'live' && !a.launchedAt) a.launchedAt = Store.now();
    if (patch.status) a.status = patch.status;
    if (patch.waitlist != null) { const n = Number(patch.waitlist); if (!(n >= 0)) return fail('Waitlist must be 0 or more'); a.waitlist = Math.round(n); }
    if (patch.name != null) { const n = clean(patch.name, 60); if (n.length < 2) return fail('Enter the area name'); a.name = n; }
    GEO.setAreas(st.areas);
    Store.commit({ type: 'area', id });
    return { ok: true };
  };
  A.removeArea = function (id) {
    const st = S();
    const used = st.caregivers.filter((c) => c.area === id).length + st.families.filter((f) => f.area === id).length + st.bookings.filter((b) => b.area === id).length + st.applicants.filter((a) => a.area === id).length;
    if (used) return fail('Used by ' + U.plural(used, 'record') + '. Pause it instead.');
    const i = st.areas.findIndex((a) => a.id === id);
    if (i < 0) return fail('Area not found');
    st.areas.splice(i, 1);
    GEO.setAreas(st.areas);
    Store.commit({ type: 'area' });
    return { ok: true };
  };

  // ---- settings ----
  A.setSetting = function (path, value) {
    const st = S();
    const parts = path.split('.');
    let obj = st.settings;
    for (let i = 0; i < parts.length - 1; i++) { if (obj[parts[i]] == null) obj[parts[i]] = {}; obj = obj[parts[i]]; }
    const k = parts[parts.length - 1];
    if (typeof obj[k] === 'boolean') obj[k] = !!value;
    else if (typeof obj[k] === 'string' || ['brandName', 'supportPhone', 'timezone'].includes(k)) obj[k] = clean(value, 80);
    else { const n = Number(value); if (!isFinite(n) || n < 0) return fail('Enter a positive number'); obj[k] = n; }
    st.settings = Object.assign({}, st.settings);
    Store.commit({ type: 'settings' });
    return { ok: true };
  };

  Store.exportJSON = () => JSON.stringify(Store.state, null, 1);
})(typeof window !== 'undefined' ? window : globalThis);
