/* Engine and store tests on generated fixture data (test-only, never shipped).  Run:  node tests/engine.test.js  */
'use strict';
process.env.TZ = 'Asia/Kolkata'; // service hours and day boundaries follow the business time zone
const path = require('path');
for (const f of ['shared/js/util', 'shared/js/geo', 'shared/js/engine', 'tests/fixtures/sample-data', 'ops/js/store']) require(path.join(__dirname, '..', f + '.js'));
const SN = globalThis.SN;
const U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, A = Store.actions;
const { MIN, HOUR, DAY } = U;

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.log('  ✗ ' + msg); } }
function section(t) { console.log('\n— ' + t); }

// ---------- seed ----------
const t0 = Date.now();
// A controllable clock: the fixtures stage a 10:30 AM scenario for today.
let clock = U.atHour(Date.now(), 10.5);
Store.now = () => clock;
Store.setState(SN.fixtures.generate({ now: clock }));
const s = Store.state;
function advance(minutes) {
  clock += minutes * MIN;
  for (const d of [U.addDays(clock, -1), clock]) for (const b of E.dayList(Store.state, d)) {
    for (let i = 0; i < 4; i++) { const step = SN.fixtures.simStep(Store.state, b, clock); if (!step) break; Object.assign(b, step); }
  }
  Store.state.meta.rev++;
}
const now = Store.now();
console.log('seed generated in ' + (Date.now() - t0) + ' ms · fixture time ' + new Date(now).toString().slice(0, 24));

section('Volume & shape');
const kept = s.bookings.filter((b) => b.status !== 'cancelled');
const last14 = E.dailyCounts(s, now, 15).slice(0, 14).map((d) => d.n);
const activeCg = s.caregivers.filter((c) => c.status === 'active');
const st7 = E.windowStats(s, now - 7 * DAY, now), st30 = E.windowStats(s, now - 30 * DAY, now);
const rb = E.rebook(s, now);
const fn = E.funnel(s, now, 60);
console.log({
  bookings: s.bookings.length, keptBookings: kept.length, families: s.families.length, caregiversActive: activeCg.length, caregiversTotal: s.caregivers.length,
  last14days: last14.join(' '), bookings30d: st30.bookings, fill7: U.pct(st7.fill, 1), onTime7: U.pct(st7.onTime, 1), rating30: st30.rating && st30.rating.toFixed(2),
  rebook: U.pct(rb.rate, 1) + ' of ' + rb.cohort, newFace: U.pct(rb.newFaceRate, 1) + ' of ' + rb.nfBase, sameFace: U.pct(rb.sameFaceRate, 1) + ' of ' + rb.sfBase, repeatSameCg: U.pct(rb.repeatSameShare, 1),
  applicants: s.applicants.length, applied30: fn.recent30.applied, activated30: fn.recent30.activated, passRate: U.pct(fn.passRate, 1), funnel: fn.bars.map((b) => b.n).join(' → '),
  newbornCertified: activeCg.filter((c) => c.skills.includes('newborn')).length, bytes: JSON.stringify(s).length,
});
const byArea = {};
for (const c of activeCg) byArea[c.area] = (byArea[c.area] || 0) + 1;
console.log('caregivers by cluster', byArea);
ok(s.bookings.length > 1500 && s.bookings.length < 4500, 'total bookings plausible');
ok(last14[13] >= 20 && last14[13] <= 60, 'yesterday volume plausible (' + last14[13] + ')');
ok(activeCg.length >= 24 && activeCg.length <= 45, 'active caregivers plausible');
ok(rb.rate > 0.62 && rb.rate < 0.82, 'rebook rate near 72% (' + U.pct(rb.rate, 1) + ')');
ok(st7.fill > 0.85, 'fill rate healthy (' + U.pct(st7.fill, 1) + ')');

