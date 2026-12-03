// README screenshots. Each scenario fills a throwaway in-browser database with a small, fictional but realistic
// day of operations, then captures the screens shown in the README. Nothing here touches a real project.
//   node tests/e2e/run.mjs --docs        (writes docs/screenshots/*.png; run it during the day for natural times)
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const SN = () => window.SN;
const PUBLIC_SITE = 'https://utsav16.github.io/Careops/';

// ---------- a fictional business, relative to "now" ----------
const CAREGIVERS = [
  ['Lakshmi Gowda', 'hsr', ['Kannada', 'Hindi', 'English'], ['newborn', 'infant', 'toddler', 'school'], 7, 150],
  ['Kavya Reddy', 'harlur', ['Telugu', 'Kannada', 'English'], ['infant', 'toddler', 'school'], 4, 330],
  ['Fatima Sheikh', 'bellandur', ['Hindi', 'Urdu', 'English'], ['newborn', 'infant', 'toddler'], 9, 20],
  ['Meena Selvam', 'bommanahalli', ['Tamil', 'Kannada'], ['toddler', 'school'], 5, 200],
  ['Divya Nair', 'sarjapur', ['Malayalam', 'English', 'Hindi'], ['infant', 'toddler', 'school'], 3, 270],
  ['Rekha Patil', 'hsr', ['Marathi', 'Hindi', 'Kannada'], ['newborn', 'infant', 'toddler'], 11, 95],
  ['Anitha Raj', 'harlur', ['Tamil', 'English'], ['toddler', 'school'], 2, 45],
  ['Sunita Das', 'bellandur', ['Bengali', 'Hindi', 'English'], ['infant', 'toddler', 'school'], 6, 300],
];
const FAMILIES = [
  ['Priya Sharma', 'hsr', 'Maple Heights', 'Tower B, Flat 1203', [['Ira', 30]]],
  ['Ananya Iyer', 'harlur', 'Lakeview Towers', 'Block 4, Flat 402', [['Vihaan', 14]]],
  ['Neha Verma', 'bellandur', 'Green Glen', 'Villa 18', [['Aarav', 4]]],
  ['Sneha Rao', 'sarjapur', 'Palm Grove', 'Tower C, Flat 905', [['Myra', 40], ['Kabir', 72]]],
  ['Ritu Agarwal', 'bommanahalli', 'Silver Oak', 'Flat 207', [['Advik', 22]]],
  ['Deepa Menon', 'hsr', 'Cedar Court', '2nd Floor, 14th Cross', [['Anika', 60]]],
  ['Pallavi Singh', 'bellandur', 'Sunrise Enclave', 'Tower A, Flat 1101', [['Reyansh', 9]]],
  ['Kavitha Murthy', 'harlur', 'Oakwood Residency', 'Flat 312', [['Saanvi', 34]]],
  ['Shalini Jain', 'sarjapur', 'Rosewood Apartments', 'Tower 2, Flat 1504', [['Arjun', 18], ['Riya', 52]]],
  ['Meghana Hegde', 'hsr', 'Lotus Residency', 'Flat 006', [['Ishaan', 26]]],
  ['Sana Qureshi', 'bommanahalli', 'Orchid Gardens', 'Block B, Flat 21', [['Zara', 44]]],
  ['Lavanya Krishnan', 'bellandur', 'Willow Park', 'Tower D, Flat 703', [['Dhruv', 12]]],
];
const PRICE = { 3: 899, 6: 1599, 9: 2199 };
const round15 = (ms) => Math.round(ms / (15 * MIN)) * 15 * MIN;

