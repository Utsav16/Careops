/* CareOps — state store: persistence (localStorage, synced across tabs), demo clock, and every mutation. */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const U = SN.util, E = SN.engine, GEO = SN.geo;
  const { MIN, HOUR, DAY } = U;

  const ls = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } })();
  const Store = { state: null, key: 'careops-demo', listeners: new Set(), tabId: Math.random().toString(36).slice(2), notice: null, saveError: null };
  SN.store = Store;

  Store.now = () => Date.now() + (Store.state ? Store.state.meta.clockOffset : 0);
  Store.subscribe = (fn) => { Store.listeners.add(fn); return () => Store.listeners.delete(fn); };
  Store.emit = (info) => { for (const fn of Store.listeners) fn(info || {}); };

  Store.init = function (opts) {
    opts = opts || {};
    if (opts.key) Store.key = opts.key;
    let st = null;
    if (ls && !opts.fresh) {
      try { const raw = ls.getItem(Store.key); if (raw) st = JSON.parse(raw); } catch (e) { st = null; }
    }
    const stale = st && st.settings && st.settings.autoRefreshDaily && st.meta.anchorDay !== U.dayKey(Date.now());
    if (st && st.version === SN.seed.VERSION && !stale && Array.isArray(st.bookings)) Store.state = st;
    else { if (st) Store.notice = 'Demo data refreshed for today.'; Store.reseed(opts.demoHour); }
  };

  Store.reseed = function (hour) {
    const real = Date.now();
    const target = U.atHour(real, hour == null ? 10.5 : hour);
    const st = SN.seed.generate({ now: target });
    st.meta.clockOffset = target - real;
    st.meta.anchorDay = U.dayKey(real);
    Store.state = st;
    Store.save();
    Store.emit({ reseed: true });
  };

  Store.save = function () {
    if (!ls) return;
    try { ls.setItem(Store.key, JSON.stringify(Store.state)); Store.saveError = null; }
    catch (e) { Store.saveError = e; }
  };
  Store.commit = function (info) { Store.state.meta.rev++; Store.save(); Store.emit(info); };

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('storage', (e) => {
      if (e.key !== Store.key || !e.newValue) return;
      try { Store.state = JSON.parse(e.newValue); Store.emit({ remote: true }); } catch (err) { /* ignore partial writes */ }
    });
  }

  // Only one open tab drives the field simulation, so tabs never race each other.
  Store.isLeader = function () {
    if (!ls) return true;
    const k = Store.key + ':leader', t = Date.now();
    let cur = null;
    try { cur = JSON.parse(ls.getItem(k) || 'null'); } catch (e) { cur = null; }
    if (!cur || cur.id === Store.tabId || t - cur.t > 8000) {
      try { ls.setItem(k, JSON.stringify({ id: Store.tabId, t })); } catch (e) { /* ignore */ }
      return true;
    }
    return false;
  };

  const S = () => Store.state;
  const B = (id) => E.booking(S(), id);
  const fail = (msg) => ({ error: msg });
  const pushLog = (b, entry) => { (b.log || (b.log = [])).push(entry); };
  const rnd = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function event(kind, tone, text, sub, ref) {
    const st = S();
    st.events.push({ id: 'EV-' + st.meta.next.event++, t: Store.now(), kind, tone, text, sub: sub || '', ref: ref || null });
    if (st.events.length > 400) st.events.splice(0, st.events.length - 400);
  }
  function randomChecklist(b) {
    const kids = E.children(S(), b);
    const young = kids.length ? Math.min.apply(null, kids.map((c) => E.ageMonths(c.dob, b.start))) : 24;
    const acts = E.ACTIVITIES.slice().sort(() => Math.random() - 0.5).slice(0, 2);
    return { fed: true, nap: b.hours >= 6 || young < 24, diaper: young < 36, activities: acts, note: '' };
  }

  // ---------------- simulation tick ----------------
  Store.tick = function (force) {
    const st = S();
    if (!st || !st.settings.autoSim) return false;
    if (!force && !Store.isLeader()) return false;
    const now = Store.now();
    let changed = 0;
    for (const d of [U.addDays(now, -1), now]) {
      for (const b of E.dayList(st, d)) {
        for (let i = 0; i < 4; i++) {
          const step = E.simStep(st, b, now);
          if (!step) break;
          Object.assign(b, step);
          changed++;
          if (step.status === 'completed') {
            b.payout = E.payout(st.settings, b.hours);
            b.checklist = b.checklist || randomChecklist(b);
            if (!b.rating && Math.random() < 0.5) { b.rating = Math.random() < 0.85 ? 5 : 4; b.ratedAt = now; }
          }
        }
      }
    }
    if (changed) Store.commit({ type: 'tick', quiet: true });
    return changed > 0;
  };

  // ---------------- actions ----------------
  const A = (Store.actions = {});

  A.createFamily = function (o) {
    const st = S(), now = Store.now();
    const name = String(o.name || '').trim(), child = String(o.childName || '').trim();
    const months = Number(o.childAgeMonths);
    if (!name) return fail('Enter the parent’s name');
    if (!child) return fail('Enter the child’s name');
    if (!isFinite(months) || months < 0 || months > 144) return fail('Child age must be 0–144 months');
    const area = E.area(st, o.area);
    if (!area || area.status !== 'live') return fail('Pick a live cluster');
    const id = 'FM-' + String(st.meta.next.family++).padStart(4, '0');
    const society = String(o.society || '').trim() || GEO.byId[area.id].societies[0];
    const f = {
      id, name, partner: '', area: area.id, society, address: society + ', ' + GEO.name(area.id), joinedAt: now,
      children: [{ id: id + '-1', name: child, dob: now - months * 30.44 * DAY }],
      phone: o.phone || '', hue: Math.floor(Math.random() * 360), language: o.language || 'English',
      source: o.source || 'Added by ops', notes: String(o.notes || '').trim(), preferredCgIds: [], blockedCgIds: [],
    };
    st.families.push(f);
    Store.commit({ type: 'family:new', id });
    return { f };
  };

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
    const careType = E.careTypeForChildren(kids, start);
    const urgent = E.isUrgent(now, start);
    const b = {
      id: 'BK-' + st.meta.next.booking++, familyId: f.id, childIds: kids.map((c) => c.id), area: f.area,
      start, end: start + hours * HOUR, hours, careType, urgent, status: 'unassigned', cgId: null, createdAt: now,
      channel: o.channel || 'app', visitCode: String(1000 + Math.floor(Math.random() * 9000)),
      price: E.price(st.settings, hours, { urgent, careType, kids: kids.length }), payout: E.payout(st.settings, hours),
      notes: String(o.notes || '').trim().slice(0, 300), flags: {}, log: [], sim: {},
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
    b.flags = Object.assign(b.flags || {}, { needsBackup: false });
    if (b.sim) b.sim.hold = false;
    Store.commit({ type: 'assign', id: b.id });
    return { ok: true };
  };

  A.autoAssign = function (ids) {
    const st = S(), now = Store.now();
    const res = E.planAutoAssign(st, now, ids);
    for (const p of res.plan) {
      const backup = !!(p.b.flags && p.b.flags.needsBackup);
      Object.assign(p.b, { cgId: p.cg.id, status: 'assigned', assignedAt: now, assignedBy: backup ? 'backup' : 'auto', enRouteAt: null, eta: null });
      p.b.flags = Object.assign(p.b.flags || {}, { needsBackup: false });
      if (p.b.sim) p.b.sim.hold = false;
    }
    if (res.plan.length) event('dispatch', 'good', 'Auto-assigned ' + U.plural(res.plan.length, 'booking'), res.failed.length ? res.failed.length + ' still need attention' : 'Every request matched');
    Store.commit({ type: 'autoassign' });
    return res;
  };

  A.startTravel = function (bid) {
    const b = B(bid);
    if (!b || b.status !== 'assigned') return fail('Only assigned visits can start travel');
    b.status = 'en_route'; b.enRouteAt = Store.now();
    if (b.sim) b.sim.hold = false;
    Store.commit({ type: 'travel', id: bid });
    return { ok: true };
  };

  A.reportDelay = function (bid, minutes, by) {
    const b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('Delay can only be reported before check-in');
    if (b.status === 'assigned') { b.status = 'en_route'; b.enRouteAt = now; }
    b.eta = now + Number(minutes) * MIN;
    if (b.sim) b.sim.hold = false;
    pushLog(b, { t: now, kind: 'delay', tone: 'serious', who: by || 'caregiver', text: 'Delay reported · new ETA ' + U.fmtTime(b.eta) });
    Store.commit({ type: 'delay', id: bid });
    return { ok: true };
  };

  A.checkIn = function (bid, code, by) {
    const b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('This visit is not waiting for check-in');
    if (b.start - now > 60 * MIN) return fail('Check-in opens 1 hour before the visit');
    if (String(code || '').trim() !== b.visitCode) {
      pushLog(b, { t: now, kind: 'code', tone: 'serious', who: by || 'caregiver', text: 'Wrong visit code entered' });
      Store.commit({ type: 'code', id: bid, quiet: true });
      return fail('That code doesn’t match. Ask the parent for the 4-digit visit code in their app.');
    }
    if (!b.enRouteAt) b.enRouteAt = now;
    b.status = 'checked_in'; b.checkInAt = now; b.eta = null;
    if (b.sim) b.sim.hold = false;
    Store.commit({ type: 'checkin', id: bid });
    return { ok: true, late: Math.round((now - b.start) / MIN) };
  };

  A.complete = function (bid, checklist) {
    const b = B(bid), now = Store.now();
    if (!b || b.status !== 'checked_in') return fail('Only live visits can be completed');
    b.status = 'completed'; b.completedAt = now;
    b.checklist = checklist || randomChecklist(b);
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
    b.flags = Object.assign(b.flags || {}, { needsBackup: false });
    Store.commit({ type: 'cancel', id: bid });
    return { ok: true };
  };

  A.drop = function (bid, reason, by) {
    const st = S(), b = B(bid), now = Store.now();
    if (!b || (b.status !== 'assigned' && b.status !== 'en_route')) return fail('Only upcoming visits can be dropped');
    const cg = E.cg(st, b.cgId);
    b.prevCgIds = (b.prevCgIds || []).concat([b.cgId]);
    pushLog(b, { t: now, kind: 'drop', tone: 'critical', who: by || 'caregiver', text: U.firstName(cg.name) + ' dropped · ' + reason });
    Object.assign(b, { cgId: null, status: 'unassigned', assignedAt: null, enRouteAt: null, eta: null });
    b.flags = Object.assign(b.flags || {}, { needsBackup: true });
    if (b.sim) b.sim.hold = false;
    event('dispatch', 'critical', U.firstName(cg.name) + ' can’t make the ' + U.fmtTime(b.start) + ' visit', reason + ' · backup needed', { type: 'booking', id: b.id });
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
    b.price += extra * st.settings.extraHourRate;
    b.payout = E.payout(st.settings, hours);
    pushLog(b, { t: now, kind: 'extend', tone: 'info', who: 'ops', text: 'Extended by ' + extra + 'h · now until ' + U.fmtTime(b.end) });
    Store.commit({ type: 'extend', id: bid });
    return { ok: true };
  };

  A.rate = function (bid, stars, review) {
    const b = B(bid);
    stars = Number(stars);
    if (!b || b.status !== 'completed') return fail('Only completed visits can be rated');
    if (!(stars >= 1 && stars <= 5)) return fail('Pick 1–5 stars');
    b.rating = stars; b.review = String(review || '').trim().slice(0, 300); b.ratedAt = Store.now();
    Store.commit({ type: 'rate', id: bid });
    return { ok: true };
  };

  A.simulateIncoming = function () {
    const st = S(), now = Store.now();
    const live = new Set(E.liveAreas(st).map((a) => a.id));
    const fams = st.families.filter((f) => live.has(f.area));
    for (let tries = 0; tries < 20; tries++) {
      const f = rnd(fams);
      const sameDay = Math.random() < 0.55 && U.hourOf(now) < 17.5;
      let start;
      if (sameDay) start = Math.ceil((now + (70 + Math.random() * 150) * MIN) / (30 * MIN)) * 30 * MIN;
      else start = U.atHour(U.addDays(now, 1), rnd([8, 8.5, 9, 9.5, 10, 13.5, 14, 16, 17]));
      let hours = rnd([3, 3, 6, 9]);
      while (U.hourOf(start) + hours > 22 && hours > 3) hours -= 3;
      if (U.hourOf(start) + hours > 22 || U.hourOf(start) < 7) continue;
      const kids = f.children.length > 1 && Math.random() < 0.6 ? [f.children[0]] : f.children;
      const res = A.createBooking({ familyId: f.id, childIds: kids.map((c) => c.id), start, hours, channel: Math.random() < 0.55 ? 'whatsapp' : 'app' });
      if (res.b) return res;
    }
    return fail('Could not create a sample booking');
  };

  // ---- hiring ----
  A.addApplicant = function (o) {
    const st = S(), now = Store.now();
    const name = String(o.name || '').trim();
    if (!name) return fail('Enter the applicant’s name');
    if (!E.area(st, o.area)) return fail('Pick an area');
    if (!E.SOURCES.includes(o.source)) return fail('Pick a source');
    const a = {
      id: 'AP-' + String(st.meta.next.applicant++).padStart(4, '0'), name, phone: String(o.phone || '').trim(), area: o.area, source: o.source,
      appliedAt: now, stage: 'screen', stageAt: now, history: [{ stage: 'screen', at: now }],
      languages: o.languages && o.languages.length ? o.languages : ['Kannada'], experienceYears: Number(o.experienceYears) || 0, age: Number(o.age) || 30,
      modules: {}, test: null, reason: null, notes: String(o.notes || '').trim(),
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
    a.stage = next; a.stageAt = now; a.history.push({ stage: next, at: now });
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
    a.stageAt = now; a.history.push({ stage: a.stage, at: now });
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
    a.modules[key] = !a.modules[key];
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
      let best = 'hsr', bt = 1e9;
      for (const x of E.liveAreas(st)) { const t = GEO.travelMin(home, x.id); if (t < bt) { bt = t; best = x.id; } }
      home = best;
    }
    const skills = ['infant', 'toddler', 'school'];
    if (a.test && a.test.answers.sleep && a.test.answers.bottle) skills.unshift('newborn');
    const policeH = a.history.find((h) => h.stage === 'training');
    const idH = a.history.find((h) => h.stage === 'skills');
    const cg = {
      id: 'CG-' + U.pad2(st.meta.next.caregiver++), name: a.name, area: home, joinedAt: now, status: 'active', phone: a.phone,
      age: a.age, experienceYears: a.experienceYears, languages: a.languages, skills,
      shifts: [null, [8, 20], [8, 20], [8, 20], [8, 20], [8, 20], [9, 17]], shiftType: 'full', urgentOptIn: true, quality: 0.9,
      hue: Math.floor(Math.random() * 360), verification: { idAt: idH ? idH.at : now, policeAt: policeH ? policeH.at : now, trainingHours: 48 },
      notes: '', applicantId: a.id,
    };
    st.caregivers.push(cg);
    a.stage = 'active'; a.activatedAt = now; a.stageAt = now; a.caregiverId = cg.id; a.history.push({ stage: 'active', at: now });
    event('hiring', 'good', U.shortName(a.name) + ' is now live in ' + GEO.name(home), '48h trained · police verified', { type: 'caregiver', id: cg.id });
    Store.commit({ type: 'activate', id: cg.id });
    return { ok: true, cg };
  };

  // ---- caregivers ----
  A.setShift = function (cgId, wd, from, to) {
    const cg = E.cg(S(), cgId);
    if (!cg) return fail('Caregiver not found');
    if (from == null) cg.shifts[wd] = null;
    else {
      from = Number(from); to = Number(to);
      if (!(from >= 6 && to <= 22 && to - from >= 3)) return fail('Shifts must be at least 3 hours, between 6 AM and 10 PM');
      cg.shifts[wd] = [from, to];
    }
    Store.commit({ type: 'caregiver', id: cgId });
    return { ok: true };
  };
  A.addLeave = function (cgId, from, to, reason) {
    const st = S(), cg = E.cg(st, cgId), now = Store.now();
    from = Number(from); to = Number(to);
    if (!cg) return fail('Caregiver not found');
    if (!(to > from)) return fail('Leave must end after it starts');
    if (!String(reason || '').trim()) return fail('Add a reason');
    st.leaves.push({ id: 'LV-' + st.meta.next.leave++, cgId, from, to, reason: String(reason).trim(), createdAt: now });
    let affected = 0;
    for (const b of st.bookings) {
      if (b.cgId !== cgId || (b.status !== 'assigned' && b.status !== 'en_route') || b.start >= to || b.end <= from) continue;
      affected++;
      pushLog(b, { t: now, kind: 'drop', tone: 'critical', who: 'ops', text: U.firstName(cg.name) + ' on leave · ' + reason, feed: false });
      b.prevCgIds = (b.prevCgIds || []).concat([cgId]);
      Object.assign(b, { cgId: null, status: 'unassigned', assignedAt: null, enRouteAt: null, eta: null });
      b.flags = Object.assign(b.flags || {}, { needsBackup: true });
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

  // ---- families ----
  A.toggleFavourite = function (fid, cgId) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    const i = f.preferredCgIds.indexOf(cgId);
    if (i >= 0) f.preferredCgIds.splice(i, 1); else { f.preferredCgIds.push(cgId); f.blockedCgIds = f.blockedCgIds.filter((x) => x !== cgId); }
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.toggleBlocked = function (fid, cgId) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    const i = f.blockedCgIds.indexOf(cgId);
    if (i >= 0) f.blockedCgIds.splice(i, 1); else { f.blockedCgIds.push(cgId); f.preferredCgIds = f.preferredCgIds.filter((x) => x !== cgId); }
    Store.commit({ type: 'family', id: fid });
    return { ok: true };
  };
  A.saveFamilyNotes = function (fid, notes) {
    const f = E.family(S(), fid);
    if (!f) return fail('Family not found');
    f.notes = String(notes || '').trim().slice(0, 500);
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
  A.reply = function (tid, text, from) {
    const t = E.ticket(S(), tid), now = Store.now();
    text = String(text || '').trim();
    if (!t) return fail('Conversation not found');
    if (!text) return fail('Type a message');
    from = from || 'ops';
    t.messages.push({ from, text: text.slice(0, 1000), at: now });
    if (from === 'ops' && !t.firstResponseAt) t.firstResponseAt = now;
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
    const text = String(o.text || '').trim(), subject = String(o.subject || '').trim();
    if (!subject) return fail('Add a subject');
    const fam = o.familyId ? E.family(st, o.familyId) : null, cg = o.cgId ? E.cg(st, o.cgId) : null;
    if (!fam && !cg) return fail('Pick who the conversation is with');
    const t = {
      id: 'TK-' + st.meta.next.ticket++, createdAt: now, channel: o.channel || 'whatsapp', from: fam ? 'parent' : 'caregiver',
      fromName: U.shortName((fam || cg).name), familyId: fam ? fam.id : null, cgId: cg ? cg.id : null, bookingId: o.bookingId || null,
      type: o.type || 'request', priority: o.priority || 'normal', status: 'open', subject: subject.slice(0, 120),
      messages: text ? [{ from: fam ? 'parent' : 'caregiver', text: text.slice(0, 1000), at: now }] : [], firstResponseAt: null, resolvedAt: null,
    };
    st.tickets.push(t);
    event('support', t.priority === 'high' ? 'serious' : 'info', 'New ' + E.CHANNELS[t.channel] + ' message · ' + t.fromName, t.subject, { type: 'ticket', id: t.id });
    Store.commit({ type: 'ticket:new', id: t.id });
    return { t };
  };

  // ---- payouts ----
  A.markPaid = function (cgIds, weekStart) {
    const st = S(), now = Store.now();
    const rows = E.payoutRows(st, weekStart).filter((r) => cgIds.includes(r.cgId) && !r.paid);
    if (!rows.length) return fail('Nothing to pay');
    for (const r of rows) st.payouts.push({ id: 'PO-' + st.meta.next.payout++, cgId: r.cgId, weekStart, amount: r.total, visits: r.visits, paidAt: now, ref: 'UPI-' + Math.floor(100000 + Math.random() * 900000) });
    event('finance', 'good', 'Paid ' + U.plural(rows.length, 'caregiver') + ' · ' + U.inr(U.sum(rows, (r) => r.total)), 'Week of ' + U.fmtDateShort(weekStart));
    Store.commit({ type: 'payout' });
    return { ok: true, n: rows.length };
  };

  // ---- settings & demo controls ----
  A.setSetting = function (path, value) {
    const st = S();
    const parts = path.split('.');
    let obj = st.settings;
    for (let i = 0; i < parts.length - 1; i++) { obj = obj[parts[i]]; if (!obj) return fail('Unknown setting'); }
    const k = parts[parts.length - 1];
    if (!(k in obj)) return fail('Unknown setting');
    if (typeof obj[k] === 'boolean') obj[k] = !!value;
    else { const n = Number(value); if (!isFinite(n) || n < 0) return fail('Enter a positive number'); obj[k] = n; }
    Store.commit({ type: 'settings' });
    return { ok: true };
  };
  A.jump = function (minutes) {
    const st = S();
    st.meta.clockOffset += Number(minutes) * MIN;
    Store.tick(true);
    Store.commit({ type: 'clock' });
    return { ok: true };
  };
  A.useRealClock = function () {
    const st = S();
    if (st.meta.clockOffset > 0) return fail('The demo clock is ahead of real time — reset the demo instead');
    st.meta.clockOffset = 0;
    Store.tick(true);
    Store.commit({ type: 'clock' });
    return { ok: true };
  };

  Store.exportJSON = () => JSON.stringify(Store.state);
  Store.importJSON = function (text) {
    let st;
    try { st = JSON.parse(text); } catch (e) { return fail('That file is not valid JSON'); }
    const ok = st && st.version === SN.seed.VERSION && Array.isArray(st.bookings) && Array.isArray(st.caregivers) && Array.isArray(st.families) && st.settings && st.meta;
    if (!ok) return fail('That file is not a CareOps export');
    st.settings.autoRefreshDaily = false;
    Store.state = st;
    Store.save();
    Store.emit({ reseed: true });
    return { ok: true };
  };
})(typeof window !== 'undefined' ? window : globalThis);