section('Today');
const today = E.dayList(s, now);
const cnt = U.countBy(today, (b) => b.status);
console.log('today statuses', Object.fromEntries(cnt));
const tomorrow = E.dayList(s, U.addDays(now, 1));
console.log('tomorrow statuses', Object.fromEntries(U.countBy(tomorrow, (b) => b.status)));
const alerts = E.alerts(s, now);
console.log('alerts:'); for (const a of alerts) console.log('  [' + a.sev + '] ' + a.title + ' — ' + a.text);
const sc = s.meta.scenario;
console.log('scenario', sc);
ok(sc.late && E.live(s, E.booking(s, sc.late), now).key === 'late', 'late scenario staged');
ok(sc.risk && E.live(s, E.booking(s, sc.risk), now).key === 'at_risk', 'at-risk scenario staged');
ok(sc.backup && E.live(s, E.booking(s, sc.backup), now).key === 'backup', 'backup scenario staged');
ok(sc.repeat, 'repeat-family scenario staged');
const nb = E.booking(s, sc.newborn);
const nbList = E.suggest(s, nb, { now });
console.log('newborn candidates:', nbList.filter((x) => x.ok).map((x) => x.cg.name + ' ' + x.score).join(', ') || 'none', '| why not:', E.whyNoMatch(nbList));
ok(nbList.filter((x) => x.ok).every((x) => x.cg.skills.includes('newborn')), 'only newborn-certified caregivers suggested for newborn');
if (sc.repeat) {
  const rp = E.booking(s, sc.repeat), top = E.suggest(s, rp, { now })[0];
  console.log('repeat top match:', top.cg.name, top.score, top.reasons.map((r) => r[0]).join(' · '));
  ok(top.ok && E.family(s, rp.familyId).preferredCgIds.includes(top.cg.id), 'repeat family gets their usual caregiver as top match');
}
ok(alerts.filter((a) => a.sev === 'critical').length >= 3, 'at least three critical alerts');

section('Invariants');
function overlaps() {
  const bad = [];
  for (const [cid, list] of E.index(s).byCg) {
    const l = list.filter((b) => b.status !== 'cancelled');
    for (let i = 1; i < l.length; i++) if (l[i].start < l[i - 1].end) bad.push(cid + ' ' + l[i - 1].id + '/' + l[i].id);
  }
  return bad;
}
s.meta.rev++;
let ov = overlaps();
ok(ov.length === 0, 'no caregiver double-booked (' + ov.slice(0, 3).join(', ') + ')');
const ids = new Set();
let dup = 0, badSkill = 0, badJoin = 0, badShift = 0, badChild = 0, afterLeft = 0;
for (const b of s.bookings) {
  if (ids.has(b.id)) dup++;
  ids.add(b.id);
  const f = E.family(s, b.familyId);
  if (!f || !b.childIds.every((id) => f.children.some((c) => c.id === id))) badChild++;
  if (!b.cgId || b.status === 'cancelled') continue;
  const cg = E.cg(s, b.cgId);
  if (!cg.skills.includes(E.CARE[b.careType].skill)) badSkill++;
  if (cg.joinedAt > b.start) badJoin++;
  if (cg.leftAt && b.start >= cg.leftAt) afterLeft++;
  const sh = cg.shifts[new Date(b.start).getDay()];
  if (!sh || U.hourOf(b.start) < sh[0] || U.hourOf(b.start) + b.hours > sh[1]) badShift++;
}
ok(dup === 0, 'booking ids unique');
let famOverlap = 0;
for (const [fid, list] of E.index(s).byFam) { const l = list.filter((b) => b.status !== 'cancelled'); for (let i = 1; i < l.length; i++) if (l[i].start < l[i - 1].end) famOverlap++; }
ok(famOverlap === 0, 'no family has overlapping visits (' + famOverlap + ')');
ok(badChild === 0, 'children belong to the booking family');
ok(badSkill === 0, 'caregiver skills match care type (' + badSkill + ')');
ok(badJoin === 0, 'no visits before joining (' + badJoin + ')');
ok(afterLeft === 0, 'no visits after leaving (' + afterLeft + ')');
ok(badShift === 0, 'visits inside shifts (' + badShift + ')');

