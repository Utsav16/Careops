// Integration: the ops console's real sync layer and the phone apps' API modules, against the real database rules.
import fs from 'node:fs';
import vm from 'node:vm';
import { freshDb, userClient, runner, assert, eq, ok } from './helpers/pg.mjs';
process.env.TZ = 'Asia/Kolkata'; // service hours (7 AM–10 PM) are checked in the business time zone

const root = new URL('../', import.meta.url);
for (const f of ['shared/js/util.js', 'shared/js/geo.js', 'shared/js/engine.js', 'ops/js/store.js', 'shared/js/backend.js', 'ops/js/sync.js', 'parent/js/api.js', 'caregiver/js/api.js']) {
  vm.runInThisContext(fs.readFileSync(new URL(f, root), 'utf8'), { filename: f });
}
const SN = globalThis.SN;
const { util: U, engine: E, store: Store, sync: Sync, backend: B } = SN;
const A = Store.actions;
const { MIN, HOUR, DAY } = U;

const db = await freshDb();
const admin = await userClient(db, 'admin@careops.test', { role: 'admin' });
B.client = admin;
const T = runner('Integration: ops sync + parent and caregiver APIs on the real backend');
const row = async (table, id) => (await db.query(`select * from public.${table} where id = $1`, [id])).rows[0];
const ctx = {};
let conflicts = [];
Sync.onConflict = (c) => { conflicts = conflicts.concat(c); };
const tomorrowAt = (h) => U.atHour(U.addDays(Date.now(), 2), h);

T.test('loads an empty system with service areas and settings', async () => {
  Store.setState(await Sync.loadAll());
  eq(Store.state.areas.length, 14, 'areas from seed.sql');
  eq(Store.state.bookings.length + Store.state.caregivers.length + Store.state.families.length, 0, 'no data yet');
  eq(Store.state.settings.pricing['3'], 899, 'settings loaded');
  assert(!Sync.hasLocalChanges(), 'nothing dirty after load');
});

T.test('adding a caregiver and a family writes correct rows', async () => {
  const cg = A.addCaregiver({ name: 'Lakshmi Gowda', area: 'hsr', phone: '+91 98450 11111', skills: ['newborn', 'infant', 'toddler', 'school'], languages: ['Kannada', 'Hindi'], experienceYears: 6, shiftType: 'full', verification: { idAt: Date.now() - 20 * DAY, policeAt: Date.now() - 10 * DAY, trainingHours: 48 } }).cg;
  const fam = A.createFamily({ name: 'Priya Sharma', area: 'hsr', society: 'Maple Heights', phone: '+91 90000 22222', childName: 'Ira', childDob: Date.now() - 30 * 30.44 * DAY }).f;
  await Sync.flush();
  const c = await row('caregivers', cg.id);
  eq(c.name, 'Lakshmi Gowda', 'caregiver name');
  assert(c.skills.includes('newborn') && Array.isArray(c.shifts) && c.shifts.length === 7, 'skills and shifts');
  eq(c.verification.trainingHours, 48, 'verification json');
  const f = await row('families', fam.id);
  eq(f.children[0].name, 'Ira', 'child stored');
  assert(Math.abs(f.children[0].dob - fam.children[0].dob) < 1000, 'child dob kept in ms');
  assert(!Sync.hasLocalChanges(), 'all pushed');
  Object.assign(ctx, { cgId: cg.id, famId: fam.id, childId: fam.children[0].id });
});

T.test('ops creates and assigns a booking', async () => {
  const b = A.createBooking({ familyId: ctx.famId, childIds: [ctx.childId], start: tomorrowAt(10), hours: 3, channel: 'whatsapp', notes: 'Call before arriving' }).b;
  await Sync.flush();
  const r1 = await row('bookings', b.id);
  eq(r1.status, 'unassigned', 'inserted');
  eq(new Date(r1.start_at).getTime(), b.start, 'start time round-trips');
  eq(Number(r1.hours), 3, 'hours');
  const sug = E.suggest(Store.state, b, { now: Date.now() }).filter((x) => x.ok);
  eq(sug[0] && sug[0].cg.id, ctx.cgId, 'caregiver suggested');
  assert(A.assign(b.id, ctx.cgId).ok, 'assigned locally');
  await Sync.flush();
  const r2 = await row('bookings', b.id);
  eq(r2.status + '/' + r2.cg_id, 'assigned/' + ctx.cgId, 'assignment saved');
  eq(r2.version, 2, 'one update');
  ctx.bookingId = b.id;
});

T.test('a family invited by ops sees the booking in the parent app API', async () => {
  const inv = await B.rpc('create_invite', { p_kind: 'family', p_target_id: ctx.famId, p_role: 'ops' });
  const parentClient = await userClient(db, 'priya@careops.test');
  B.client = parentClient;
  await SN.parentApi.redeem(inv.code);
  const st = await SN.parentApi.state();
  B.client = admin;
  eq(st.family.id, ctx.famId, 'linked to the ops-created family');
  const b = st.bookings.find((x) => x.id === ctx.bookingId);
  assert(b && b.caregiver && b.caregiver.name === 'Lakshmi Gowda', 'sees assigned caregiver');
  assert(/^\d{4}$/.test(b.visitCode), 'sees the visit code');
  ctx.parentClient = parentClient;
});

