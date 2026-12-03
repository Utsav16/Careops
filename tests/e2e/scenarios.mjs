// Browser end-to-end scenarios. Each one boots an app against a fresh database (see harness.mjs), then clicks through
// a real flow and checks what was written. Run them all with:  node tests/e2e/run.mjs
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const SN = () => window.SN;
const dayKey = (ms) => SN().util.dayKey(ms);
const inr = (n) => SN().util.inr(n);

// ---------- data the "team" sets up directly in the database ----------
async function caregiver(t, o = {}) {
  const now = Date.now();
  const verification = o.verified === false ? {} : { idAt: now - 30 * DAY, policeAt: now - 20 * DAY, trainingHours: 48 };
  const r = await t.one(
    `insert into public.caregivers (name, phone, area_id, languages, skills, verification, hue, experience_years)
     values ($1, $2, $3, $4, $5, $6::jsonb, 140, 6) returning id`,
    [o.name || 'Lakshmi Gowda', o.phone || '+91 98450 11111', o.area || 'hsr', o.languages || ['Kannada', 'Hindi', 'English'],
      o.skills || ['newborn', 'infant', 'toddler', 'school'], JSON.stringify(verification)]);
  return r.id;
}
async function family(t, o = {}) {
  const childId = 'CH-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const r = await t.one(
    `insert into public.families (name, phone, area_id, society, address, notes, children, source)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, 'WhatsApp') returning id`,
    [o.name || 'Priya Sharma', '+91 90000 22222', o.area || 'hsr', o.society || 'Maple Heights', o.address || 'Tower B, Flat 1203',
      o.notes || '', JSON.stringify([{ id: childId, name: o.child || 'Ira', dob: Date.now() - (o.childMonths || 30) * 30.44 * DAY }])]);
  return { id: r.id, childId };
}
async function booking(t, o) {
  const start = new Date(o.start), end = new Date(o.start + (o.hours || 3) * HOUR);
  const r = await t.one(
    `insert into public.bookings (family_id, child_ids, area_id, start_at, end_at, hours, care_type, status, cg_id, assigned_at, price, notes, channel)
     values ($1, $2, $3, $4, $5, $6, 'toddler', $7, $8, case when $8::text is null then null else now() end, $9, $10, $11) returning id`,
    [o.familyId, [o.childId], o.area || 'hsr', start, end, o.hours || 3, o.status || 'unassigned', o.cgId || null, o.price || 899, o.notes || '', o.channel || 'whatsapp']);
  return r.id;
}
const refreshParent = () => SN().parentApp.refresh(true, false);
const refreshCaregiver = () => SN().caregiverApp.refresh(true, false);
const flushOps = async () => { await SN().sync.flush(); };
const route = async (t, hash) => { location.hash = hash; await t.sleep(120); };

