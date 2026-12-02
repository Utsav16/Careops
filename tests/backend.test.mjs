// Backend tests: the real CareOps migration on PGlite, called the way the apps call Supabase.
import { freshDb, userClient, anonClient, runner, assert, eq, ok, fails } from './helpers/pg.mjs';
process.env.TZ = 'Asia/Kolkata'; // service hours (7 AM–10 PM) are checked in the business time zone

const db = await freshDb();
const T = runner('Backend: schema, security rules and server functions');
const at = async (expr) => (await db.query(`select (${expr}) as t`)).rows[0].t.toISOString();
// local wall-clock time in the business timezone, N days from today
const localAt = (days, hhmm) => at(`(date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '${days} days' + interval '${hhmm}') at time zone 'Asia/Kolkata'`);
const dobMonthsAgo = (m) => Date.now() - m * 30.44 * 86400000;

const admin = await userClient(db, 'admin@careops.test', { role: 'admin' });
const ctx = {};

T.test('anonymous visitors can read prices and areas, nothing else', async () => {
  const anon = anonClient(db);
  const cfg = await ok(anon.rpc('get_public_config'));
  eq(cfg.pricing['3'], 899, '3-hour price');
  assert(cfg.areas.some((a) => a.id === 'hsr' && a.status === 'live'), 'live areas listed');
  await fails(anon.from('bookings').select('*'), /permission denied/, 'anon reading bookings');
  await fails(anon.rpc('parent_get_state'), /permission denied/, 'anon calling a parent function');
  await fails(anon.rpc('get_my_access'), /permission denied/, 'anon calling get_my_access');
});

T.test('a signed-in stranger sees no rows and cannot write', async () => {
  const stranger = await userClient(db, 'stranger@careops.test');
  const access = await ok(stranger.rpc('get_my_access'));
  eq(access.staffRole, null, 'no staff role');
  eq((await ok(stranger.from('families').select('*'))).length, 0, 'families hidden');
  await fails(stranger.from('areas').insert({ id: 'x1', name: 'Nowhere', lat: 1, lon: 1 }), /row-level security/, 'insert blocked');
  await fails(stranger.rpc('create_invite', { p_kind: 'staff' }), /Only team members/, 'cannot create invites');
  ctx.stranger = stranger;
});

T.test('team members manage tables, with version checks against stale edits', async () => {
  const cg = await ok(admin.from('caregivers').insert({ id: 'CG-TEST01', name: 'Lakshmi Gowda', area_id: 'hsr', skills: ['infant', 'toddler', 'school'], languages: ['Kannada'] }).select('*').single());
  eq(cg.version, 1, 'new row version');
  const upd = await ok(admin.from('caregivers').update({ notes: 'Prefers mornings' }).eq('id', 'CG-TEST01').eq('version', 1).select('version'));
  eq(upd.length, 1, 'update applied');
  eq(upd[0].version, 2, 'version bumped');
  const stale = await ok(admin.from('caregivers').update({ notes: 'stale' }).eq('id', 'CG-TEST01').eq('version', 1).select('version'));
  eq(stale.length, 0, 'stale update rejected');
});

T.test('staff invites: admin invites, teammate redeems once, ops cannot invite staff', async () => {
  const inv = await ok(admin.rpc('create_invite', { p_kind: 'staff', p_role: 'ops' }));
  assert(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(inv.code), 'code format');
  const ops = await userClient(db, 'ops@careops.test');
  const res = await ok(ops.rpc('redeem_invite', { p_code: inv.code.toLowerCase().replace('-', ' ') }));
  eq(res.ok, true, 'redeemed with loose formatting');
  eq((await ok(ops.rpc('get_my_access'))).staffRole, 'ops', 'now ops');
  assert((await ok(ops.from('caregivers').select('id'))).length >= 1, 'ops can read caregivers');
  const other = await userClient(db, 'other@careops.test');
  await fails(other.rpc('redeem_invite', { p_code: inv.code }), /not valid/, 'code is single-use');
  await fails(ops.rpc('create_invite', { p_kind: 'staff', p_role: 'ops' }), /Only admins/, 'ops cannot invite staff');
  ctx.ops = ops;
});

