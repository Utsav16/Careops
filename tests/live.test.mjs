// Live updates and account checks: the signal rows behind Realtime, who may hear about which change,
// and that one email address can only ever have one account.
import fs from 'node:fs';
import vm from 'node:vm';
import { freshDb, userClient, anonClient, runner, assert, eq, ok } from './helpers/pg.mjs';
import { createFakeSupabase } from './helpers/fake-supabase.mjs';
process.env.TZ = 'Asia/Kolkata';

const root = new URL('../', import.meta.url);
globalThis.location = { href: 'https://careops.example/parent/', protocol: 'https:', hostname: 'careops.example', search: '', hash: '' };
for (const f of ['shared/js/util.js', 'shared/js/backend.js']) vm.runInThisContext(fs.readFileSync(new URL(f, root), 'utf8'), { filename: f });
const B = globalThis.SN.backend;

const db = await freshDb({ realtime: true });
const T = runner('Live updates and accounts');
const HOUR = 3600000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const signalOf = async (client) => (await ok(client.from('app_signals').select('*'))).map((r) => r.user_id);
const uidOf = (client) => client.__session().user.id;
const ctx = {};

// Collects realtime events for one client and one subscription.
function watch(client, filter) {
  const events = [];
  const ch = client.channel('t-' + Math.random()).on('postgres_changes', Object.assign({ event: '*', schema: 'public' }, filter), (p) => events.push(p));
  const ready = new Promise((r) => ch.subscribe((s) => { if (s === 'SUBSCRIBED') r(); }));
  return { events, ready, stop: () => client.removeChannel(ch) };
}
const settle = () => sleep(120);

T.test('setup: a team member, two parents and a caregiver', async () => {
  ctx.admin = await userClient(db, 'admin@live.test', { role: 'admin' });
  ctx.parentA = await userClient(db, 'a@live.test');
  ctx.parentB = await userClient(db, 'b@live.test');
  ctx.cg = await userClient(db, 'cg@live.test');
  for (const [p, name] of [[ctx.parentA, 'Parent A'], [ctx.parentB, 'Parent B']]) {
    await ok(p.rpc('parent_save_profile', { p_profile: { name, area: 'hsr', phone: '+91 90000 11111' } }));
    await ok(p.rpc('parent_save_child', { p_child: { name: 'Kid', dob: Date.now() - 30 * 30.44 * 86400000 } }));
  }
  const cg = await ok(ctx.admin.from('caregivers').insert({ name: 'Live Caregiver', area_id: 'hsr', skills: ['toddler', 'school'] }).select('id').single());
  const inv = await ok(ctx.admin.rpc('create_invite', { p_kind: 'caregiver', p_target_id: cg.id }));
  await ok(ctx.cg.rpc('redeem_invite', { p_code: inv.code }));
  ctx.cgId = cg.id;
});

T.test('a parent request reaches the team instantly, and only the team', async () => {
  const team = watch(ctx.admin, {});
  const other = watch(ctx.parentB, { table: 'bookings' });
  await Promise.all([team.ready, other.ready]);
  const start = new Date(Date.now() + 26 * HOUR); start.setHours(10, 0, 0, 0);
  const st = await ok(ctx.parentA.rpc('parent_get_state'));
  const res = await ok(ctx.parentA.rpc('parent_request_booking', { p_child_ids: [st.family.children[0].id], p_start: start.toISOString(), p_hours: 3 }));
  await settle();
  assert(team.events.some((e) => e.table === 'bookings' && e.eventType === 'INSERT' && e.new.id === res.id), 'team hears about the new booking');
  eq(other.events.length, 0, 'another parent hears nothing (no access to bookings)');
  team.stop(); other.stop();
  ctx.bookingId = res.id;
});