async function business(t, o = {}) {
  const U = SN().util, E = SN().engine;
  const R = U.rng(20261203);
  const now = Date.now();
  await t.q(`update public.settings set data = data || '{"supportPhone": "+91 98765 43210"}'::jsonb where id = 1`);
  const cgs = [];
  for (let i = 0; i < CAREGIVERS.length; i++) {
    const [name, area, languages, skills, exp, hue] = CAREGIVERS[i];
    const v = { idAt: now - (60 + i * 9) * DAY, policeAt: now - (50 + i * 7) * DAY, trainingHours: 48 };
    const r = await t.one(`insert into public.caregivers (name, phone, area_id, languages, skills, verification, hue, experience_years, joined_at)
      values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9) returning id`, [name, '+91 90000 001' + String(10 + i), area, languages, skills, JSON.stringify(v), hue, exp, new Date(now - (70 + i * 10) * DAY)]);
    cgs.push({ id: r.id, name, area, skills });
  }
  const fams = [];
  for (let i = 0; i < FAMILIES.length; i++) {
    const [name, area, society, address, kids] = FAMILIES[i];
    const children = kids.map(([n, months], k) => ({ id: 'CH-D' + i + 'K' + k, name: n, dob: now - months * 30.44 * DAY }));
    const r = await t.one(`insert into public.families (name, phone, area_id, society, address, children, source, hue, language, joined_at)
      values ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10) returning id`,
      [name, '+91 90000 002' + String(10 + i), area, society, address, JSON.stringify(children), i % 3 ? 'WhatsApp' : 'Parent app', (i * 47) % 360, i % 4 === 0 ? 'Hindi' : 'English', new Date(now - (40 + i * 3) * DAY)]);
    fams.push({ id: r.id, name, area, children, fav: cgs[i % cgs.length] });
  }
  const busy = new Map();
  const free = (cg, a, b) => !(busy.get(cg.id) || []).some(([x, y]) => x < b + 30 * MIN && y > a - 30 * MIN);
  const hold = (cg, a, b) => { if (!busy.has(cg.id)) busy.set(cg.id, []); busy.get(cg.id).push([a, b]); };
  const ids = [];
  async function book(f, start, hours, status, cg, extra = {}) {
    const end = start + hours * HOUR;
    const kids = f.children.slice(0, extra.kids || 1);
    const care = E.careTypeForChildren(kids, start);
    const urgent = !!extra.urgent;
    const price = PRICE[hours] + (urgent ? 149 : 0) + (care === 'newborn' ? 199 : 0) + (kids.length - 1) * 249;
    if (cg) hold(cg, start, end);
    const ts = (x) => (x == null ? null : new Date(x));
    const r = await t.one(`insert into public.bookings (family_id, child_ids, area_id, start_at, end_at, hours, care_type, urgent, status, cg_id, channel, price, payout,
        notes, assigned_at, en_route_at, eta, check_in_at, completed_at, rating, review, rated_at, checklist, cancelled_at, cancel_reason, cancelled_by, created_at)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23::jsonb, $24, $25, $26, $27) returning id`,
      [f.id, kids.map((k) => k.id), f.area, ts(start), ts(end), hours, care, urgent, status, cg ? cg.id : null, extra.channel || (R() < 0.6 ? 'app' : 'whatsapp'), price,
        status === 'completed' ? hours * 115 + 60 : 0, extra.notes || '', ts(extra.assignedAt || (cg ? start - (20 + R.int(0, 30)) * HOUR : null)),
        ts(extra.enRouteAt), ts(extra.eta), ts(extra.checkInAt), ts(extra.completedAt), extra.rating || null, extra.review || null,
        ts(extra.rating ? extra.completedAt + 2 * HOUR : null), extra.checklist ? JSON.stringify(extra.checklist) : null,
        ts(extra.cancelledAt), extra.cancelReason || null, extra.cancelledAt ? 'parent' : null, ts(extra.createdAt || start - (26 + R.int(0, 40)) * HOUR)]);
    ids.push(r.id);
    return r.id;
  }
  const pickCg = (f, care, a, b) => {
    const ok = (c) => c.skills.includes(care) && free(c, a, b);
    if (R() < 0.75 && ok(f.fav)) return f.fav;
    return R.shuffle(cgs).find(ok) || null;
  };
  const HOURS = [9, 10, 11, 14, 15, 16];
  const REVIEWS = ['Lovely with our daughter', 'On time and very caring', 'Great with the baby', 'Kids loved the activities', ''];
  // the last five weeks
  for (let d = 35; d >= 1; d--) {
    const day = U.addDays(U.startOfDay(now), -d);
    for (let n = 4 + R.int(0, 3); n > 0; n--) {
      const f = R.pick(fams);
      const hours = R.weighted([[3, 6], [6, 3], [9, 1]]);
      const startH = R.pick(HOURS.filter((h) => h + hours <= 21));
      const start = U.atHour(day, startH), end = start + hours * HOUR;
      const care = E.careTypeForChildren(f.children.slice(0, 1), start);
      const cg = pickCg(f, care, start, end);
      if (!cg) continue;
      if (R() < 0.07) { await book(f, start, hours, 'cancelled', null, { cancelledAt: start - 5 * HOUR, cancelReason: R.pick(['Plans changed', 'Child unwell']) }); continue; }
      const late = R() < 0.12 ? R.int(6, 15) : R.int(-8, 3);
      const rating = R() < 0.7 ? R.weighted([[5, 15], [4, 4], [3, 1]]) : null;
      await book(f, start, hours, 'completed', cg, {
        enRouteAt: start - 35 * MIN, checkInAt: start + late * MIN, completedAt: end + R.int(0, 8) * MIN, rating, review: rating ? R.pick(REVIEWS) : null,
        checklist: { fed: true, nap: R() < 0.6, diaper: care === 'infant' || care === 'newborn', activities: [R.pick(['Story time', 'Free play', 'Drawing', 'Building blocks'])], note: R.pick(['Had a great time today!', 'Ate well and napped.', 'Played with the blocks and read two books.']) },
      });
    }
  }
  // today, around "now"
  const c = (n) => cgs[n];
  const today = {};
  today.done = await book(fams[5], round15(now - 5 * HOUR), 3, 'completed', c(5), { enRouteAt: round15(now - 5 * HOUR) - 30 * MIN, checkInAt: round15(now - 5 * HOUR) + 2 * MIN, completedAt: round15(now - 2 * HOUR), rating: 5, review: 'Anika didn’t want her to leave!', checklist: { fed: true, nap: true, diaper: false, activities: ['Drawing'], note: 'Drew a family portrait for you.' } });
  today.live1 = await book(fams[1], round15(now - 75 * MIN), 3, 'checked_in', c(1), { enRouteAt: round15(now - 75 * MIN) - 30 * MIN, checkInAt: round15(now - 75 * MIN) - 2 * MIN });
  today.live2 = await book(fams[6], round15(now - 30 * MIN), 6, 'checked_in', c(2), { enRouteAt: round15(now - 30 * MIN) - 25 * MIN, checkInAt: round15(now - 30 * MIN) + 1 * MIN });
  today.late = await book(fams[4], round15(now - 15 * MIN), 3, 'en_route', c(3), { enRouteAt: now - 40 * MIN, eta: now + 12 * MIN, notes: 'Please call when you reach the gate' });
  today.onway = await book(fams[7], round15(now + 30 * MIN), 3, 'en_route', c(6), { enRouteAt: now - 10 * MIN, eta: round15(now + 25 * MIN) });
  today.risk = await book(fams[8], round15(now + 15 * MIN), 6, 'assigned', c(7), { kids: 2 });
  today.later1 = await book(fams[0], round15(now + 3 * HOUR), 3, 'assigned', c(0), { notes: 'Nap at 1 pm. Allergic to peanuts.', channel: 'app' });
  today.later2 = await book(fams[3], round15(now + 4 * HOUR), 3, 'assigned', c(4), { kids: 2 });
  today.urgent = await book(fams[2], round15(now + 105 * MIN), 3, 'unassigned', null, { urgent: true, channel: 'app', createdAt: now - 18 * MIN, notes: 'First time with a babysitter' });
  today.open = await book(fams[9], round15(now + 5 * HOUR), 3, 'unassigned', null, { channel: 'app', createdAt: now - 50 * MIN });
  // tomorrow
  const tmr = U.addDays(U.startOfDay(now), 1);
  for (const [fi, h, hrs, ci] of [[10, 9, 3, 3], [11, 10, 6, 7], [5, 14, 3, 5], [1, 15, 3, 1], [7, 16, 3, 6]]) await book(fams[fi], U.atHour(tmr, h), hrs, 'assigned', c(ci));
  await book(fams[8], U.atHour(tmr, 11), 3, 'unassigned', null, { channel: 'app', kids: 2 });
  // support, hiring, payouts
  const msg = (from, text, ago) => ({ from, text, at: now - ago * MIN });
  await t.q(`insert into public.tickets (channel, from_role, from_name, family_id, type, priority, status, subject, messages, created_at) values
    ('whatsapp', 'parent', 'Ananya I.', $1, 'request', 'normal', 'open', 'Move Saturday to 4 pm?', $2::jsonb, now() - interval '25 minutes'),
    ('app', 'parent', 'Sneha R.', $3, 'request', 'normal', 'open', 'Invoice for November', $4::jsonb, now() - interval '2 hours')`,
    [fams[1].id, JSON.stringify([msg('parent', 'Hi! Can we move Saturday’s visit to 4 pm?', 25)]), fams[3].id, JSON.stringify([msg('parent', 'Could you email me an invoice for November?', 120), msg('ops', 'Sure, sending it this evening.', 100), msg('parent', 'Thank you!', 95)])]);
  for (const [name, stage, src, area, days] of [['Shobha K.', 'screen', 'Referral', 'hsr', 1], ['Nasreen B.', 'screen', 'Job board', 'bellandur', 2], ['Geetha M.', 'id', 'Referral', 'harlur', 3],
    ['Roopa S.', 'id', 'Walk-in', 'sarjapur', 2], ['Asha D.', 'skills', 'Referral', 'hsr', 5], ['Parvathi N.', 'police', 'Job board', 'bommanahalli', 6], ['Mary J.', 'training', 'Referral', 'bellandur', 9], ['Usha R.', 'training', 'Walk-in', 'harlur', 12]]) {
    await t.q(`insert into public.applicants (name, area_id, source, stage, applied_at, stage_at, languages, experience_years, modules) values ($1, $2, $3, $4, $5, $6, '{Kannada,Hindi}', 3, $7::jsonb)`,
      [name, area, src, stage, new Date(now - (days + 4) * DAY), new Date(now - days * DAY), JSON.stringify(stage === 'training' ? { hygiene: true, firstaid: true, newborn: days > 10 } : {})]);
  }
  const ws = U.weekStart(now) - 7 * DAY;
  await t.q(`insert into public.payouts (cg_id, week_start, amount, visits, paid_at, ref)
    select b.cg_id, $1, sum(b.payout) + 50 * count(*) filter (where b.rating = 5), count(*), $2, 'UPI-' || upper(substr(md5(b.cg_id), 1, 6))
    from public.bookings b where b.status = 'completed' and b.start_at >= $1 and b.start_at < $3 group by b.cg_id`, [new Date(ws), new Date(ws + 8 * DAY + 11 * HOUR), new Date(ws + 7 * DAY)]);
  return { cgs, fams, today, now };
}