T.test('a caregiver action from her phone shows up in ops after a poll', async () => {
  const inv = await B.rpc('create_invite', { p_kind: 'caregiver', p_target_id: ctx.cgId, p_role: 'ops' });
  const cgClient = await userClient(db, 'lakshmi@careops.test');
  B.client = cgClient;
  await SN.caregiverApi.redeem(inv.code);
  const st = await SN.caregiverApi.state();
  eq(st.visits.length, 1, 'her visit');
  await SN.caregiverApi.startTravel(ctx.bookingId);
  B.client = admin;
  const changed = await Sync.poll();
  assert(changed, 'poll found changes');
  eq(E.booking(Store.state, ctx.bookingId).status, 'en_route', 'ops sees en route');
  ctx.cgClient = cgClient;
});

T.test('a stale edit in ops is detected, not silently overwritten', async () => {
  B.client = ctx.cgClient;
  await SN.caregiverApi.reportDelay(ctx.bookingId, 15);
  B.client = admin;
  conflicts = [];
  E.booking(Store.state, ctx.bookingId).notes = 'Edited by ops while stale';
  Store.commit({ type: 'test' });
  await Sync.flush();
  assert(conflicts.length === 1, 'conflict reported');
  const local = E.booking(Store.state, ctx.bookingId);
  assert(local.eta > Date.now(), 'local copy refreshed with the caregiver’s ETA');
  eq(local.notes, 'Call before arriving', 'stale note not written');
  const r = await row('bookings', ctx.bookingId);
  eq(r.notes, 'Call before arriving', 'database kept the server version');
});

T.test('the visit finishes in the caregiver app and ops sees the payout', async () => {
  await db.query(`update public.bookings set start_at = now() + interval '15 minutes', end_at = now() + interval '195 minutes' where id = $1`, [ctx.bookingId]);
  const code = (await row('bookings', ctx.bookingId)).visit_code;
  B.client = ctx.cgClient;
  let wrong = null;
  try { await SN.caregiverApi.checkIn(ctx.bookingId, code === '1234' ? '4321' : '1234'); } catch (e) { wrong = e; }
  assert(wrong && wrong.data && wrong.data.attemptsLeft === 4, 'wrong code reported with attempts left');
  await SN.caregiverApi.checkIn(ctx.bookingId, code);
  const done = await SN.caregiverApi.complete(ctx.bookingId, { fed: true, nap: false, diaper: false, activities: ['Story time'], note: 'Lovely morning' });
  B.client = admin;
  eq(done.payout, 405, 'payout');
  await Sync.poll();
  const b = E.booking(Store.state, ctx.bookingId);
  eq(b.status, 'completed', 'ops sees completed');
  eq(b.checklist.note, 'Lovely morning', 'checklist visible to ops');
});

T.test('price changes in ops apply to new parent requests on the server', async () => {
  assert(A.setSetting('pricing.3', 999).ok, 'setting changed');
  await Sync.flush();
  B.client = ctx.parentClient;
  const cfg = await SN.parentApi.config();
  eq(Number(cfg.pricing['3']), 999, 'public price updated');
  const res = await SN.parentApi.requestBooking({ childIds: [ctx.childId], start: tomorrowAt(15), hours: 3, notes: '' });
  B.client = admin;
  eq(res.price, 999, 'server priced the request');
  await Sync.poll();
  assert(E.booking(Store.state, res.id), 'new parent request appears in ops');
});

T.test('leave and areas: deletions sync both ways', async () => {
  assert(A.addLeave(ctx.cgId, Date.now() + 5 * DAY, Date.now() + 6 * DAY, 'Family function').ok, 'leave added');
  const add = A.addArea({ name: 'Sahakar Nagar', lat: 13.0626, lon: 77.5878, status: 'next' });
  assert(add.ok, 'area added');
  await Sync.flush();
  eq((await db.query('select count(*)::int n from public.leaves')).rows[0].n, 1, 'leave saved');
  eq((await row('areas', add.id)).status, 'next', 'area saved');
  assert(A.removeLeave(Store.state.leaves[0].id).ok && A.removeArea(add.id).ok, 'removed locally');
  await Sync.flush();
  eq((await db.query('select count(*)::int n from public.leaves')).rows[0].n, 0, 'leave deleted');
  eq(await row('areas', add.id), undefined, 'area deleted');
  assert(A.removeArea('hsr').error, 'areas in use cannot be removed');
});

T.test('a fresh load reproduces the same state with nothing to push', async () => {
  const before = { b: Store.state.bookings.length, c: Store.state.caregivers.length, f: Store.state.families.length, t: Store.state.tickets.length };
  Store.setState(await Sync.loadAll());
  eq(Store.state.bookings.length, before.b, 'bookings');
  eq(Store.state.caregivers.length, before.c, 'caregivers');
  eq(Store.state.families.length, before.f, 'families');
  assert(!Sync.hasLocalChanges(), 'round-trip is stable');
});

T.test('support: a parent message reaches ops and the reply reaches the parent', async () => {
  B.client = ctx.parentClient;
  const t = await SN.parentApi.send(null, 'Invoice', 'Can I get an invoice?', null);
  B.client = admin;
  await Sync.poll();
  const tk = E.ticket(Store.state, t.id);
  assert(tk && tk.from === 'parent', 'ops sees the conversation');
  assert(A.reply(t.id, 'Sent to your email!').ok, 'ops replied');
  await Sync.flush();
  B.client = ctx.parentClient;
  const st = await SN.parentApi.state();
  B.client = admin;
  const mine = st.tickets.find((x) => x.id === t.id);
  eq(mine.messages[mine.messages.length - 1].text, 'Sent to your email!', 'parent sees the reply');
});

process.exitCode = await T.run();