export const SCENARIOS = {
  // ---------------------------------------------------------------- parent app
  parent: {
    async setup(t) { return { client: t.client(), email: 'meera@e2e.test', password: 'e2e-pass-123' }; },
    steps: [
      ['shows the sign-in screen', async (t) => {
        await t.see('Sign in');
        await t.shot('parent-1-signin');
      }],
      ['creates an account', async (t, c) => {
        await t.click('[data-act="auth-mode"][data-m="signup"]');
        await t.fill('#au-name', 'Meera Iyer');
        await t.fill('#au-email', c.email);
        await t.fill('#au-password', c.password);
        await t.submit('form[data-form="auth-signup"]');
        await t.see('Tell us about your home');
        t.eq((await t.el('#po-name')).value, 'Meera Iyer', 'name carried over from sign-up');
        await t.shot('parent-2-onboarding');
      }],
      ['saves the family profile and first child', async (t, c) => {
        await t.fill('#po-phone', '+91 98450 12345');
        await t.fill('#po-area', 'hsr');
        await t.fill('#po-society', 'Maple Heights');
        await t.fill('#po-address', 'Tower B, Flat 1203');
        await t.fill('#po-child', 'Aarav');
        await t.fill('#po-dob', dayKey(Date.now() - 2 * 365.25 * DAY));
        await t.submit('form[data-form="p-onboard"]');
        await t.see('Need a hand today?');
        const f = await t.one('select f.* from public.families f join auth.users u on u.id = f.user_id where u.email = $1', [c.email]);
        t.expect(f, 'family row created');
        t.eq(f.area_id, 'hsr', 'area');
        t.eq(f.children.length, 1, 'children');
        t.eq(f.children[0].name, 'Aarav', 'child name');
        t.eq(f.source, 'Parent app', 'source');
        Object.assign(c, { familyId: f.id, childId: f.children[0].id });
        await t.shot('parent-3-home');
      }],
      ['requests a booking at the price shown', async (t, c) => {
        await t.click('[data-act="p-book"]');
        await t.see('Who needs care?');
        await t.click('[data-act="p-set"][data-k="day"][data-v="1"]');
        await t.click('[data-act="p-set"][data-k="start"][data-v="10"]');
        await t.click('[data-act="p-set"][data-k="hours"][data-v="3"]');
        await t.fill('#p-notes', 'Nap at 1 pm');
        const totalRow = t.$$('.ph-row').find((r) => /^Total/.test(r.textContent));
        const shown = totalRow.querySelectorAll('b')[1].textContent;
        await t.shot('parent-4-book');
        await t.click('[data-act="p-submit"]');
        await t.see('Finding your babysitter');
        const b = await t.one('select * from public.bookings where family_id = $1', [c.familyId]);
        t.eq(b.status, 'unassigned', 'status');
        t.eq(inr(b.price), shown, 'server price matches the price shown');
        t.eq(b.notes, 'Nap at 1 pm', 'notes');
        t.eq(b.channel, 'app', 'channel');
        t.eq(new Date(b.start_at).getHours(), 10, 'start hour');
        c.bookingId = b.id;
        await t.shot('parent-5-requested');
      }],
      ['sees the caregiver and visit code as soon as the team assigns (live update)', async (t, c) => {
        c.cgId = await caregiver(t, { name: 'Lakshmi Gowda' });
        await t.q(`update public.bookings set status = 'assigned', cg_id = $2, assigned_at = now() where id = $1`, [c.bookingId, c.cgId]);
        await t.see('Lakshmi is confirmed');
        const { visit_code: code } = await t.one('select visit_code from public.bookings where id = $1', [c.bookingId]);
        await t.see(code);
        await t.see('Police verified');
        await t.shot('parent-6-assigned');
      }],
      ['follows the visit to the end and reads the summary', async (t, c) => {
        await t.q(`update public.bookings set status = 'en_route', en_route_at = now(), eta = now() + interval '20 minutes' where id = $1`, [c.bookingId]);
        await t.see('Lakshmi is on the way');
        await t.q(`update public.bookings set status = 'checked_in', check_in_at = now() where id = $1`, [c.bookingId]);
        await t.see('Lakshmi is with Aarav');
        await t.gone('Your visit code');
        await t.q(`update public.bookings set status = 'completed', completed_at = now(), payout = 405,
                   checklist = '{"fed": true, "nap": true, "diaper": false, "activities": ["Story time"], "note": "Lovely afternoon"}'::jsonb where id = $1`, [c.bookingId]);
        await t.see('Visit summary');
        await t.see('Lovely afternoon');
      }],
      ['rates the visit', async (t, c) => {
        await t.click('[data-act="p-star"][data-v="5"]');
        await t.fill('textarea[name="review"]', 'Wonderful with Aarav');
        await t.submit('form[data-form="p-rate"]');
        await t.see('Your rating');
        const b = await t.one('select rating, review from public.bookings where id = $1', [c.bookingId]);
        t.eq(b.rating, 5, 'rating');
        t.eq(b.review, 'Wonderful with Aarav', 'review');
        await t.shot('parent-7-rated');
      }],
      ['rebooks the same caregiver, then cancels', async (t, c) => {
        await t.click('[data-act="p-back"]');
        await t.see('Book Lakshmi again');
        await t.click('[data-act="p-book"][data-fav]');
        await t.see('ask for');
        await t.click('[data-act="p-set"][data-k="day"][data-v="2"]');
        await t.click('[data-act="p-set"][data-k="start"][data-v="15"]');
        await t.click('[data-act="p-set"][data-k="hours"][data-v="6"]');
        await t.click('[data-act="p-submit"]');
        await t.see('Finding your babysitter');
        const b = await t.one(`select * from public.bookings where family_id = $1 and status = 'unassigned'`, [c.familyId]);
        t.eq(Number(b.hours), 6, 'hours');
        const f = await t.one('select preferred_cg_ids from public.families where id = $1', [c.familyId]);
        t.expect(f.preferred_cg_ids.includes(c.cgId), 'favourite caregiver remembered');
        await t.click('[data-act="p-cancel"]');
        await t.see('Cancel this booking?');
        await t.shot('parent-8-cancel');
        await t.click('[data-act="p-cancel-go"]', 'Plans changed');
        await t.see('This booking was cancelled');
        const x = await t.one('select status, cancel_reason, cancelled_by from public.bookings where id = $1', [b.id]);
        t.eq(x.status + '/' + x.cancel_reason + '/' + x.cancelled_by, 'cancelled/Plans changed/parent', 'cancellation saved');
      }],
      ['messages the team and sees the reply', async (t, c) => {
        await t.click('[data-act="p-tab"][data-k="messages"]');
        await t.see('Send us a message');
        await t.click('[data-act="p-newmsg"]');
        await t.fill('#p-subj', 'Invoice');
        await t.fill('#p-text', 'Could you send an invoice for last week?');
        await t.submit('form[data-form="p-newmsg"]');
        await t.see('Could you send an invoice for last week?');
        const tk = await t.one('select * from public.tickets where family_id = $1', [c.familyId]);
        t.eq(tk.from_role, 'parent', 'ticket from the parent');
        await t.q(`update public.tickets set messages = messages || jsonb_build_array(jsonb_build_object('from', 'ops', 'text', 'Sent to your email!', 'at', (extract(epoch from now()) * 1000)::bigint)) where id = $1`, [tk.id]);
        await t.see('Sent to your email!');
        await t.shot('parent-9-thread');
        await t.fill('#p-reply-text', 'Got it, thanks!');
        await t.submit('form[data-form="p-reply"]');
        await t.see('Got it, thanks!');
        const tk2 = await t.one('select messages from public.tickets where id = $1', [tk.id]);
        t.eq(tk2.messages.length, 3, 'reply saved');
      }],
      ['adds a child and edits the profile', async (t, c) => {
        await t.click('[data-act="p-tab"][data-k="profile"]');
        await t.see('Children');
        await t.click('button.btn[data-act="p-child"]');
        await t.fill('#po-cname', 'Diya');
        await t.fill('#po-cdob', dayKey(Date.now() - 120 * DAY));
        await t.submit('form[data-form="p-child"]');
        await t.see('Diya');
        const f = await t.one('select children from public.families where id = $1', [c.familyId]);
        t.eq(f.children.length, 2, 'second child saved');
        await t.click('[data-act="p-edit-profile"]');
        await t.fill('#po-society', 'Oak Residency');
        await t.submit('form[data-form="p-profile"]');
        await t.see('Oak Residency');
        t.eq((await t.one('select society from public.families where id = $1', [c.familyId])).society, 'Oak Residency', 'profile saved');
        await t.shot('parent-10-profile');
      }],
      ['signs out and back in', async (t, c) => {
        await t.click('.ph-btn[data-act="p-signout"]');
        await t.see('Sign in');
        await t.fill('#au-email', c.email);
        await t.fill('#au-password', 'wrong-password');
        await t.submit('form[data-form="auth-signin"]');
        await t.see('Wrong email or password');
        await t.fill('#au-password', c.password);
        await t.submit('form[data-form="auth-signin"]');
        await t.see('Need a hand today?');
      }],
      ['asks for a password reset link', async (t, c) => {
        await t.click('[data-act="p-tab"][data-k="profile"]');
        await t.click('.ph-btn[data-act="p-signout"]');
        await t.click('[data-act="auth-mode"][data-m="reset"]');
        await t.fill('#au-email', c.email);
        await t.submit('form[data-form="auth-reset"]');
        await t.see('a reset link is on its way');
      }],
    ],
  },

  // Opening the emailed reset link signs the parent in and asks for a new password.
  'parent-recovery': {
    async setup(t) {
      const client = await t.user('nisha@e2e.test', { name: 'Nisha' });
      return { client };
    },
    steps: [
      ['asks for a new password, then opens the app', async (t) => {
        await t.see('Choose a new password');
        await t.fill('#au-password', 'brand-new-pass-1');
        await t.submit('form[data-form="auth-newpass"]');
        await t.see('Tell us about your home');
        t.eq((await t.one(`select encrypted_password from auth.users where email = 'nisha@e2e.test'`)).encrypted_password, 'brand-new-pass-1', 'password changed');
      }],
    ],
  },

  'parent-invite': {
    async setup(t) {
      const admin = await t.user('admin@e2e.test', { role: 'admin' });
      const fam = await family(t, { name: 'Priya Sharma' });
      const inv = await t.rpc(admin, 'create_invite', { p_kind: 'family', p_target_id: fam.id, p_role: 'ops' });
      const client = await t.user('priya@e2e.test', { name: 'Priya' });
      return { client, code: inv.code, familyId: fam.id };
    },
    steps: [
      ['links to the family the team already created', async (t, c) => {
        await t.see('Already booked with us');
        await t.fill('#p-code', 'WRNG-CODE');
        await t.click('[data-act="p-redeem"]');
        await t.see('not valid');
        await t.fill('#p-code', c.code.toLowerCase());
        await t.click('[data-act="p-redeem"]');
        await t.see('Hi Priya');
        const f = await t.one('select f.user_id, u.email from public.families f join auth.users u on u.id = f.user_id where f.id = $1', [c.familyId]);
        t.eq(f.email, 'priya@e2e.test', 'family linked to the account');
        await t.shot('parent-11-linked');
      }],
    ],
  },

  'parent-no-areas': {
    seed: false,
    async setup(t) { return { client: await t.user('early@e2e.test', { name: 'Early Bird' }) }; },
    steps: [
      ['explains that bookings are not open yet', async (t) => {
        await t.see('We are not taking bookings yet');
        await t.shot('parent-12-no-areas');
      }],
    ],
  },

  // ---------------------------------------------------------------- caregiver app
  caregiver: {
    async setup(t) {
      const admin = await t.user('admin@e2e.test', { role: 'admin' });
      await t.q(`update public.settings set data = data || '{"supportPhone": "+91 80000 00000"}'::jsonb where id = 1`);
      const cgId = await caregiver(t, { name: 'Lakshmi Gowda', area: 'hsr' });
      const fam = await family(t, { name: 'Priya Sharma', area: 'harlur', address: 'Tower A, Flat 502', notes: 'Allergic to peanuts' });
      const now = Date.now();
      const first = await booking(t, { familyId: fam.id, childId: fam.childId, area: 'harlur', start: now + 30 * MIN, hours: 3, cgId, status: 'assigned', notes: 'Please bring the blocks' });
      const second = await booking(t, { familyId: fam.id, childId: fam.childId, area: 'harlur', start: now + 100 * MIN, hours: 3, cgId, status: 'assigned' });
      const inv = await t.rpc(admin, 'create_invite', { p_kind: 'caregiver', p_target_id: cgId, p_role: 'ops' });
      const client = await t.user('lakshmi@e2e.test', { name: 'Lakshmi Gowda' });
      return { client, cgId, first, second, code: inv.code, firstStart: now + 30 * MIN };
    },
    steps: [
      ['links the caregiver profile with an invite code', async (t, c) => {
        await t.see('Link your caregiver profile');
        await t.shot('caregiver-1-link');
        await t.fill('#c-code', c.code);
        await t.click('[data-act="c-redeem"]');
        await t.see('Start travel');
        await t.see('Allergic to peanuts');
        await t.see('Please bring the blocks');
        t.expect((await t.one('select user_id from public.caregivers where id = $1', [c.cgId])).user_id, 'caregiver linked');
        const { visit_code: code } = await t.one('select visit_code from public.bookings where id = $1', [c.first]);
        t.expect(!t.$('.ph-card.hero').textContent.includes(code), 'the visit code is not shown to the caregiver');
        t.expect(!/visit_?code/i.test(JSON.stringify(SN().caregiverApp.state.data)), 'the visit code is not sent to the caregiver app');
        await t.shot('caregiver-2-today');
      }],
      ['switches language', async (t) => {
        await t.click('[data-act="c-lang"][data-v="kn"]');
        await t.see('ಹೊರಡುತ್ತಿದ್ದೇನೆ');
        await t.shot('caregiver-3-kannada');
        await t.click('[data-act="c-lang"][data-v="hi"]');
        await t.see('यात्रा शुरू करें');
        await t.click('[data-act="c-lang"][data-v="en"]');
        await t.see('Start travel');
      }],
      ['starts travel', async (t, c) => {
        await t.click('[data-act="c-start"]');
        await t.see('I have arrived');
        t.eq((await t.one('select status from public.bookings where id = $1', [c.first])).status, 'en_route', 'en route saved');
      }],
      ['rejects a wrong visit code and counts the attempt', async (t, c) => {
        const { visit_code: code } = await t.one('select visit_code from public.bookings where id = $1', [c.first]);
        c.visitCode = code;
        await t.click('[data-act="c-sheet"][data-s="code"]');
        await t.fill('#c-code-in', code === '1234' ? '4321' : '1234');
        await t.submit('form[data-form="c-code"]');
        await t.see('4 tries left');
        t.eq((await t.one('select code_attempts from public.bookings where id = $1', [c.first])).code_attempts, 1, 'attempt counted');
        await t.shot('caregiver-4-wrong-code');
      }],
      ['checks in with the right code', async (t, c) => {
        await t.fill('#c-code-in', c.visitCode);
        await t.submit('form[data-form="c-code"]');
        await t.see('Visit in progress');
        t.eq((await t.one('select status from public.bookings where id = $1', [c.first])).status, 'checked_in', 'checked in');
      }],
      ['logs activities and finishes the visit', async (t, c) => {
        await t.click('[data-act="c-log"][data-k="fed"]');
        await t.click('[data-act="c-log"][data-k="story"]');
        const saved = JSON.parse(localStorage.getItem('careops.caregiver.log') || '{}');
        t.expect(saved[c.first] && saved[c.first].fed && saved[c.first].story, 'activity log kept on the phone');
        await t.click('[data-act="c-sheet"][data-s="finish"]');
        await t.see('Note for the parent');
        await t.fill('#c-note', 'Ate well and napped');
        await t.shot('caregiver-5-finish');
        await t.submit('form[data-form="c-finish"]');
        await t.see('Next visit');
        const b = await t.one('select status, checklist, payout from public.bookings where id = $1', [c.first]);
        t.eq(b.status, 'completed', 'completed');
        t.eq(b.checklist.fed, true, 'fed');
        t.eq(b.checklist.activities.join(','), 'Story time', 'activities');
        t.eq(b.checklist.note, 'Ate well and napped', 'note');
        t.eq(b.payout, 405, 'payout');
      }],
      ['reports a delay on the next visit', async (t, c) => {
        await t.click('[data-act="c-sheet"][data-s="late"]');
        await t.click('[data-act="c-late"][data-m="20"]');
        await t.see('I have arrived');
        const b = await t.one('select status, eta from public.bookings where id = $1', [c.second]);
        t.eq(b.status, 'en_route', 'status');
        t.expect(Math.abs(new Date(b.eta).getTime() - (Date.now() + 20 * MIN)) < 2 * MIN, 'eta about 20 minutes away');
      }],
      ['gives up a visit so the team can send a backup', async (t, c) => {
        await t.click('[data-act="c-sheet"][data-s="drop"]');
        await t.click('[data-act="c-drop"]', 'Transport issue');
        await t.see(/No more visits today|Day off/);
        const b = await t.one('select status, cg_id, prev_cg_ids, flags from public.bookings where id = $1', [c.second]);
        t.eq(b.status, 'unassigned', 'back to unassigned');
        t.eq(b.cg_id, null, 'caregiver removed');
        t.expect(b.prev_cg_ids.includes(c.cgId) && b.flags.needsBackup === true, 'flagged for a backup');
      }],
      ['turns urgent jobs off', async (t, c) => {
        await t.click('[data-act="c-urgent"]');
        await t.waitFor(async () => (await t.one('select urgent_opt_in from public.caregivers where id = $1', [c.cgId])).urgent_opt_in === false, 'urgent opt-out saved');
        await t.el('.sw:not(.on)');
      }],
      ['shows earnings and paid weeks', async (t, c) => {
        await t.click('[data-act="c-tab"][data-k="earn"]');
        const ws = SN().util.weekStart(Date.now());
        const expected = c.firstStart >= ws && c.firstStart < ws + 7 * DAY ? 405 : 0;
        await t.see(inr(expected));
        await t.see('No payouts yet');
        await t.q(`insert into public.payouts (cg_id, week_start, amount, visits, ref) values ($1, $2, 1250, 3, 'UPI-123')`, [c.cgId, new Date(ws - 7 * DAY)]);
        await t.see('UPI-123');
        await t.see(inr(1250));
        await t.shot('caregiver-6-earnings');
      }],
      ['messages the team', async (t) => {
        await t.click('[data-act="c-tab"][data-k="more"]');
        t.expect(t.$('a.ph-btn[href="tel:+918000000000"]'), 'call button uses the support number');
        await t.click('[data-act="c-newmsg"]');
        await t.fill('#c-subj', 'Leave on Friday');
        await t.fill('#c-text', 'Can I take Friday off?');
        await t.submit('form[data-form="c-newmsg"]');
        await t.see('Can I take Friday off?');
        t.eq((await t.one(`select count(*)::int n from public.tickets where from_role = 'caregiver'`)).n, 1, 'ticket saved');
        await t.shot('caregiver-7-thread');
      }],
      ['a visit the team assigns appears by itself', async (t, c) => {
        await t.click('[data-act="c-tab"][data-k="week"]');
        const fam = await family(t, { name: 'Rahul Menon', child: 'Rohan', area: 'hsr' });
        await booking(t, { familyId: fam.id, childId: fam.childId, start: SN().util.atHour(SN().util.addDays(Date.now(), 1), 11), hours: 3, cgId: c.cgId, status: 'assigned' });
        await t.see('Rohan', 4000);
      }],
      ['shows training and profile', async (t) => {
        await t.click('[data-act="c-tab"][data-k="more"]');
        await t.click('[data-act="c-training"]');
        await t.see('48 / 48 h');
        await t.shot('caregiver-8-training');
        await t.click('[data-act="c-back"]');
        await t.click('[data-act="c-profile"]');
        await t.see('Police verification');
        await t.shot('caregiver-9-profile');
      }],
    ],
  },

  // ---------------------------------------------------------------- ops console
  ops: {
    async setup(t) { return { client: await t.user('admin@e2e.test', { role: 'admin', name: 'Asha Rao' }) }; },
    steps: [
      ['opens an empty console with a setup checklist', async (t) => {
        await t.see('Get CareOps running');
        await t.see('Live');
        await t.shot('ops-1-dashboard');
      }],
      ['adds a caregiver', async (t, c) => {
        await route(t, '#/caregivers');
        await t.click('[data-act="cg-add"]');
        await t.fill('#ce-name', 'Lakshmi Gowda');
        await t.fill('#ce-area', 'hsr');
        await t.fill('#ce-phone', '+91 98450 11111');
        await t.check('input[name="lang"][value="Kannada"]', true);
        await t.fill('#ce-id', dayKey(Date.now() - 20 * DAY));
        await t.fill('#ce-pol', dayKey(Date.now() - 10 * DAY));
        await t.fill('#ce-hrs', '48');
        await t.submit('form[data-form="cgEdit"]');
        await t.see('Lakshmi Gowda');
        await flushOps();
        const r = await t.one('select * from public.caregivers');
        t.eq(r.name, 'Lakshmi Gowda', 'caregiver saved');
        t.expect(r.verification.policeAt > 0 && r.languages.includes('Kannada'), 'verification and languages saved');
        c.cgId = r.id;
        await t.shot('ops-2-caregiver');
      }],
      ['creates a caregiver app invite', async (t, c) => {
        await t.click('[data-act="cg-invite"]');
        const code = (await t.el('.invite-code')).textContent.trim();
        const inv = await t.one('select * from public.invites where code = $1', [code]);
        t.eq(inv.kind + '/' + inv.target_id, 'caregiver/' + c.cgId, 'invite stored for this caregiver');
        await t.shot('ops-3-invite');
        await t.click('.ov [data-act="close"]');
      }],
      ['adds a family with a child', async (t, c) => {
        await route(t, '#/families');
        await t.click('[data-act="fam-add"]');
        await t.fill('#fe-name', 'Priya Sharma');
        await t.fill('#fe-phone', '+91 90000 22222');
        await t.fill('#fe-area', 'hsr');
        await t.fill('#fe-society', 'Maple Heights');
        await t.fill('#fe-address', 'Tower B, Flat 1203');
        await t.fill('#fe-child', 'Ira');
        await t.fill('#fe-dob', dayKey(Date.now() - 400 * DAY));
        await t.submit('form[data-form="famEdit"]');
        await t.see('Priya Sharma');
        await flushOps();
        const f = await t.one('select * from public.families');
        t.eq(f.children.length, 1, 'child saved');
        c.familyId = f.id;
      }],
      ['books and assigns a visit', async (t, c) => {
        await t.click('[data-act="new-booking"]');
        await t.fill('#nb-fam', c.familyId);
        const U = SN().util;
        let day = 1;
        while (new Date(U.addDays(U.startOfDay(Date.now()), day)).getDay() === 0) day++;
        await t.fill('#nb-day', String(day));
        await t.fill('#nb-st', '10');
        await t.submit('form[data-form="newBooking"]');
        await t.click('[data-act="assign"]');
        await flushOps();
        const b = await t.one('select * from public.bookings');
        t.eq(b.status + '/' + b.cg_id, 'assigned/' + c.cgId, 'assigned booking saved');
        t.expect(/^\d{4}$/.test(b.visit_code), 'visit code generated by the database');
        await t.shot('ops-4-booking');
        await t.click('.ov [data-act="close"]');
      }],
      ['sees a parent-app request the moment it is made', async (t, c) => {
        const childId = (await t.one('select children from public.families where id = $1', [c.familyId])).children[0].id;
        await booking(t, { familyId: c.familyId, childId, start: Date.now() + 2 * DAY, hours: 6, channel: 'app' });
        await t.see('New request · Priya S.', 4000); // live update + alert, no refresh needed
        t.eq(SN().store.state.bookings.length, 2, 'new request loaded');
      }],
      ['invites a teammate', async (t) => {
        await route(t, '#/settings');
        await t.click('[data-act="invite-staff"]');
        const code = (await t.el('.invite-code')).textContent.trim();
        t.eq((await t.one('select kind from public.invites where code = $1', [code])).kind, 'staff', 'staff invite stored');
        await t.click('.ov [data-act="close"]');
      }],
      ['adds a service area and changes a price', async (t) => {
        await t.fill('#ar-preset', 'koramangala');
        await t.fill('#ar-status', 'next');
        await t.submit('form[data-form="area-add"]');
        await flushOps();
        t.eq((await t.one(`select status from public.areas where id = 'koramangala'`)).status, 'next', 'area saved');
        const input = await t.el('[data-change="set-setting"][data-path="pricing.3"]');
        input.value = '999';
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await flushOps();
        t.eq(Number((await t.one('select data from public.settings where id = 1')).data.pricing['3']), 999, 'price saved');
        await t.shot('ops-5-settings');
      }],
      ['renders every screen without errors', async (t) => {
        for (const n of SN().app.NAV) {
          await route(t, '#/' + n.r);
          await t.el('.content');
          t.noAppError();
          if (n.r === 'dispatch' || n.r === 'schedule' || n.r === 'insights') await t.shot('ops-6-' + n.r);
        }
      }],
    ],
  },

  'ops-invite': {
    async setup(t) {
      const admin = await t.user('admin@e2e.test', { role: 'admin' });
      const inv = await t.rpc(admin, 'create_invite', { p_kind: 'staff', p_target_id: null, p_role: 'ops' });
      return { client: await t.user('ravi@e2e.test', { name: 'Ravi' }), code: inv.code };
    },
    steps: [
      ['asks a new account for a team invite', async (t) => {
        await t.see('Team access needed');
        await t.see('private.make_admin');
        await t.shot('ops-7-noaccess');
      }],
      ['joins the team with the code', async (t, c) => {
        await t.fill('#team-code', c.code);
        await t.click('[data-act="redeem-team"]');
        await t.see('Control tower');
        t.eq((await t.one(`select count(*)::int n from public.staff where role = 'ops'`)).n, 1, 'joined as ops');
      }],
    ],
  },

  // ---------------------------------------------------------------- sign-up with an email that already has an account
  'parent-duplicate-email': {
    async setup(t) {
      await t.user('taken@e2e.test', { name: 'Existing Parent' });
      return { client: t.client() };
    },
    steps: [
      ['refuses a second account for the same email', async (t) => {
        await t.click('[data-act="auth-mode"][data-m="signup"]');
        await t.fill('#au-name', 'Someone Else');
        await t.fill('#au-email', '  Taken@E2E.test ');
        await t.fill('#au-password', 'another-pass-1');
        await t.submit('form[data-form="auth-signup"]');
        await t.see('already has an account');
        t.eq((await t.one(`select count(*)::int n from auth.users where lower(email) = 'taken@e2e.test'`)).n, 1, 'still one account');
        await t.shot('parent-13-duplicate-email');
      }],
      ['also when "Confirm email" is switched on', async (t, c) => {
        c.client.__setConfirmEmail(true);
        await t.submit('form[data-form="auth-signup"]');
        await t.see('already has an account');
      }],
      ['a new email must be confirmed before signing in', async (t) => {
        await t.fill('#au-email', 'fresh@e2e.test');
        await t.submit('form[data-form="auth-signup"]');
        await t.see('Check your email');
        await t.click('[data-act="auth-mode"][data-m="signin"]');
        await t.fill('#au-email', 'fresh@e2e.test');
        await t.fill('#au-password', 'another-pass-1');
        await t.submit('form[data-form="auth-signin"]');
        await t.see('confirm your email');
      }],
    ],
  },

  // ---------------------------------------------------------------- reloading a page keeps you signed in and in place
  'parent-reload': {
    persist: true,
    async setup(t) {
      const client = await t.user('reload@e2e.test', { app: true, name: 'Kiara Parent' });
      const fam = await family(t, { name: 'Kiara Parent', child: 'Kiara' });
      await t.q('update public.families set user_id = $2 where id = $1', [fam.id, client.__session().user.id]);
      const cgId = await caregiver(t, { name: 'Kavya Reddy' });
      const bookingId = await booking(t, { familyId: fam.id, childId: fam.childId, start: Date.now() + 26 * HOUR, hours: 3, cgId, status: 'assigned' });
      return { bookingId };
    },
    steps: [
      ['opens a booking', async (t, c) => {
        await t.see('Need a hand today?');
        await t.click('[data-act="p-track"][data-id="' + c.bookingId + '"]');
        await t.see('Your visit code');
        t.eq(location.hash, '#/track/' + c.bookingId, 'the screen has its own address');
      }],
      ['reloads the page', async (t, c) => { await t.reload(c); }],
      ['comes back signed in, on the same screen', async (t, c) => {
        await t.see('Your visit code');
        t.eq(location.hash, '#/track/' + c.bookingId, 'address kept');
      }],
      ['the Back button returns to the previous screen', async (t) => {
        history.back();
        await t.see('Need a hand today?');
      }],
    ],
  },
  'caregiver-reload': {
    persist: true,
    async setup(t) {
      const client = await t.user('reload-cg@e2e.test', { app: true, name: 'Divya Nair' });
      const cgId = await caregiver(t, { name: 'Divya Nair' });
      await t.q('update public.caregivers set user_id = $2 where id = $1', [cgId, client.__session().user.id]);
      return { cgId };
    },
    steps: [
      ['opens Earnings in Kannada', async (t) => {
        await t.see(/No more visits today|Day off/);
        await t.click('[data-act="c-tab"][data-k="earn"]');
        await t.click('[data-act="c-lang"][data-v="kn"]');
        await t.see('ಈ ವಾರ');
        t.eq(location.hash, '#/earnings', 'the tab has its own address');
      }],
      ['reloads the page', async (t, c) => { await t.reload(c); }],
      ['comes back signed in, on Earnings, still in Kannada', async (t) => {
        await t.see('ಈ ವಾರ');
        t.eq(location.hash, '#/earnings', 'address kept');
      }],
    ],
  },
  'ops-reload': {
    persist: true,
    async setup(t) { await t.user('admin-reload@e2e.test', { app: true, role: 'admin' }); return {}; },
    steps: [
      ['opens Dispatch and adds a caregiver', async (t) => {
        await t.see('Control tower');
        location.hash = '#/dispatch';
        await t.see('Dispatch');
        const r = SN().store.actions.addCaregiver({ name: 'Rekha Patil', area: 'hsr', phone: '+91 90000 33333', skills: ['toddler', 'school'] });
        t.expect(r.cg, 'caregiver added ' + (r.error || ''));
        await flushOps();
      }],
      ['reloads the page', async (t, c) => { await t.reload(c); }],
      ['comes back signed in, on Dispatch, with the data', async (t) => {
        await t.see('Dispatch');
        t.eq(location.hash, '#/dispatch', 'route kept');
        t.eq(SN().store.state.caregivers.length, 1, 'data loaded again');
      }],
    ],
  },
};

// Which page each scenario opens and how big the window is.
export const PAGES = {
  parent: { page: 'parent/index.html', mobile: true },
  'parent-invite': { page: 'parent/index.html', mobile: true },
  'parent-no-areas': { page: 'parent/index.html', mobile: true },
  'parent-recovery': { page: 'parent/index.html', mobile: true, hash: '#access_token=e2e&type=recovery' },
  caregiver: { page: 'caregiver/index.html', mobile: true },
  ops: { page: 'ops/index.html', mobile: false },
  'ops-invite': { page: 'ops/index.html', mobile: false },
  'parent-duplicate-email': { page: 'parent/index.html', mobile: true },
  'parent-reload': { page: 'parent/index.html', mobile: true },
  'caregiver-reload': { page: 'caregiver/index.html', mobile: true },
  'ops-reload': { page: 'ops/index.html', mobile: false },
};