// Link a fictional account to a family or caregiver (as an invite code would).
async function link(t, table, id, email, name) {
  const client = await t.user(email, { name });
  const uid = client.__session().user.id;
  await t.q(`update public.${table} set user_id = $2 where id = $1`, [id, uid]);
  return client;
}
const docsShot = (t, name) => t.shot(name, { full: false, dir: 'docs' });

export const DOCS = {
  'docs-home': {
    async setup(t) { return { client: t.client() }; },
    steps: [['home page', async (t) => { await t.see('Connected to CareOps'); await docsShot(t, 'home'); }]],
  },

  'docs-ops': {
    async setup(t) {
      const b = await business(t);
      for (let i = 0; i < 3; i++) await link(t, 'caregivers', b.cgs[i].id, 'cg' + i + '@careops.example', b.cgs[i].name);
      return Object.assign(b, { client: await t.user('team@careops.example', { role: 'admin', name: 'Asha Rao' }) });
    },
    steps: [
      ['control tower', async (t) => {
        await t.see('Control tower');
        SN().ui.appUrl = (path) => PUBLIC_SITE + path + '/';
        await t.sleep(400);
        SN().app.render();
        await docsShot(t, 'ops-control-tower');
      }],
      ['dispatch', async (t) => { location.hash = '#/dispatch'; await t.sleep(300); await docsShot(t, 'ops-dispatch'); }],
      ['booking drawer with ranked caregivers', async (t, c) => { SN().ui.open('booking', { id: c.today.urgent }); await t.el('.ov'); await t.sleep(300); await docsShot(t, 'ops-booking'); SN().ui.closeAll(); }],
      ['schedule', async (t) => { location.hash = '#/schedule'; await t.sleep(300); await docsShot(t, 'ops-schedule'); }],
      ['caregivers', async (t) => { location.hash = '#/caregivers'; await t.sleep(300); await docsShot(t, 'ops-caregivers'); }],
      ['insights', async (t) => { location.hash = '#/insights'; await t.sleep(400); await docsShot(t, 'ops-insights'); }],
      ['settings', async (t) => { location.hash = '#/settings'; await t.sleep(300); await docsShot(t, 'ops-settings'); }],
    ],
  },

  'docs-parent': {
    async setup(t) {
      const b = await business(t);
      const f = b.fams[0];
      // a finished visit yesterday that still needs a rating
      const U = SN().util;
      const y = U.atHour(U.addDays(U.startOfDay(Date.now()), -1), 15);
      const done = await t.one(`insert into public.bookings (family_id, child_ids, area_id, start_at, end_at, hours, care_type, status, cg_id, channel, price, payout, assigned_at, en_route_at, check_in_at, completed_at, created_at, checklist)
        values ($1, $2, 'hsr', $3, $4, 3, 'toddler', 'completed', $5, 'app', 899, 405, $6, $7, $8, $9, $10, $11::jsonb) returning id`,
        [f.id, [f.children[0].id], new Date(y), new Date(y + 3 * HOUR), b.cgs[0].id, new Date(y - 20 * HOUR), new Date(y - 30 * MIN), new Date(y - 2 * MIN), new Date(y + 3 * HOUR), new Date(y - 22 * HOUR),
          JSON.stringify({ fed: true, nap: true, diaper: false, activities: ['Story time', 'Building blocks'], note: 'Ira built a tall tower and napped from 1:15 to 2:30.' })]);
      return Object.assign(b, { done: done.id, client: await link(t, 'families', f.id, 'priya@careops.example', 'Priya Sharma') });
    },
    steps: [
      ['home', async (t) => { await t.see('Need a hand today?'); await docsShot(t, 'parent-home'); }],
      ['booking', async (t) => {
        await t.click('[data-act="p-book"]');
        await t.click('[data-act="p-set"][data-k="day"][data-v="1"]');
        await t.click('[data-act="p-set"][data-k="start"][data-v="10"]');
        await t.fill('#p-notes', 'Nap at 1 pm, no screen time please');
        await docsShot(t, 'parent-book');
        await t.click('[data-act="p-back"]');
      }],
      ['tracking with the visit code', async (t, c) => {
        await t.click('[data-act="p-track"][data-id="' + c.today.later1 + '"]');
        await t.see('Your visit code');
        await docsShot(t, 'parent-track');
        await t.click('[data-act="p-back"]');
      }],
      ['visit summary and rating', async (t, c) => {
        await t.click('[data-act="p-track"][data-id="' + c.done + '"]');
        await t.click('[data-act="p-star"][data-v="5"]');
        t.$('form[data-form="p-rate"]').scrollIntoView({ block: 'center' });
        await docsShot(t, 'parent-summary');
      }],
    ],
  },

  'docs-caregiver': {
    async setup(t) {
      const b = await business(t);
      const cg = b.cgs[0];
      const U = SN().util;
      // her next visit, early enough to show "leave by"
      const start = round15(Date.now() + 80 * MIN);
      const next = await t.one(`insert into public.bookings (family_id, child_ids, area_id, start_at, end_at, hours, care_type, status, cg_id, channel, price, assigned_at, notes)
        values ($1, $2, 'harlur', $3, $4, 3, 'toddler', 'assigned', $5, 'app', 899, now() - interval '1 day', 'Please bring the blocks set') returning id`,
        [b.fams[7].id, [b.fams[7].children[0].id], new Date(start), new Date(start + 3 * HOUR), cg.id]);
      void U;
      return Object.assign(b, { next: next.id, client: await link(t, 'caregivers', cg.id, 'lakshmi@careops.example', cg.name) });
    },
    steps: [
      ['today', async (t) => { await t.see('Start travel'); await docsShot(t, 'caregiver-today'); }],
      ['kannada', async (t) => {
        await t.click('[data-act="c-lang"][data-v="kn"]');
        await t.see('ಹೊರಡುತ್ತಿದ್ದೇನೆ');
        await docsShot(t, 'caregiver-kannada');
        await t.click('[data-act="c-lang"][data-v="en"]');
      }],
      ['visit code', async (t) => {
        await t.click('[data-act="c-start"]');
        await t.see('I have arrived');
        await t.click('[data-act="c-sheet"][data-s="code"]');
        await t.el('#c-code-in');
        await docsShot(t, 'caregiver-code');
        await t.click('[data-act="c-close"]');
      }],
      ['visit in progress', async (t, c) => {
        const start = round15(Date.now() - 50 * MIN);
        await t.q(`update public.bookings set status = 'checked_in', start_at = $2, end_at = $3, check_in_at = $4 where id = $1`, [c.next, new Date(start), new Date(start + 3 * HOUR), new Date(start - 2 * MIN)]);
        await t.see('Visit in progress');
        await t.click('[data-act="c-log"][data-k="fed"]');
        await t.click('[data-act="c-log"][data-k="play"]');
        await docsShot(t, 'caregiver-visit');
      }],
      ['earnings', async (t) => { await t.click('[data-act="c-tab"][data-k="earn"]'); await t.see('This week'); await docsShot(t, 'caregiver-earnings'); }],
    ],
  },
};

export const DOCS_PAGES = {
  'docs-home': { page: 'index.html', mobile: false, width: 1280, height: 720 },
  'docs-ops': { page: 'ops/index.html', mobile: false, width: 1440, height: 900 },
  'docs-parent': { page: 'parent/index.html', mobile: true, width: 390, height: 844, scale: 2 },
  'docs-caregiver': { page: 'caregiver/index.html', mobile: true, width: 390, height: 844, scale: 2 },
};