T.test('invite codes cannot be brute-forced', async () => {
  const guesser = await userClient(db, 'guesser@careops.test');
  for (let i = 0; i < 10; i++) await fails(guesser.rpc('redeem_invite', { p_code: 'ZZZZ-ZZZZ' }), /not valid/);
  await fails(guesser.rpc('redeem_invite', { p_code: 'ZZZZ-ZZZZ' }), /Too many attempts/, 'rate limited');
});

T.test('parent onboarding: profile and children are validated', async () => {
  const parent = await userClient(db, 'priya@careops.test');
  let st = await ok(parent.rpc('parent_get_state'));
  eq(st.family, null, 'no family yet');
  await fails(parent.rpc('parent_save_child', { p_child: { name: 'Ira', dob: dobMonthsAgo(30) } }), /family profile first/);
  await fails(parent.rpc('parent_save_profile', { p_profile: { name: 'Priya Sharma', area: 'koramangala' } }), /area we currently serve/, 'next areas not bookable');
  const fam = await ok(parent.rpc('parent_save_profile', { p_profile: { name: 'Priya Sharma', area: 'hsr', society: 'Maple Heights', address: 'Tower B, 1203', phone: '+91 98450 00000' } }));
  assert(/^FM-/.test(fam.id), 'family id');
  await fails(parent.rpc('parent_save_child', { p_child: { name: 'Ira', dob: Date.now() + 86400000 } }), /valid date of birth/, 'future dob rejected');
  const c1 = await ok(parent.rpc('parent_save_child', { p_child: { name: 'Ira', dob: dobMonthsAgo(30) } }));
  const c2 = await ok(parent.rpc('parent_save_child', { p_child: { name: 'Vivaan', dob: dobMonthsAgo(3) } }));
  eq(c2.children.length, 2, 'two children');
  st = await ok(parent.rpc('parent_get_state'));
  eq(st.family.name, 'Priya Sharma', 'family name');
  eq(st.family.children[0].name, 'Ira', 'child name');
  Object.assign(ctx, { parent, famId: fam.id, ira: c1.id, baby: c2.id });
});

T.test('parent booking requests are validated and priced on the server', async () => {
  const { parent, ira, baby } = ctx;
  const ok10 = await localAt(2, '10:00');
  await fails(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: await at(`now() + interval '10 minutes'`), p_hours: 3 }), /45 minutes/, 'too soon');
  await fails(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: await localAt(2, '20:00'), p_hours: 3 }), /7 AM and 10 PM/, 'ends after 10 PM');
  await fails(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: ok10, p_hours: 4 }), /3, 6 or 9/, 'odd duration');
  await fails(parent.rpc('parent_request_booking', { p_child_ids: ['CH-NOTMINE'], p_start: ok10, p_hours: 3 }), /children from your profile/, 'foreign child');
  const b = await ok(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: ok10, p_hours: 3, p_notes: 'Nap at 1 PM' }));
  eq(b.price, 899, 'base price');
  eq(b.careType, 'toddler', 'care type from age');
  await fails(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: await localAt(2, '11:00'), p_hours: 3 }), /already have a booking/, 'overlap');
  const nb = await ok(parent.rpc('parent_request_booking', { p_child_ids: [ira, baby], p_start: await localAt(3, '09:00'), p_hours: 6 }));
  eq(nb.careType, 'newborn', 'youngest child decides care type');
  eq(nb.price, 1599 + 199 + 249, 'newborn + sibling pricing');
  const st = await ok(parent.rpc('parent_get_state'));
  const mine = st.bookings.find((x) => x.id === b.id);
  assert(/^\d{4}$/.test(mine.visitCode), 'parent sees the visit code');
  eq(mine.status, 'unassigned', 'starts unassigned');
  Object.assign(ctx, { bookingId: b.id, newbornId: nb.id });
});