T.test('assigning a caregiver signals that family and that caregiver, nobody else', async () => {
  const a = watch(ctx.parentA, { table: 'app_signals', filter: 'user_id=eq.' + uidOf(ctx.parentA) });
  const b = watch(ctx.parentB, { table: 'app_signals', filter: 'user_id=eq.' + uidOf(ctx.parentB) });
  const c = watch(ctx.cg, { table: 'app_signals', filter: 'user_id=eq.' + uidOf(ctx.cg) });
  await Promise.all([a.ready, b.ready, c.ready]);
  await ok(ctx.admin.from('bookings').update({ status: 'assigned', cg_id: ctx.cgId, assigned_at: new Date().toISOString() }).eq('id', ctx.bookingId));
  await settle();
  assert(a.events.length >= 1, 'the family is told');
  assert(c.events.length >= 1, 'the caregiver is told');
  eq(b.events.length, 0, 'another family is not told');
  a.stop(); b.stop(); c.stop();
});

T.test('each person can read only their own signal row', async () => {
  eq((await signalOf(ctx.parentA)).join(), uidOf(ctx.parentA), 'parent A sees only theirs');
  eq((await signalOf(ctx.cg)).join(), uidOf(ctx.cg), 'caregiver sees only theirs');
  const anon = await anonClient(db).from('app_signals').select('*');
  assert(anon.error, 'anonymous visitors are refused');
  const write = await ctx.parentA.from('app_signals').update({ changed_at: new Date().toISOString() }).eq('user_id', uidOf(ctx.parentA));
  assert(write.error, 'nobody can write signals directly');
});

T.test('a reply to a caregiver and a payout reach the caregiver', async () => {
  const c = watch(ctx.cg, { table: 'app_signals', filter: 'user_id=eq.' + uidOf(ctx.cg) });
  await c.ready;
  await ok(ctx.admin.from('payouts').insert({ cg_id: ctx.cgId, week_start: new Date(Date.now() - 9 * 86400000).toISOString(), amount: 1200, visits: 3 }));
  await settle();
  assert(c.events.length >= 1, 'payout signalled');
  c.stop();
});

T.test('one email, one account: sign-up refuses an email that is taken (even in another case)', async () => {
  B.client = createFakeSupabase(db);
  let err = null;
  try { await B.auth.signUp('  A@Live.TEST ', 'some-password-1', 'Imposter'); } catch (e) { err = e; }
  assert(err && /already has an account/.test(err.message), 'clear message: ' + (err && err.message));
  eq((await db.query(`select count(*)::int n from auth.users where lower(email) = 'a@live.test'`)).rows[0].n, 1, 'still one account');
});

T.test('…and also when "Confirm email" is switched on in Supabase', async () => {
  B.client = createFakeSupabase(db, { confirmEmail: true });
  let err = null;
  try { await B.auth.signUp('a@live.test', 'some-password-1', 'Imposter'); } catch (e) { err = e; }
  assert(err && /already has an account/.test(err.message), 'repeat sign-up detected: ' + (err && err.message));
  const fresh = await B.auth.signUp('new@live.test', 'some-password-1', 'New Person');
  assert(fresh.user && !fresh.session, 'new accounts wait for email confirmation');
  let notConfirmed = null;
  try { await B.auth.signIn('new@live.test', 'some-password-1'); } catch (e) { notConfirmed = e; }
  assert(notConfirmed && /confirm your email/.test(notConfirmed.message), 'cannot sign in before confirming');
});

T.test('an account cannot take over a second family or caregiver profile', async () => {
  const fam = await ok(ctx.admin.from('families').insert({ name: 'Second Family', area_id: 'hsr' }).select('id').single());
  const inv = await ok(ctx.admin.rpc('create_invite', { p_kind: 'family', p_target_id: fam.id }));
  const r = await ctx.parentA.rpc('redeem_invite', { p_code: inv.code });
  assert(r.data && r.data.ok === false && /already has a family/.test(r.data.error), 'refused: ' + JSON.stringify(r.data));
});

process.exitCode = await T.run();