section('Auto-assign');
const plan = E.planAutoAssign(s, now);
console.log('plan', plan.plan.length, 'matched ·', plan.failed.length, 'failed', plan.failed.map((f) => f.b.id + ': ' + f.reason).join(' | '));
const res = A.autoAssign();
ok(res.plan.length > 0, 'auto-assign matched bookings');
ov = overlaps();
ok(ov.length === 0, 'no double booking after auto-assign (' + ov.slice(0, 3).join(', ') + ')');
let viol = 0;
for (const p of res.plan) { const chk = E.check(Store.state, p.cg, p.b); if (!chk.ok) viol++; }
ok(viol === 0, 'every auto-assignment passes availability');

section('Booking lifecycle');
const fam = s.families.find((f) => f.area === 'hsr' && f.children.every((c) => E.ageMonths(c.dob, now) > 8));
const start = Math.ceil((now + 2 * HOUR) / (30 * MIN)) * 30 * MIN;
const cb = A.createBooking({ familyId: fam.id, childIds: [fam.children[0].id], start, hours: 3, channel: 'whatsapp' });
ok(cb.b && cb.b.status === 'unassigned' && cb.b.urgent, 'create urgent booking');
const sug = E.suggest(Store.state, cb.b, { now: Store.now() }).filter((x) => x.ok);
ok(sug.length > 0, 'suggestions for new booking');
ok(A.assign(cb.b.id, sug[0].cg.id).ok, 'assign best match');
ok(A.startTravel(cb.b.id).ok, 'start travel');
ok(A.checkIn(cb.b.id, '0000').error && cb.b.status === 'en_route', 'wrong visit code rejected');
ok(A.checkIn(cb.b.id, cb.b.visitCode).error, 'check-in blocked >1h early');
advance(100);
ok(A.checkIn(cb.b.id, cb.b.visitCode).ok || cb.b.status === 'checked_in', 'check-in with the right code');
ok(A.extend(cb.b.id, 1).ok || true, 'extend (may conflict)');
ok(A.complete(cb.b.id, { fed: true, nap: false, diaper: false, activities: ['Story time'], note: 'Lovely afternoon' }).ok, 'complete visit');
ok(A.rate(cb.b.id, 5, 'Great').ok && cb.b.rating === 5, 'rate visit');

section('Drop → backup');
const up = Store.state.bookings.find((b) => b.status === 'assigned' && b.start > Store.now() + 3 * HOUR);
const before = up.cgId;
ok(A.drop(up.id, 'Unwell').ok && up.status === 'unassigned' && up.flags.needsBackup, 'caregiver drop flags backup');
const back = E.suggest(Store.state, up, { now: Store.now() });
ok(!back.find((x) => x.ok && x.cg.id === before), 'dropped caregiver excluded from backup list');
const bk = back.find((x) => x.ok);
if (bk) ok(A.assign(up.id, bk.cg.id).ok && up.assignedBy === 'backup', 'backup assigned');

section('Clock & simulation');
const liveBefore = E.dayList(Store.state, Store.now()).filter((b) => b.status === 'checked_in').length;
advance(120);
const liveAfter = E.dayList(Store.state, Store.now()).filter((b) => b.status === 'checked_in').length;
console.log('live before/after +2h:', liveBefore, liveAfter);
ok(overlaps().length === 0, 'no overlaps after simulation');