T.test('families cannot see or touch each other\'s bookings', async () => {
  const p2 = await userClient(db, 'neha@careops.test');
  await ok(p2.rpc('parent_save_profile', { p_profile: { name: 'Neha Rao', area: 'harlur' } }));
  const st = await ok(p2.rpc('parent_get_state'));
  eq(st.bookings.length, 0, 'no foreign bookings');
  await fails(p2.rpc('parent_cancel_booking', { p_booking_id: ctx.bookingId }), /not found/, 'cannot cancel');
  await fails(p2.rpc('parent_rate_visit', { p_booking_id: ctx.bookingId, p_stars: 1 }), /cannot be rated/, 'cannot rate');
  eq((await ok(p2.from('bookings').select('id'))).length, 0, 'no direct table access');
  ctx.p2 = p2;
});

T.test('caregivers join with an invite code and see only their visits, never the visit code', async () => {
  const inv = await ok(admin.rpc('create_invite', { p_kind: 'caregiver', p_target_id: 'CG-TEST01' }));
  const cgUser = await userClient(db, 'lakshmi@careops.test');
  let st = await ok(cgUser.rpc('cg_get_state'));
  eq(st.caregiver, null, 'not linked yet');
  eq((await ok(cgUser.rpc('redeem_invite', { p_code: inv.code }))).kind, 'caregiver', 'linked');
  await fails(admin.rpc('create_invite', { p_kind: 'caregiver', p_target_id: 'CG-TEST01' }), /already using the app/, 'second invite blocked');
  await ok(ctx.ops.from('bookings').update({ cg_id: 'CG-TEST01', status: 'assigned', assigned_at: new Date().toISOString(), assigned_by: 'ops' }).eq('id', ctx.bookingId).select('id'));
  st = await ok(cgUser.rpc('cg_get_state'));
  eq(st.caregiver.id, 'CG-TEST01', 'own profile');
  const v = st.visits.find((x) => x.id === ctx.bookingId);
  assert(v && v.family.name === 'Priya S.' && v.children[0].name === 'Ira', 'visit with family and child');
  const raw = JSON.stringify(st);
  assert(!/visit_?code/i.test(raw), 'no visit code in caregiver data');
  eq((await ok(cgUser.from('bookings').select('id'))).length, 0, 'no direct table access');
  eq((await ok(cgUser.from('families').select('id'))).length, 0, 'families hidden');
  ctx.cgUser = cgUser;
});

T.test('visit flow: travel, wrong codes lock check-in, the right code checks in, finish pays out', async () => {
  const { cgUser, bookingId } = ctx;
  await ok(cgUser.rpc('cg_start_travel', { p_booking_id: bookingId }));
  await fails(cgUser.rpc('cg_check_in', { p_booking_id: bookingId, p_code: '0000' }), /opens 1 hour/, 'too early');
  await db.query(`update public.bookings set start_at = now() + interval '20 minutes', end_at = now() + interval '200 minutes' where id = $1`, [bookingId]);
  const code = (await db.query('select visit_code from public.bookings where id = $1', [bookingId])).rows[0].visit_code;
  const wrong = code === '1111' ? '2222' : '1111';
  const first = (await cgUser.rpc('cg_check_in', { p_booking_id: bookingId, p_code: wrong })).data;
  eq(first.ok, false, 'wrong code refused');
  eq(first.attemptsLeft, 4, 'attempts left');
  for (let i = 0; i < 4; i++) await cgUser.rpc('cg_check_in', { p_booking_id: bookingId, p_code: wrong });
  await fails(cgUser.rpc('cg_check_in', { p_booking_id: bookingId, p_code: code }), /Too many wrong codes/, 'locked even with the right code');
  await db.query('update public.bookings set code_attempts = 0 where id = $1', [bookingId]);
  const good = await ok(cgUser.rpc('cg_check_in', { p_booking_id: bookingId, p_code: code }));
  eq(good.ok, true, 'checked in');
  const done = await ok(cgUser.rpc('cg_complete_visit', { p_booking_id: bookingId, p_checklist: { fed: true, nap: 'yes', activities: ['Story time', 'Blocks', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], note: 'Lovely morning' } }));
  eq(done.payout, 3 * 115 + 60, 'payout from settings');
  const row = (await db.query('select status, checklist from public.bookings where id = $1', [bookingId])).rows[0];
  eq(row.status, 'completed', 'completed');
  eq(row.checklist.activities.length, 8, 'activities capped');
  eq(row.checklist.nap, true, 'checklist booleans parsed');
});

