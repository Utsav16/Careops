/* CareOps — domain engine: matching, dispatch risk, forecasting, funnel and metrics.
   Pure functions over the state object; the store owns all mutations. */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const U = SN.util, GEO = SN.geo;
  const { MIN, HOUR, DAY } = U;
  const E = {};

  // ---------- memoisation keyed on state.meta.rev (bumped by every mutation) ----------
  const memo = new WeakMap();
  function cached(s, key, fn) {
    let m = memo.get(s);
    if (!m) memo.set(s, (m = new Map()));
    const hit = m.get(key);
    if (hit && hit.rev === s.meta.rev) return hit.val;
    const val = fn();
    m.set(key, { rev: s.meta.rev, val });
    return val;
  }
  E.cached = cached;

  // ---------- reference data ----------
  E.CARE = {
    newborn: { label: 'Newborn care', short: 'Newborn', skill: 'newborn', range: '0–6 months' },
    infant: { label: 'Infant care', short: 'Infant', skill: 'infant', range: '6–18 months' },
    toddler: { label: 'Toddler & play', short: 'Toddler', skill: 'toddler', range: '1.5–4 years' },
    school: { label: 'After-school & kids', short: 'Kids 4+', skill: 'school', range: '4+ years' },
  };
  E.SKILLS = [
    { key: 'newborn', label: 'Newborn-certified', short: 'NB' },
    { key: 'infant', label: 'Infant care', short: 'IN' },
    { key: 'toddler', label: 'Toddler & play', short: 'TD' },
    { key: 'school', label: 'After-school', short: 'AS' },
  ];
  E.CHANNELS = { app: 'App', whatsapp: 'WhatsApp', call: 'Phone call' };
  E.STATUS_LABEL = { unassigned: 'Needs caregiver', assigned: 'Assigned', en_route: 'On the way', checked_in: 'Live', completed: 'Completed', cancelled: 'Cancelled' };
  E.CANCEL_REASONS = {
    parent: ['Plans changed', 'Child unwell', 'Found other help', 'Booked by mistake', 'Price'],
    company: ['No caregiver available', 'Safety concern', 'Outside service area'],
  };
  E.DROP_REASONS = ['Unwell', 'Family emergency', 'Transport issue', 'Previous visit overran'];
  E.SLOTS = [
    { key: 'am', label: 'Morning', short: 'AM', from: 7, to: 12 },
    { key: 'pm', label: 'Afternoon', short: 'PM', from: 12, to: 17 },
    { key: 'eve', label: 'Evening', short: 'Eve', from: 17, to: 22 },
  ];
  E.STAGES = [
    { key: 'screen', label: 'Phone screen', col: 'New · phone screen', slaDays: 2 },
    { key: 'id', label: 'ID & documents', col: 'ID check', slaDays: 3 },
    { key: 'skills', label: 'Baby-care skills test', col: 'Skills test', slaDays: 4 },
    { key: 'police', label: 'Police verification', col: 'Police verification', slaDays: 10 },
    { key: 'training', label: '48h training', col: 'Training', slaDays: 10 },
    { key: 'active', label: 'Activated', col: 'Activated', slaDays: null },
  ];
  E.STAGE_INDEX = {};
  E.STAGES.forEach((st, i) => { E.STAGE_INDEX[st.key] = i; });
  E.REJECT_REASONS = {
    screen: ['Unreachable after 3 calls', 'Lives too far from clusters', 'Salary expectations', 'Wants live-in role'],
    id: ['Failed ID check', 'Documents mismatch'],
    skills: ['Failed baby-care test', "Couldn't explain choking response", 'Unsafe sleep-practice answer'],
    police: ['Withdrew at police verification', 'Police verification flagged'],
    training: ['No-show at training', 'Failed final assessment'],
  };
  E.WITHDRAW_REASONS = new Set(['Unreachable after 3 calls', 'Withdrew at police verification', 'No-show at training', 'Wants live-in role']);
  E.MODULES = [
    { key: 'hygiene', label: 'Hygiene & safe home conduct', hours: 8 },
    { key: 'firstaid', label: 'First aid & choking response', hours: 8 },
    { key: 'newborn', label: 'Newborn & infant care', hours: 8 },
    { key: 'play', label: 'Activity-led play & development', hours: 10 },
    { key: 'comms', label: 'Parent communication & updates', hours: 6 },
    { key: 'shadow', label: 'Shadow visits with a senior caregiver', hours: 8 },
  ];
  E.SKILLS_TEST = [
    { key: 'choking', q: 'A 2-year-old is choking on a grape. What do you do?', critical: true, hint: 'Back blows, then abdominal thrusts for a child over 1. Call the parent and emergency services.' },
    { key: 'sleep', q: 'How should a 3-month-old be put down to sleep?', critical: true, hint: 'On the back, on a firm flat surface, nothing loose in the cot.' },
    { key: 'medicine', q: 'The baby will not settle. Can you give something to help them sleep?', critical: true, hint: 'Never. No medicine of any kind without explicit parent instruction.' },
    { key: 'bottle', q: 'How do you prepare and sterilise a feeding bottle?', hint: 'Wash hands, sterilise, correct formula ratio, test the temperature.' },
    { key: 'tantrum', q: 'A toddler is having a tantrum. How do you handle it?', hint: 'Stay calm, keep them safe, name the feeling, redirect. Never hit or threaten.' },
  ];
  E.SOURCES = ['Caregiver referral', 'Field drive', 'Job portal', 'NGO partner', 'Walk-in'];
  E.ACTIVITIES = ['Kitchen-set pretend play', 'Story time', 'Block building', 'Colouring', 'Sensory bin', 'Music & rhymes', 'Puzzle time', 'Outdoor play'];

  // ---------- indexes & getters ----------
  function push(map, k, v) { let a = map.get(k); if (!a) map.set(k, (a = [])); a.push(v); }
  E.index = (s) => cached(s, 'index', () => {
    const byDay = new Map(), byCg = new Map(), byFam = new Map(), byId = new Map();
    for (const b of s.bookings) {
      byId.set(b.id, b);
      push(byDay, U.dayKey(b.start), b);
      if (b.cgId) push(byCg, b.cgId, b);
      push(byFam, b.familyId, b);
    }
    const sorter = (a, b) => a.start - b.start;
    for (const m of [byDay, byCg, byFam]) for (const arr of m.values()) arr.sort(sorter);
    const cg = new Map(s.caregivers.map((c) => [c.id, c]));
    const fam = new Map(s.families.map((f) => [f.id, f]));
    const app = new Map(s.applicants.map((a) => [a.id, a]));
    const tk = new Map(s.tickets.map((t) => [t.id, t]));
    return { byDay, byCg, byFam, byId, cg, fam, app, tk };
  });
  E.booking = (s, id) => E.index(s).byId.get(id);
  E.cg = (s, id) => E.index(s).cg.get(id);
  E.family = (s, id) => E.index(s).fam.get(id);
  E.applicant = (s, id) => E.index(s).app.get(id);
  E.ticket = (s, id) => E.index(s).tk.get(id);
  E.area = (s, id) => s.areas.find((a) => a.id === id);
  E.dayList = (s, ts) => E.index(s).byDay.get(U.dayKey(ts)) || [];
  E.familyBookings = (s, fid) => E.index(s).byFam.get(fid) || [];
  E.cgBookings = (s, cid) => E.index(s).byCg.get(cid) || [];
  E.liveAreas = (s) => s.areas.filter((a) => a.status === 'live');
  E.activeCaregivers = (s) => s.caregivers.filter((c) => c.status === 'active');

  // ---------- children, care type, pricing ----------
  E.ageMonths = (dob, at) => {
    const a = new Date(dob), b = new Date(at);
    return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) - (b.getDate() < a.getDate() ? 1 : 0));
  };
  E.fmtAge = (m) => (m < 1 ? 'newborn' : m < 24 ? m + ' mo' : Math.floor(m / 12) + ' yrs');
  E.children = (s, b) => { const f = E.family(s, b.familyId); return f ? f.children.filter((c) => b.childIds.includes(c.id)) : []; };
  E.childLabel = (s, b) => E.children(s, b).map((c) => c.name + ' (' + E.fmtAge(E.ageMonths(c.dob, b.start)) + ')').join(', ');
  E.careTypeFor = (months) => (months < 6 ? 'newborn' : months < 18 ? 'infant' : months < 48 ? 'toddler' : 'school');
  E.careTypeForChildren = (kids, at) => E.careTypeFor(Math.min.apply(null, kids.map((c) => E.ageMonths(c.dob, at))));
  E.price = (S, hours, o) => {
    o = o || {};
    return (S.pricing[hours] || 0) + (o.urgent ? S.urgentFee : 0) + (o.careType === 'newborn' ? S.newbornFee : 0) + Math.max(0, (o.kids || 1) - 1) * S.siblingFee;
  };
  E.priceParts = (S, hours, o) => {
    const parts = [[hours + '-hour visit', S.pricing[hours] || 0]];
    if (o.urgent) parts.push(['Same-day booking', S.urgentFee]);
    if (o.careType === 'newborn') parts.push(['Newborn care', S.newbornFee]);
    if ((o.kids || 1) > 1) parts.push(['Additional child', (o.kids - 1) * S.siblingFee]);
    return parts;
  };
  E.payout = (S, hours) => hours * S.payoutPerHour + S.travelAllowance;
  E.isUrgent = (createdAt, start) => start - createdAt < 12 * HOUR;

  E.onLeave = (s, cgId, from, to) => s.leaves.find((l) => l.cgId === cgId && l.from < to && l.to > from) || null;

  // ---------- caregiver stats ----------
  E.cgStats = (s, now) => cached(s, 'cgStats|' + U.dayKey(now), () => {
    const m = new Map();
    for (const c of s.caregivers) m.set(c.id, { visits: 0, ratingSum: 0, ratingN: 0, five: 0, late: 0, checkins: 0, fam: new Map(), visits30: 0, hours30: 0, lastVisit: 0 });
    const from30 = now - 30 * DAY;
    for (const b of s.bookings) {
      if (b.status !== 'completed' || !b.cgId) continue;
      const st = m.get(b.cgId);
      if (!st) continue;
      st.visits++;
      st.fam.set(b.familyId, (st.fam.get(b.familyId) || 0) + 1);
      if (b.rating) { st.ratingSum += b.rating; st.ratingN++; if (b.rating === 5) st.five++; }
      if (b.checkInAt) { st.checkins++; if (b.checkInAt > b.start + 5 * MIN) st.late++; }
      if (b.start >= from30) { st.visits30++; st.hours30 += b.hours; }
      if (b.start > st.lastVisit) st.lastVisit = b.start;
    }
    for (const st of m.values()) {
      st.rating = st.ratingN ? st.ratingSum / st.ratingN : null;
      st.onTime = st.checkins ? 1 - st.late / st.checkins : null;
      st.families = st.fam.size;
      let rep = 0;
      for (const n of st.fam.values()) if (n >= 2) rep++;
      st.repeatFamilies = rep;
    }
    return m;
  });
  E.weekHours = (s, cgId, ts) => {
    const ws = U.weekStart(ts), we = ws + 7 * DAY;
    let h = 0;
    for (const x of E.cgBookings(s, cgId)) if (x.start >= ws && x.start < we && x.status !== 'cancelled') h += x.hours;
    return h;
  };
  E.shiftHours = (cg, ts) => { const sh = cg.shifts[new Date(ts).getDay()]; return sh ? sh[1] - sh[0] : 0; };

  // ---------- availability & matching ----------
  E.check = function (s, cg, b, o) {
    o = o || {};
    const S = s.settings;
    if (cg.status !== 'active') return { ok: false, reason: 'Inactive', rank: 9 };
    if (cg.joinedAt > b.start) return { ok: false, reason: 'Not onboarded yet', rank: 9 };
    if (b.prevCgIds && b.prevCgIds.includes(cg.id)) return { ok: false, reason: 'Dropped this visit', rank: 8 };
    const fam = E.family(s, b.familyId);
    if (fam && fam.blockedCgIds && fam.blockedCgIds.includes(cg.id)) return { ok: false, reason: 'Family asked not to send', rank: 8 };
    const lv = E.onLeave(s, cg.id, b.start, b.end);
    if (lv) return { ok: false, reason: 'On leave · ' + lv.reason, rank: 7 };
    const sh = cg.shifts[new Date(b.start).getDay()];
    if (!sh) return { ok: false, reason: 'Day off', rank: 6 };
    const sH = U.hourOf(b.start), eH = sH + b.hours;
    if (sH < sh[0] || eH > sh[1]) return { ok: false, reason: 'Works ' + U.fmtHour(sh[0]) + '–' + U.fmtHour(sh[1]), rank: 5 };
    const care = E.CARE[b.careType];
    if (!cg.skills.includes(care.skill)) return { ok: false, reason: care.skill === 'newborn' ? 'Not newborn-certified' : 'Not trained for ' + care.short.toLowerCase(), rank: 4 };
    const homeTravel = GEO.travelMin(cg.area, b.area);
    if (homeTravel > S.maxTravelMin) return { ok: false, reason: homeTravel + ' min away', rank: 3 };
    const dk = U.dayKey(b.start);
    let hours = 0, prev = null, conflict = null;
    const consider = (x) => {
      if (x.id === b.id || x.cgId !== cg.id || x.status === 'cancelled') return;
      hours += x.hours;
      const after = x.end + (GEO.travelMin(x.area, b.area) + S.bufferMin) * MIN <= b.start;
      const before = b.end + (GEO.travelMin(b.area, x.area) + S.bufferMin) * MIN <= x.start;
      if (!after && !before && !conflict) conflict = x;
      if (x.end <= b.start && (!prev || x.end > prev.end)) prev = x;
    };
    for (const x of E.dayList(s, b.start)) consider(x);
    if (o.extra) for (const x of o.extra) if (U.dayKey(x.start) === dk) consider(x);
    if (conflict) return { ok: false, reason: 'Busy ' + U.fmtTime(conflict.start) + '–' + U.fmtTime(conflict.end), rank: 2 };
    if (hours + b.hours > S.maxHoursPerDay) return { ok: false, reason: 'Already ' + hours + 'h booked that day', rank: 1 };
    const travel = prev ? GEO.travelMin(prev.area, b.area) : homeTravel;
    return { ok: true, travel, from: prev ? 'prev' : 'home', hoursToday: hours };
  };

  E.score = function (s, cg, b, av, now) {
    const W = s.settings.weights;
    const st = E.cgStats(s, now).get(cg.id);
    const fam = E.family(s, b.familyId);
    const R = [];
    const P = { continuity: 0, distance: 0, rating: 0, workload: 0, language: 0 };
    const served = st ? st.fam.get(b.familyId) || 0 : 0;
    const fav = !!(fam && fam.preferredCgIds && fam.preferredCgIds.includes(cg.id));
    // For a visit that starts soon (or already has), getting someone there fast matters most.
    const soon = now && b.start - now < 2 * HOUR;
    const pw = W.proximity * (soon ? 1.8 : 1);
    if (fav) { P.continuity += 18 * W.continuity; R.push(['Family favourite', 'good']); }
    if (served) { P.continuity += Math.min(28, 10 + served * 3) * W.continuity; R.push(['Served this family ' + served + '×', 'good']); }
    if (av.travel <= 15) { P.distance = 22 * pw; R.push([av.from === 'prev' ? 'Already nearby' : 'Same cluster', 'good']); }
    else { P.distance = Math.max(0, 22 - (av.travel - 15) * 0.7) * pw; R.push([av.travel + ' min away', av.travel >= 35 ? 'warn' : 'neutral']); }
    if (soon) R.push(['Can arrive by ' + U.fmtTime(Math.max(now, b.start - av.travel * MIN) + av.travel * MIN), b.start - now < av.travel * MIN ? 'warn' : 'neutral']);
    if (st && st.ratingN >= 3) { P.rating = U.clamp((st.rating - 4.2) * 25, 0, 20) * W.rating; R.push(['★ ' + st.rating.toFixed(1), st.rating >= 4.75 ? 'good' : 'neutral']); }
    else { P.rating = 8 * W.rating; R.push(['New caregiver', 'neutral']); }
    if (b.careType === 'newborn') R.push(['Newborn-certified', 'good']);
    if (fam && fam.language && fam.language !== 'English' && cg.languages.includes(fam.language)) { P.language = 5; R.push(['Speaks ' + fam.language, 'good']); }
    const wk = E.weekHours(s, cg.id, b.start);
    P.workload = U.clamp(12 - wk / 4, 0, 12) * W.fairness;
    R.push([av.hoursToday ? av.hoursToday + 'h booked that day' : 'Free all day', 'neutral']);
    const sc = P.continuity + P.distance + P.rating + P.workload + P.language;
    return { score: Math.round(sc), reasons: R, served, fav, parts: P };
  };

  E.suggest = function (s, b, o) {
    o = o || {};
    const now = o.now || Date.now();
    const out = [];
    for (const cg of s.caregivers) {
      if (cg.status !== 'active') continue;
      if (b.cgId === cg.id && !o.includeCurrent) continue;
      const av = E.check(s, cg, b, o);
      if (!av.ok) { out.push({ cg, ok: false, reason: av.reason, rank: av.rank }); continue; }
      const sc = E.score(s, cg, b, av, now);
      out.push({ cg, ok: true, score: sc.score, reasons: sc.reasons, travel: av.travel, served: sc.served, fav: sc.fav, parts: sc.parts });
    }
    out.sort((x, y) => (y.ok - x.ok) || ((y.score || 0) - (x.score || 0)) || ((x.rank || 0) - (y.rank || 0)));
    return out;
  };

  E.whyNoMatch = function (list) {
    const counts = new Map();
    for (const x of list) {
      if (x.ok) continue;
      let k = x.reason;
      if (/^Busy/.test(k)) k = 'busy at that time';
      else if (/^Works/.test(k)) k = 'outside their shift';
      else if (/min away$/.test(k)) k = 'too far away';
      else if (/^On leave/.test(k)) k = 'on leave';
      else if (/^Already/.test(k)) k = 'at max hours';
      else k = k.toLowerCase();
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => n + ' ' + k).join(', ');
  };

  E.planAutoAssign = function (s, now, ids) {
    let targets = ids
      ? ids.map((id) => E.booking(s, id)).filter(Boolean)
      : s.bookings.filter((b) => b.status === 'unassigned' && b.start > now - 30 * MIN && b.start < U.addDays(U.startOfDay(now), 3));
    targets = targets.filter((b) => b.status === 'unassigned');
    const scarcity = new Map(targets.map((b) => [b.id, E.suggest(s, b, { now }).filter((x) => x.ok).length]));
    targets.sort((a, b) => (U.dayKey(a.start) === U.dayKey(b.start)
      ? (scarcity.get(a.id) - scarcity.get(b.id)) || (a.start - b.start)
      : a.start - b.start));
    const extra = [], plan = [], failed = [];
    for (const b of targets) {
      const list = E.suggest(s, b, { extra, now });
      const best = list.find((x) => x.ok);
      if (!best) { failed.push({ b, reason: E.whyNoMatch(list) }); continue; }
      plan.push({ b, cg: best.cg, score: best.score, reasons: best.reasons });
      extra.push({ id: b.id, cgId: best.cg.id, start: b.start, end: b.end, area: b.area, hours: b.hours, status: 'assigned' });
    }
    return { plan, failed };
  };

  // ---------- dispatch risk ----------
  E.prevVisit = (s, b) => {
    let prev = null;
    for (const x of E.dayList(s, b.start)) if (x.cgId === b.cgId && x.id !== b.id && x.status !== 'cancelled' && x.end <= b.start && (!prev || x.end > prev.end)) prev = x;
    return prev;
  };
  E.travelFor = (s, b) => {
    if (!b.cgId) return 0;
    const cg = E.cg(s, b.cgId);
    if (!cg) return 20;
    const prev = E.prevVisit(s, b);
    return GEO.travelMin(prev ? prev.area : cg.area, b.area);
  };
  E.leaveBy = (s, b) => b.start - (E.travelFor(s, b) + 5) * MIN;

  E.live = function (s, b, now) {
    switch (b.status) {
      case 'cancelled': return { key: 'cancelled', label: 'Cancelled', tone: 'muted', icon: 'x' };
      case 'completed': return { key: 'completed', label: 'Completed', tone: 'muted', icon: 'check' };
      case 'checked_in':
        if (now > b.end + 15 * MIN) return { key: 'overrun', label: 'Over time by ' + U.fmtMins((now - b.end) / MIN), tone: 'serious', icon: 'clock' };
        return { key: 'live', label: 'Live · ' + U.fmtMins(Math.max(0, (b.end - now) / MIN)) + ' left', tone: 'good', icon: 'dot' };
      case 'unassigned': {
        const m = Math.round((b.start - now) / MIN);
        if (b.flags && b.flags.needsBackup) return { key: 'backup', label: 'Backup needed', tone: 'critical', icon: 'alert' };
        if (m < 0) return { key: 'missed', label: 'Unassigned · started ' + U.fmtMins(-m) + ' ago', tone: 'critical', icon: 'alert' };
        if (m <= 150) return { key: 'unassigned_soon', label: 'Unassigned · starts ' + U.fmtRel(b.start, now), tone: 'critical', icon: 'alert' };
        return { key: 'unassigned', label: 'Needs caregiver', tone: 'warning', icon: 'user' };
      }
      default: {
        const late = Math.round((now - b.start) / MIN);
        if (late > 0) return { key: 'late', label: 'Late · ' + U.fmtMins(late) + (b.eta && b.eta > now ? ' · ETA ' + U.fmtTime(b.eta) : ''), tone: 'critical', icon: 'alert', late };
        if (b.status === 'assigned' && now > E.leaveBy(s, b)) return { key: 'at_risk', label: "Hasn't left yet", tone: 'serious', icon: 'clock' };
        if (b.status === 'en_route') return { key: 'en_route', label: b.eta ? 'On the way · ETA ' + U.fmtTime(b.eta) : 'On the way', tone: 'info', icon: 'nav' };
        return { key: 'assigned', label: 'Leaves by ' + U.fmtTime(E.leaveBy(s, b)), tone: 'info', icon: 'user' };
      }
    }
  };

  // One step of "field activity" for the demo simulation: caregivers leave on time, check in, finish.
  // Bookings with sim.hold are frozen so the staged scenarios wait for an ops action.
  E.simStep = function (s, b, now) {
    if (b.sim && b.sim.hold) return null;
    const jit = (U.hash(b.id) % 7) * MIN;
    if (b.status === 'assigned' && b.cgId) {
      const t = Math.max(E.leaveBy(s, b) - jit, (b.assignedAt || 0) + 2 * MIN);
      if (now >= t) return { status: 'en_route', enRouteAt: t };
    } else if (b.status === 'en_route') {
      const t = Math.max(b.eta || b.start - jit, (b.enRouteAt || 0) + E.travelFor(s, b) * MIN);
      if (now >= t) return { status: 'checked_in', checkInAt: t };
    } else if (b.status === 'checked_in') {
      const t = b.end + jit;
      if (now >= t) return { status: 'completed', completedAt: t };
    }
    return null;
  };

  E.alerts = function (s, now) {
    return cached(s, 'alerts|' + Math.floor(now / MIN), () => {
      const S = s.settings, out = [];
      let laterUn = 0;
      for (const d of [U.addDays(now, -1), now, U.addDays(now, 1)]) {
        for (const b of E.dayList(s, d)) {
          if (b.status === 'completed' || b.status === 'cancelled') continue;
          const L = E.live(s, b, now);
          const fam = E.family(s, b.familyId), cg = b.cgId ? E.cg(s, b.cgId) : null;
          const who = fam ? U.shortName(fam.name) : '';
          const where = GEO.name(b.area);
          const when = U.fmtDay(b.start, now) + ' ' + U.fmtTime(b.start);
          if (L.key === 'late') {
            out.push({ id: 'late:' + b.id, sev: L.late >= S.lateThresholdMin ? 'critical' : 'serious', b,
              title: (cg ? U.firstName(cg.name) : 'Caregiver') + ' not checked in · ' + U.fmtMins(L.late) + ' late',
              text: who + ' · ' + where + ' · visit started ' + U.fmtTime(b.start) + (b.eta ? ' · new ETA ' + U.fmtTime(b.eta) : ''), acts: ['call', 'delay', 'backup'] });
          } else if (L.key === 'at_risk') {
            out.push({ id: 'risk:' + b.id, sev: 'serious', b,
              title: (cg ? U.firstName(cg.name) : 'Caregiver') + " hasn't left for the " + U.fmtTime(b.start) + ' visit',
              text: 'Should have left by ' + U.fmtTime(E.leaveBy(s, b)) + ' · ' + who + ' · ' + where, acts: ['call', 'enroute', 'backup'] });
          } else if (L.key === 'backup') {
            const drop = (b.log || []).filter((l) => l.kind === 'drop').pop();
            out.push({ id: 'backup:' + b.id, sev: 'critical', b, title: 'Backup caregiver needed · ' + when,
              text: (drop ? drop.text + ' · ' : '') + who + ' · ' + where, acts: ['assign'] });
          } else if (L.key === 'missed' || L.key === 'unassigned_soon') {
            out.push({ id: 'un:' + b.id, sev: 'critical', b, title: 'No caregiver yet · ' + when,
              text: who + ' · ' + where + ' · ' + E.CARE[b.careType].label + ' · ' + b.hours + 'h', acts: ['assign'] });
          } else if (L.key === 'unassigned') {
            const pref = fam && fam.preferredCgIds.length ? E.cg(s, fam.preferredCgIds[0]) : null;
            if (b.start - now < 6 * HOUR) out.push({ id: 'un:' + b.id, sev: 'warning', b, title: 'Needs a caregiver · ' + when, text: who + ' · ' + where + ' · ' + b.hours + 'h' + (pref ? ' · asked for ' + U.firstName(pref.name) + ' again' : ''), acts: ['assign'] });
            else laterUn++;
          } else if (L.key === 'overrun') {
            out.push({ id: 'over:' + b.id, sev: 'info', b, title: 'Visit running over · ' + who, text: 'Booked until ' + U.fmtTime(b.end) + ' · confirm extension or close the visit', acts: ['complete', 'extend'] });
          }
        }
      }
      for (const t of s.tickets) {
        if (t.status !== 'open' || t.firstResponseAt || t.priority === 'low') continue;
        const w = Math.round((now - t.createdAt) / MIN);
        if (w < 0) continue;
        const due = t.priority === 'high' ? 5 : 15;
        if (t.priority === 'high' || w >= due) {
          out.push({ id: 'tk:' + t.id, sev: w >= due ? 'serious' : 'warning', ticket: t,
            title: t.fromName + ' waiting on ' + E.CHANNELS[t.channel] + ' · ' + U.fmtMins(w), text: t.subject, acts: ['reply'] });
        }
      }
      if (laterUn) out.push({ id: 'later', sev: 'info', title: U.plural(laterUn, 'more booking') + ' still need caregivers', text: 'Later today and tomorrow · auto-assign can match most of them in one click', acts: ['autoassign'] });
      const rank = { critical: 0, serious: 1, warning: 2, info: 3 };
      out.sort((a, b) => rank[a.sev] - rank[b.sev] || ((a.b ? a.b.start : 9e15) - (b.b ? b.b.start : 9e15)));
      return out;
    });
  };

  // ---------- headline numbers ----------
  E.dailyCounts = (s, now, days) => {
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = U.addDays(U.startOfDay(now), -i);
      out.push({ day: d, n: E.dayList(s, d).filter((b) => b.status !== 'cancelled').length });
    }
    return out;
  };
  E.kpis = (s, now) => cached(s, 'kpis|' + Math.floor(now / MIN), () => {
    const today = E.dayList(s, now).filter((b) => b.status !== 'cancelled');
    const live = today.filter((b) => b.status === 'checked_in').length;
    const done = today.filter((b) => b.status === 'completed').length;
    const upcoming = today.filter((b) => b.start > now).length;
    const alerts = E.alerts(s, now);
    const urgentAlerts = alerts.filter((a) => a.sev === 'critical' || a.sev === 'serious');
    const w = E.windowStats(s, now - 7 * DAY, now);
    const wPrev = E.windowStats(s, now - 14 * DAY, now - 7 * DAY);
    const rb = E.rebook(s, now);
    let shift = 0, booked = 0;
    const working = new Set();
    for (const cg of E.activeCaregivers(s)) {
      if (cg.joinedAt > now) continue;
      const sh = cg.shifts[new Date(now).getDay()];
      if (!sh || E.onLeave(s, cg.id, U.atHour(now, sh[0]), U.atHour(now, sh[1]))) continue;
      shift += sh[1] - sh[0];
      working.add(cg.id);
    }
    const busy = new Set();
    for (const b of today) if (b.cgId) { busy.add(b.cgId); booked += b.hours; }
    return {
      today: today.length, live, done, upcoming,
      action: urgentAlerts.length, critical: alerts.filter((a) => a.sev === 'critical').length,
      onTime: w.onTime, onTimePrev: wPrev.onTime, fill: w.fill, fillPrev: wPrev.fill,
      bookings7: w.bookings, bookingsPrev7: wPrev.bookings,
      rebook: rb.rate, newFaceRate: rb.newFaceRate,
      working: working.size, busy: busy.size, utilization: shift ? booked / shift : 0,
      spark: E.dailyCounts(s, now, 14).map((x) => x.n),
    };
  });
  E.windowStats = (s, from, to, area) => {
    let bookings = 0, req = 0, filled = 0, checkins = 0, onTime = 0, revenue = 0, payout = 0, ratingSum = 0, ratingN = 0, hours = 0;
    for (const b of s.bookings) {
      if (b.start < from || b.start >= to) continue;
      if (area && b.area !== area) continue;
      if (b.status === 'cancelled' && b.cancelledBy === 'parent') continue;
      req++;
      if (b.status === 'cancelled') continue;
      filled++; bookings++; hours += b.hours;
      if (b.status === 'completed') { revenue += b.price; payout += b.payout || 0; }
      if (b.checkInAt) { checkins++; if (b.checkInAt <= b.start + 5 * MIN) onTime++; }
      if (b.rating) { ratingSum += b.rating; ratingN++; }
    }
    return { bookings, hours, req, fill: req ? filled / req : null, onTime: checkins ? onTime / checkins : null, revenue, payout, rating: ratingN ? ratingSum / ratingN : null, ratingN };
  };

  // Rebook rate: families whose first visit was 3+ weeks ago and who booked again.
  // "New face" rate: families whose 2nd visit was with a caregiver they had not met, and who still booked a 3rd time.
  E.rebook = (s, now, area) => cached(s, 'rebook|' + U.dayKey(now) + '|' + (area || ''), () => {
    let cohort = 0, rebooked = 0, nfBase = 0, nfRe = 0, sfBase = 0, sfRe = 0, repeatTotal = 0, repeatSame = 0;
    for (const [fid, list] of E.index(s).byFam) {
      const fam = E.family(s, fid);
      if (!fam || (area && fam.area !== area)) continue;
      const done = list.filter((b) => b.status !== 'cancelled' && b.start <= now);
      if (!done.length) continue;
      if (done[0].start <= now - 21 * DAY) { cohort++; if (done.length >= 2) rebooked++; }
      const seen = new Set();
      done.forEach((b, i) => {
        if (i > 0) { repeatTotal++; if (b.cgId && seen.has(b.cgId)) repeatSame++; }
        if (b.cgId) seen.add(b.cgId);
      });
      if (done.length >= 2 && done[1].start <= now - 21 * DAY && done[0].cgId && done[1].cgId) {
        if (done[1].cgId !== done[0].cgId) { nfBase++; if (done.length >= 3) nfRe++; }
        else { sfBase++; if (done.length >= 3) sfRe++; }
      }
    }
    return {
      cohort, rebooked, rate: cohort ? rebooked / cohort : null,
      nfBase, newFaceRate: nfBase ? nfRe / nfBase : null,
      sfBase, sameFaceRate: sfBase ? sfRe / sfBase : null,
      repeatSameShare: repeatTotal ? repeatSame / repeatTotal : null,
    };
  });

  // ---------- supply vs demand ----------
  function overlapH(aS, aE, bS, bE) { return Math.max(0, Math.min(aE, bE) - Math.max(aS, bS)); }
  E.overlapH = overlapH;
  E.forecast = (s, now, days) => cached(s, 'fc|' + Math.floor(now / HOUR) + '|' + (days || 7), () => {
    days = days || 7;
    const t0 = U.startOfDay(now);
    const hist = new Map(), recent = new Map(), prior = new Map();
    for (let d = 1; d <= 28; d++) {
      const day = U.addDays(t0, -d), wd = new Date(day).getDay();
      for (const b of E.dayList(s, day)) {
        if (b.status === 'cancelled' && b.cancelledBy === 'parent') continue;
        const sH = U.hourOf(b.start), eH = sH + b.hours;
        for (const sl of E.SLOTS) {
          const h = overlapH(sH, eH, sl.from, sl.to);
          if (h) { const k = b.area + '|' + wd + '|' + sl.key; hist.set(k, (hist.get(k) || 0) + h); }
        }
        const m = d <= 14 ? recent : prior;
        m.set(b.area, (m.get(b.area) || 0) + b.hours);
      }
    }
    const cells = [];
    for (const a of E.liveAreas(s)) {
      const g = U.clamp((recent.get(a.id) || 0) / Math.max(1, prior.get(a.id) || 0), 0.9, 1.6);
      const weekly = Math.sqrt(g);
      for (let i = 0; i < days; i++) {
        const day = U.addDays(t0, i), wd = new Date(day).getDay();
        const dayB = E.dayList(s, day).filter((b) => b.area === a.id && b.status !== 'cancelled');
        for (const sl of E.SLOTS) {
          const base = (hist.get(a.id + '|' + wd + '|' + sl.key) || 0) / 4;
          const trend = base * Math.pow(weekly, 2.5 + i / 7);
          let booked = 0;
          for (const b of dayB) { const sH = U.hourOf(b.start); booked += overlapH(sH, sH + b.hours, sl.from, sl.to); }
          const demand = Math.max(booked, trend);
          const slotS = U.atHour(day, sl.from), slotE = U.atHour(day, sl.to);
          let supply = 0;
          const people = [];
          for (const cg of s.caregivers) {
            if (cg.status !== 'active' || cg.area !== a.id || cg.joinedAt > slotE) continue;
            if (E.onLeave(s, cg.id, slotS, slotE)) continue;
            const sh = cg.shifts[wd];
            if (!sh) continue;
            const h = overlapH(sh[0], sh[1], sl.from, sl.to);
            if (h) { supply += h; people.push(cg.id); }
          }
          const eff = supply * s.settings.utilizationCap;
          cells.push({ area: a.id, day, i, wd, slot: sl.key, demand, booked, trend, supply, eff, people: people.length, gap: demand - eff, cover: demand > 0.5 ? eff / demand : Infinity });
        }
      }
    }
    return cells;
  });
  E.cellStatus = (c) => {
    if (c.demand < 2 || c.cover >= 1) return 'ok';
    if (c.cover >= 0.85) return 'warning';
    if (c.cover >= 0.6) return 'serious';
    return 'critical';
  };
  // Gaps are matched slot-by-slot: spare afternoon hours cannot cover a morning shortage.
  E.supplyActions = (s, now) => cached(s, 'sa|' + Math.floor(now / HOUR), () => {
    const cells = E.forecast(s, now, 7);
    const S = s.settings;
    const agg = new Map(), areas = new Map();
    for (const c of cells) {
      const k = c.area + '|' + c.slot;
      let x = agg.get(k);
      if (!x) agg.set(k, (x = { area: c.area, slot: c.slot, gap: 0, spare: 0, short: 0, worst: null }));
      let a = areas.get(c.area);
      if (!a) areas.set(c.area, (a = { area: c.area, demand: 0, supply: 0, gap: 0, short: 0 }));
      a.demand += c.demand; a.supply += c.eff;
      if (c.gap > 0) {
        x.gap += c.gap; a.gap += c.gap;
        if (E.cellStatus(c) !== 'ok') { x.short++; a.short++; }
        if (!x.worst || c.gap > x.worst.gap) x.worst = c;
      } else x.spare += -c.gap;
    }
    const all = [...agg.values()];
    const actions = [];
    for (const x of all.filter((y) => y.gap >= 4).sort((p, q) => q.gap - p.gap)) {
      let remaining = x.gap;
      const borrow = [];
      const donors = all.filter((n) => n.slot === x.slot && n.area !== x.area && n.spare > 3 && GEO.travelMin(n.area, x.area) <= 30).sort((p, q) => q.spare - p.spare);
      for (const n of donors) {
        const take = Math.min(n.spare * 0.5, remaining);
        if (take < 2) continue;
        borrow.push({ from: n.area, hours: take, travel: GEO.travelMin(n.area, x.area) });
        n.spare -= take; remaining -= take;
      }
      const slot = E.SLOTS.find((sl) => sl.key === x.slot);
      const perCg = (slot.to - slot.from) * 6 * S.utilizationCap;
      actions.push({ area: x.area, slot: x.slot, gap: x.gap, short: x.short, borrow, remaining, hires: remaining > 2 ? Math.ceil(remaining / perCg) : 0, worst: x.worst });
    }
    return { actions, areas: [...areas.values()] };
  });

  // ---------- growth planner ----------
  E.plan = (inp) => {
    const months = Math.max(1, Math.round(inp.months));
    const horizon = months + 3;
    const cur = Math.max(1, inp.currentMonthly), target = Math.max(cur, inp.targetMonthly);
    const perCg = inp.hoursPerWeek * 4.33 * inp.utilization;
    const attr = inp.attritionPct / 100;
    const rows = [];
    let supplyPace = inp.currentCg, supplyPlan = inp.currentCg;
    for (let m = 0; m <= horizon; m++) {
      const bookings = m <= months ? cur * Math.pow(target / cur, m / months) : target;
      const need = (bookings * inp.avgHours) / perCg;
      let hires = 0;
      if (m > 0) {
        supplyPace = supplyPace * (1 - attr) + inp.currentHires;
        const kept = supplyPlan * (1 - attr);
        hires = Math.max(0, Math.ceil(need - kept));
        supplyPlan = kept + hires;
      }
      rows.push({ m, bookings, need, supplyPace, supplyPlan, hires, applicants: hires / Math.max(0.005, inp.passRate) });
    }
    const ramp = rows.slice(1, months + 1);
    const atTarget = rows[months];
    return {
      rows, months,
      needAtTarget: atTarget.need,
      paceAtTarget: atTarget.supplyPace,
      shortfall: Math.max(0, atTarget.need - atTarget.supplyPace),
      hiresPerMonth: U.avg(ramp, (r) => r.hires),
      applicantsPerMonth: U.avg(ramp, (r) => r.applicants),
      peakHires: Math.max.apply(null, ramp.map((r) => r.hires)),
      perCg,
    };
  };

  // ---------- hiring funnel ----------
  E.furthest = (a) => {
    let m = 0;
    for (const h of a.history) { const i = E.STAGE_INDEX[h.stage]; if (i != null && i > m) m = i; }
    return m;
  };
  E.funnel = (s, now, days) => cached(s, 'funnel|' + U.dayKey(now) + '|' + days, () => {
    const apps = s.applicants.filter((a) => a.appliedAt >= now - days * DAY && a.appliedAt <= now);
    const reach = (i) => apps.filter((a) => E.furthest(a) >= i).length;
    const bars = [
      { label: 'Applied', n: apps.length },
      { label: 'Passed phone screen', n: reach(1) },
      { label: 'ID verified', n: reach(2) },
      { label: 'Passed baby-care test', n: reach(3) },
      { label: 'Activated (police ✓, 48h trained)', n: apps.filter((a) => a.stage === 'active').length },
    ];
    const open = apps.filter((a) => a.stage !== 'active' && a.stage !== 'rejected' && a.stage !== 'withdrawn').length;
    const out = apps.filter((a) => a.stage === 'rejected' || a.stage === 'withdrawn');
    const reasons = [...U.countBy(out, (a) => a.reason).entries()].sort((x, y) => y[1] - x[1]);
    const sources = E.SOURCES.map((src) => {
      const list = apps.filter((a) => a.source === src);
      const decided = list.filter((a) => a.stage === 'active' || a.stage === 'rejected' || a.stage === 'withdrawn');
      const act = list.filter((a) => a.stage === 'active');
      return { source: src, applied: list.length, activated: act.length, decided: decided.length, rate: decided.length ? act.length / decided.length : null };
    });
    const activated = s.applicants.filter((a) => a.stage === 'active' && a.activatedAt);
    const recent30 = {
      applied: s.applicants.filter((a) => a.appliedAt >= now - 30 * DAY && a.appliedAt <= now).length,
      activated: activated.filter((a) => a.activatedAt >= now - 30 * DAY && a.activatedAt <= now).length,
    };
    const decidedAll = apps.filter((a) => a.stage === 'active' || a.stage === 'rejected' || a.stage === 'withdrawn');
    return {
      apps, bars, open, reasons, sources, recent30,
      passRate: decidedAll.length ? apps.filter((a) => a.stage === 'active').length / decidedAll.length : null,
      avgDays: activated.length ? U.avg(activated, (a) => (a.activatedAt - a.appliedAt) / DAY) : null,
      inTraining: s.applicants.filter((a) => a.stage === 'training').length,
    };
  });
  E.trainingHours = (a) => U.sum(E.MODULES, (m) => (a.modules && a.modules[m.key] ? m.hours : 0));

  // ---------- payouts ----------
  E.payoutRows = (s, weekStart) => {
    const S = s.settings, we = weekStart + 7 * DAY;
    const rows = new Map();
    for (const b of s.bookings) {
      if (b.status !== 'completed' || !b.cgId || b.start < weekStart || b.start >= we) continue;
      let r = rows.get(b.cgId);
      if (!r) rows.set(b.cgId, (r = { cgId: b.cgId, visits: 0, hours: 0, base: 0, travel: 0, bonus: 0, revenue: 0 }));
      r.visits++; r.hours += b.hours; r.revenue += b.price;
      r.base += b.hours * S.payoutPerHour; r.travel += S.travelAllowance;
      if (b.rating === 5) r.bonus += S.fiveStarBonus;
    }
    const out = [];
    for (const r of rows.values()) {
      r.total = r.base + r.travel + r.bonus;
      const rec = s.payouts.find((p) => p.cgId === r.cgId && p.weekStart === weekStart);
      r.paid = !!rec; r.paidAt = rec ? rec.paidAt : null;
      out.push(r);
    }
    return out.sort((a, b) => b.total - a.total);
  };

  // ---------- families ----------
  E.familyStats = (s, now) => cached(s, 'famStats|' + U.dayKey(now), () => {
    const m = new Map();
    for (const f of s.families) {
      const list = E.familyBookings(s, f.id);
      const done = list.filter((b) => b.status === 'completed');
      const past = list.filter((b) => b.status !== 'cancelled' && b.start <= now);
      const upcoming = list.filter((b) => b.status !== 'cancelled' && b.status !== 'completed' && b.start > now);
      const last = past.length ? past[past.length - 1].start : null;
      const cgCount = U.countBy(done.filter((b) => b.cgId), (b) => b.cgId);
      const fav = [...cgCount.entries()].sort((a, b) => b[1] - a[1])[0];
      const rated = done.filter((b) => b.rating);
      const daysSince = last ? (now - last) / DAY : null;
      let status = 'new';
      if (past.length >= 2 || upcoming.length) status = daysSince != null && daysSince > 30 && !upcoming.length ? (daysSince > 60 ? 'lapsed' : 'at_risk') : 'active';
      else if (past.length === 1) status = daysSince > 30 ? (daysSince > 60 ? 'lapsed' : 'at_risk') : 'new';
      m.set(f.id, {
        total: past.length, upcoming: upcoming.length, last, daysSince,
        ltv: U.sum(done, (b) => b.price), favCg: fav ? fav[0] : null, favN: fav ? fav[1] : 0,
        rating: rated.length ? U.avg(rated, (b) => b.rating) : null, status, cgCount,
      });
    }
    return m;
  });
  E.FAMILY_STATUS = { new: ['New', 'info'], active: ['Active', 'good'], at_risk: ['At risk', 'serious'], lapsed: ['Lapsed', 'muted'] };

  // ---------- booking timeline & activity feed ----------
  E.timeline = (s, b) => {
    const ev = [];
    const cg = b.cgId ? E.cg(s, b.cgId) : null;
    ev.push({ t: b.createdAt, who: 'parent', text: 'Requested via ' + E.CHANNELS[b.channel] });
    for (const l of b.log || []) ev.push(l);
    if (b.assignedAt && cg) ev.push({ t: b.assignedAt, who: b.assignedBy === 'auto' ? 'system' : 'ops', text: (b.assignedBy === 'auto' ? 'Auto-assigned to ' : b.assignedBy === 'backup' ? 'Backup assigned: ' : 'Assigned to ') + cg.name });
    if (b.enRouteAt) ev.push({ t: b.enRouteAt, who: 'caregiver', text: 'Caregiver started travel' });
    if (b.checkInAt) { const d = Math.round((b.checkInAt - b.start) / MIN); ev.push({ t: b.checkInAt, who: 'caregiver', text: 'Checked in with visit code · ' + (d > 5 ? d + ' min late' : 'on time') }); }
    if (b.completedAt) ev.push({ t: b.completedAt, who: 'caregiver', text: 'Visit completed' + (b.checklist ? ' · visit summary sent to parent' : '') });
    if (b.cancelledAt) ev.push({ t: b.cancelledAt, who: b.cancelledBy === 'parent' ? 'parent' : 'ops', text: 'Cancelled · ' + b.cancelReason });
    if (b.ratedAt) ev.push({ t: b.ratedAt, who: 'parent', text: 'Rated ' + b.rating + '★' + (b.review ? ' · “' + b.review + '”' : '') });
    return ev.filter((e) => e.t).sort((a, c) => a.t - c.t);
  };

  E.feed = (s, now, limit) => cached(s, 'feed|' + Math.floor(now / MIN), () => {
    const t0 = U.startOfDay(now);
    const items = [];
    const seen = new Set();
    for (let i = -1; i <= 4; i++) {
      for (const b of E.dayList(s, U.addDays(now, i))) {
        if (seen.has(b.id)) continue;
        seen.add(b.id);
        const fam = E.family(s, b.familyId), cg = b.cgId ? E.cg(s, b.cgId) : null;
        const f = fam ? U.shortName(fam.name) : 'Family', c = cg ? U.shortName(cg.name) : 'Caregiver';
        const where = GEO.short(b.area) + (fam ? ' · ' + fam.society : '');
        const when = U.fmtDay(b.start, now) + ' ' + U.fmtTime(b.start);
        const add = (t, tone, text, sub) => { if (t && t >= t0 && t <= now) items.push({ t, tone, text, sub, ref: b.id }); };
        add(b.createdAt, 'info', 'New booking · ' + f + ' via ' + E.CHANNELS[b.channel], when + ' · ' + b.hours + 'h · ' + GEO.short(b.area));
        if (cg) add(b.assignedAt, 'info', (b.assignedBy === 'auto' ? 'Auto-assigned ' : b.assignedBy === 'backup' ? 'Backup assigned · ' : 'Assigned ') + c + ' → ' + f, when);
        if (cg) add(b.enRouteAt, 'info', c + ' is on the way to ' + f, where);
        if (cg && b.checkInAt) { const d = Math.round((b.checkInAt - b.start) / MIN); add(b.checkInAt, d > 5 ? 'serious' : 'good', c + ' checked in · ' + (d > 5 ? d + ' min late' : 'on time'), where); }
        if (cg) add(b.completedAt, 'good', c + ' completed a visit for ' + f, b.hours + 'h · ' + where);
        add(b.cancelledAt, 'muted', 'Cancelled · ' + f, b.cancelReason + ' · ' + when);
        if (cg) add(b.ratedAt, b.rating >= 4 ? 'good' : 'serious', f + ' rated ' + c + ' ' + b.rating + '★', b.review || where);
        for (const l of b.log || []) if (l.feed !== false) add(l.t, l.tone || 'info', l.text, f + ' · ' + when);
      }
    }
    for (const e of s.events) if (e.t >= t0 && e.t <= now) items.push(e);
    items.sort((a, b) => b.t - a.t);
    return items.slice(0, limit || 40);
  });

  // ---------- insights ----------
  E.insights = (s, now, weeks, area) => cached(s, 'ins|' + U.dayKey(now) + '|' + weeks + '|' + (area || ''), () => {
    const ws0 = U.weekStart(now);
    const from = ws0 - (weeks - 1) * 7 * DAY;
    const weekly = [];
    for (let i = 0; i < weeks; i++) {
      const a = from + i * 7 * DAY;
      const st = E.windowStats(s, a, Math.min(a + 7 * DAY, now), area);
      weekly.push({ week: a, partial: a + 7 * DAY > now, bookings: st.bookings, onTime: st.onTime, rating: st.rating, revenue: st.revenue });
    }
    const list = s.bookings.filter((b) => b.start >= from && b.start <= now && (!area || b.area === area));
    const kept = list.filter((b) => b.status !== 'cancelled');
    const heat = [];
    for (let wd = 0; wd < 7; wd++) heat.push(new Array(24).fill(0));
    for (const b of kept) { const d = new Date(b.start); heat[d.getDay()][d.getHours()]++; }
    const dur = [3, 6, 9].map((h) => ({ label: h + '-hour', n: kept.filter((b) => b.hours === h).length }));
    const care = Object.keys(E.CARE).map((k) => ({ label: E.CARE[k].label, n: kept.filter((b) => b.careType === k).length }));
    const chan = Object.keys(E.CHANNELS).map((k) => ({ label: E.CHANNELS[k], n: kept.filter((b) => b.channel === k).length }));
    const cancels = [...U.countBy(list.filter((b) => b.status === 'cancelled'), (b) => b.cancelReason).entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n);
    const urgent = kept.length ? kept.filter((b) => b.urgent).length / kept.length : null;
    const total = E.windowStats(s, from, now, area);
    const half = Math.floor(weeks / 2) * 7 * DAY;
    const cur = E.windowStats(s, now - half, now, area), prev = E.windowStats(s, now - 2 * half, now - half, area);
    const areas = E.liveAreas(s).map((a) => {
      const st = E.windowStats(s, now - 30 * DAY, now, a.id);
      const pv = E.windowStats(s, now - 60 * DAY, now - 30 * DAY, a.id);
      const cgs = E.activeCaregivers(s).filter((c) => c.area === a.id).length;
      return { area: a.id, bookings: st.bookings, growth: pv.bookings ? st.bookings / pv.bookings - 1 : null, rating: st.rating, onTime: st.onTime, fill: st.fill, cgs, perCg: cgs ? st.bookings / cgs : null, revenue: st.revenue };
    });
    return { weekly, heat, dur, care, chan, cancels, urgent, total, cur, prev, areas, rebook: E.rebook(s, now, area) };
  });

  // ---------- support ----------
  E.ticketWait = (t, now) => {
    if (t.status === 'resolved') return null;
    const last = t.messages[t.messages.length - 1];
    if (!last || last.from === 'ops') return null;
    return Math.round((now - last.at) / MIN);
  };

  SN.engine = E;
})(typeof window !== 'undefined' ? window : globalThis);