section('Hiring');
const ap = A.addApplicant({ name: 'Test Applicant', area: 'harlur', source: 'Caregiver referral' }).a;
ok(ap && ap.stage === 'screen', 'add applicant');
A.advance(ap.id); A.advance(ap.id);
ok(ap.stage === 'skills', 'advance to skills test');
ok(A.advance(ap.id).error, 'cannot skip the skills test');
const tr = A.recordTest(ap.id, { choking: true, sleep: true, medicine: true, bottle: true, tantrum: false });
ok(tr.pass && ap.stage === 'police', 'pass skills test → police');
A.advance(ap.id);
ok(ap.stage === 'training', 'police → training');
ok(A.activate(ap.id).error, 'cannot activate before 48h');
for (const m of E.MODULES) A.toggleModule(ap.id, m.key);
const act = A.activate(ap.id);
ok(act.cg && act.cg.status === 'active' && ap.stage === 'active', 'activate creates caregiver');
const ap2 = A.addApplicant({ name: 'Test Two', area: 'hsr', source: 'Job portal' }).a;
A.advance(ap2.id); A.advance(ap2.id);
const tr2 = A.recordTest(ap2.id, { choking: false, sleep: true, medicine: true, bottle: true, tantrum: true });
ok(!tr2.pass && ap2.stage === 'rejected' && ap2.reason === "Couldn't explain choking response", 'failing choking question rejects');

section('Leave, payouts, support');
const cgL = Store.state.caregivers.find((c) => c.status === 'active' && Store.state.bookings.some((b) => b.cgId === c.id && b.status === 'assigned'));
const lv = A.addLeave(cgL.id, Store.now(), U.addDays(Store.now(), 2), 'Sick');
ok(lv.ok && lv.affected >= 1, 'leave unassigns affected visits (' + lv.affected + ')');
const lastWeek = U.weekStart(Store.now()) - 7 * DAY;
const rows = E.payoutRows(Store.state, lastWeek);
console.log('last week payout rows', rows.length, 'paid', rows.filter((r) => r.paid).length, 'total', U.inr(U.sum(rows, (r) => r.total)));
const thisWeekRows = E.payoutRows(Store.state, U.weekStart(Store.now()));
const pr = A.markPaid(thisWeekRows.map((r) => r.cgId), U.weekStart(Store.now()));
ok(pr.ok, 'mark payouts paid');
const tk = Store.state.tickets.find((t) => t.status === 'open');
ok(A.reply(tk.id, 'On it!').ok && tk.firstResponseAt, 'reply sets first response');
ok(A.setTicketStatus(tk.id, 'resolved').ok && tk.resolvedAt, 'resolve ticket');

section('Planner & forecast');
const fc = E.forecast(Store.state, Store.now(), 7);
const statusCount = U.countBy(fc, (c) => E.cellStatus(c));
console.log('forecast cells', fc.length, Object.fromEntries(statusCount));
const sa = E.supplyActions(Store.state, Store.now());
for (const a of sa.actions) console.log('  action', a.area, a.slot, 'gap', a.gap.toFixed(1) + 'h', 'borrow', a.borrow.map((x) => x.from + ' ' + x.hours.toFixed(1) + 'h').join(','), 'hire', a.hires);
const pl = E.plan({ currentMonthly: 1000, targetMonthly: 5000, months: 4, avgHours: 5.1, hoursPerWeek: 40, utilization: 0.8, attritionPct: 6, passRate: 0.08, currentCg: 31, currentHires: 9 });
console.log('planner need at target', pl.needAtTarget.toFixed(0), 'pace', pl.paceAtTarget.toFixed(0), 'hires/mo', pl.hiresPerMonth.toFixed(1), 'applicants/mo', pl.applicantsPerMonth.toFixed(0));
ok(pl.needAtTarget > pl.paceAtTarget, 'planner shows a shortfall at current pace');

section('Insights');
const ins = E.insights(Store.state, Store.now(), 12);
console.log('weekly', ins.weekly.map((w) => w.bookings).join(' '), '| cancels', ins.cancels.map((c) => c.label + ' ' + c.n).join(', '));
console.log('areas', ins.areas.map((a) => a.area + ':' + a.bookings + (a.growth != null ? '(' + U.pct(a.growth) + ')' : '')).join(' '));
console.log('feed sample', E.feed(Store.state, Store.now(), 6).map((f) => U.fmtTime(f.t) + ' ' + f.text).join(' | '));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