T.test('ratings: only the family, only once, only after the visit', async () => {
  const { parent, bookingId, newbornId } = ctx;
  await fails(parent.rpc('parent_rate_visit', { p_booking_id: newbornId, p_stars: 5 }), /cannot be rated/, 'not completed yet');
  await ok(parent.rpc('parent_rate_visit', { p_booking_id: bookingId, p_stars: 5, p_review: 'Wonderful' }));
  await fails(parent.rpc('parent_rate_visit', { p_booking_id: bookingId, p_stars: 1 }), /cannot be rated/, 'second rating');
  const st = await ok(ctx.cgUser.rpc('cg_get_state'));
  eq(Number(st.stats.rating), 5, 'caregiver sees her rating');
});

T.test('dropping a visit sends it back for a backup; delays set an ETA', async () => {
  const { cgUser, newbornId } = ctx;
  await ok(admin.from('bookings').update({ cg_id: 'CG-TEST01', status: 'assigned' }).eq('id', newbornId).select('id'));
  await fails(cgUser.rpc('cg_report_delay', { p_booking_id: newbornId, p_minutes: 500 }), /between 5 and 120/);
  const d = await ok(cgUser.rpc('cg_report_delay', { p_booking_id: newbornId, p_minutes: 20 }));
  assert(d.eta > Date.now(), 'eta in the future');
  await ok(cgUser.rpc('cg_drop_visit', { p_booking_id: newbornId, p_reason: 'Unwell' }));
  const row = (await db.query('select status, cg_id, prev_cg_ids, flags, log from public.bookings where id = $1', [newbornId])).rows[0];
  eq(row.status, 'unassigned', 'unassigned again');
  eq(row.cg_id, null, 'caregiver removed');
  assert(row.prev_cg_ids.includes('CG-TEST01') && row.flags.needsBackup === true, 'flagged for backup');
  assert(row.log.some((l) => l.kind === 'drop') && row.log.some((l) => l.kind === 'delay'), 'log entries');
  const st = await ok(cgUser.rpc('cg_get_state'));
  assert(!st.visits.some((v) => v.id === newbornId), 'no longer on her list');
});

T.test('cancellation by the parent', async () => {
  const { parent, newbornId } = ctx;
  await ok(parent.rpc('parent_cancel_booking', { p_booking_id: newbornId, p_reason: 'Child unwell' }));
  const row = (await db.query('select status, cancelled_by, cancel_reason from public.bookings where id = $1', [newbornId])).rows[0];
  eq(row.status + '/' + row.cancelled_by + '/' + row.cancel_reason, 'cancelled/parent/Child unwell', 'cancelled');
  await fails(parent.rpc('parent_cancel_booking', { p_booking_id: newbornId }), /already started or ended/, 'not twice');
});

T.test('support messages stay with the person who sent them', async () => {
  const { parent, p2, cgUser } = ctx;
  const t = await ok(parent.rpc('parent_send_message', { p_ticket_id: null, p_subject: 'Invoice', p_text: 'Can I get an invoice for November?' }));
  await ok(parent.rpc('parent_send_message', { p_ticket_id: t.id, p_subject: null, p_text: 'For office reimbursement' }));
  await fails(p2.rpc('parent_send_message', { p_ticket_id: t.id, p_subject: null, p_text: 'hijack' }), /not found/, 'other family cannot post');
  const row = (await db.query('select messages from public.tickets where id = $1', [t.id])).rows[0];
  await ok(ctx.ops.from('tickets').update({ messages: row.messages.concat([{ from: 'ops', text: 'Sent!', at: Date.now() }]), status: 'resolved' }).eq('id', t.id).select('id'));
  const st = await ok(parent.rpc('parent_get_state'));
  const mine = st.tickets.find((x) => x.id === t.id);
  eq(mine.messages.length, 3, 'parent sees the ops reply');
  await ok(cgUser.rpc('cg_send_message', { p_ticket_id: null, p_subject: 'Gate pass', p_text: 'Security is not letting me in' }));
  const cgSt = await ok(cgUser.rpc('cg_get_state'));
  eq(cgSt.tickets.length, 1, 'caregiver sees only her own conversation');
  eq((await ok(p2.rpc('parent_get_state'))).tickets.length, 0, 'other family sees none');
});

T.test('children with upcoming bookings cannot be removed', async () => {
  const { parent, ira } = ctx;
  await ok(parent.rpc('parent_request_booking', { p_child_ids: [ira], p_start: await localAt(4, '15:00'), p_hours: 3 }));
  await fails(parent.rpc('parent_remove_child', { p_child_id: ira }), /upcoming booking/, 'blocked');
});

T.test('booking spam is limited per family', async () => {
  const { p2 } = ctx;
  const st = await ok(p2.rpc('parent_get_state'));
  const kid = await ok(p2.rpc('parent_save_child', { p_child: { name: 'Kabir', dob: dobMonthsAgo(40) } }));
  for (let i = 0; i < 5; i++) await ok(p2.rpc('parent_request_booking', { p_child_ids: [kid.id], p_start: await localAt(5 + i, '09:00'), p_hours: 3 }));
  await fails(p2.rpc('parent_request_booking', { p_child_ids: [kid.id], p_start: await localAt(11, '09:00'), p_hours: 3 }), /Too many requests/, 'sixth request blocked');
  assert(st.family, 'family exists');
});

T.test('private helpers and admin bootstrap are not reachable from the apps', async () => {
  await fails(ctx.stranger.rpc('make_admin', { p_email: 'stranger@careops.test' }), /Could not find/, 'not exposed as RPC');
  let denied = false;
  try {
    await db.transaction(async (tx) => {
      await tx.query(`select set_config('role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true)`, [(await ctx.stranger.auth.getUser()).data.user.id]);
      await tx.query(`select private.make_admin('stranger@careops.test')`);
    });
  } catch (e) { denied = /permission denied/.test(e.message); }
  assert(denied, 'direct SQL call denied');
  const r = await db.query(`select private.make_admin('nobody@careops.test') as m`);
  assert(/No account/.test(r.rows[0].m), 'bootstrap explains missing account');
});

T.test('team management: unlink app accounts, keep at least one admin', async () => {
  await ok(ctx.ops.rpc('unlink_app_account', { p_kind: 'caregiver', p_target_id: 'CG-TEST01' }));
  eq((await ok(ctx.cgUser.rpc('cg_get_state'))).caregiver, null, 'caregiver unlinked');
  const team = await ok(admin.rpc('list_team'));
  eq(team.members.length, 2, 'two members');
  const me = (await admin.auth.getUser()).data.user.id;
  await fails(admin.rpc('remove_team_member', { p_user_id: me }), /last admin/, 'last admin protected');
  await fails(ctx.ops.rpc('remove_team_member', { p_user_id: me }), /Only admins/, 'ops cannot remove');
});

process.exitCode = await T.run();
