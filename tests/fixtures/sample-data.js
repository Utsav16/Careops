/* TEST FIXTURES ONLY — never loaded by the apps. Deterministic synthetic data for the engine tests.
   Simulates ~4.5 months of operations (families, bookings, caregivers, hiring, support)
   and then stages a realistic "10:30 AM today" control-tower scenario. All people are fictional. */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const U = SN.util, GEO = SN.geo, E = SN.engine;
  const { MIN, HOUR, DAY } = U;

  // ---- tuning ----
  const LAUNCH_DAYS = 135;            // babysitting launch, days before today
  const APPLICANT_DAYS = 75;          // hiring history kept in the tracker
  const ACQ_START = 1.2, ACQ_END = 10.5; // new families per day at launch → today
  const P_SECOND = 0.8;               // chance a first-time family books again
  const LOYALTY = { regular: 0.9, frequent: 0.82, occasional: 0.7 };
  const GAP_DAYS = { regular: [2, 5], frequent: [5, 12], occasional: [12, 30] };

  const CG_FIRST = ['Lakshmi', 'Savitha', 'Manjula', 'Kavya', 'Revathi', 'Sunita', 'Geetha', 'Pushpa', 'Anitha', 'Shobha', 'Rekha', 'Nirmala', 'Pooja', 'Rani', 'Sangeetha', 'Bhavya', 'Deepa', 'Jyothi', 'Kamala', 'Latha', 'Meena', 'Nandini', 'Padma', 'Radha', 'Roopa', 'Sarala', 'Shanthi', 'Uma', 'Vani', 'Yamuna', 'Asha', 'Chitra', 'Divya', 'Hema', 'Indira', 'Malathi', 'Parvathi', 'Sumathi', 'Tara', 'Vidya', 'Rukmini', 'Sharada', 'Mamatha', 'Shilpa', 'Prema', 'Sujatha', 'Bharathi', 'Gowri', 'Leela', 'Suma'];
  const CG_LAST = ['Gowda', 'Naik', 'Reddy', 'Kumari', 'Devi', 'Shetty', 'Rao', 'Das', 'Patil', 'Murthy', 'Nayak', 'Hegde', 'Bai', 'Pillai', 'Sahu', 'Mondal', 'Yadav', 'Kamble', 'Poojary', 'Achar'];
  const MOM = ['Priya', 'Sneha', 'Ananya', 'Divya', 'Kavitha', 'Meera', 'Shruti', 'Pooja', 'Neha', 'Aditi', 'Ritu', 'Nikita', 'Swati', 'Anjali', 'Deepika', 'Ishita', 'Radhika', 'Tanvi', 'Shreya', 'Aishwarya', 'Pallavi', 'Rashmi', 'Sonal', 'Megha', 'Nandita', 'Varsha', 'Kriti', 'Sakshi', 'Bhavana', 'Harini', 'Lavanya', 'Smitha', 'Archana', 'Roshni', 'Gayathri'];
  const DAD = ['Arjun', 'Rohan', 'Vikram', 'Karthik', 'Rahul', 'Aditya', 'Siddharth', 'Nikhil', 'Varun', 'Abhishek', 'Pranav', 'Ankit', 'Rajesh', 'Suresh', 'Gaurav', 'Manish', 'Ashwin', 'Harsha', 'Kiran', 'Vivek', 'Naveen', 'Sandeep', 'Akash', 'Tarun'];
  const SURNAME = ['Sharma', 'Iyer', 'Menon', 'Reddy', 'Rao', 'Nair', 'Gupta', 'Agarwal', 'Kulkarni', 'Patel', 'Shah', 'Joshi', 'Bhat', 'Hegde', 'Krishnan', 'Subramanian', 'Banerjee', 'Chatterjee', 'Mehta', 'Kapoor', 'Malhotra', 'Singh', 'Verma', 'Desai', 'Pillai', 'Kamath', 'Prasad', 'Mishra', 'Jain', 'Sinha', 'Bose', 'Chopra', 'Saxena', 'Naidu'];
  const KIDS = ['Aarav', 'Vihaan', 'Myra', 'Anaya', 'Kiaan', 'Ira', 'Advik', 'Saanvi', 'Reyansh', 'Aadhya', 'Vivaan', 'Kiara', 'Ayaan', 'Navya', 'Ishaan', 'Tara', 'Aditi', 'Rudra', 'Zoya', 'Arjun', 'Avni', 'Dhruv', 'Mira', 'Kabir', 'Riya', 'Shaurya', 'Pari', 'Atharv', 'Siya', 'Veer', 'Anvi', 'Krish', 'Inaaya', 'Yuvan', 'Aanya', 'Rehaan', 'Nitya', 'Arnav', 'Prisha', 'Vedant'];
  const FAMILY_NOTES = ['Peanut allergy — no nuts anywhere', 'Nap 1–3 PM with white noise on', 'Friendly dog at home; shoes off at the door', 'Screen time max 30 minutes', 'Prefers a Hindi-speaking caregiver', 'Grandmother at home on weekdays', 'Formula feed every 3 hours', 'Pick-up from preschool at 2:30 PM', 'Mild dust allergy — no soft toys on the bed', 'Vegetarian household, no eggs', 'Baby is teething — cold teether in the fridge', 'Older sibling has online class 4–5 PM'];
  const BOOKING_NOTES = ['Back-to-back calls till 1 PM — please keep the kids in the play room', 'Follow the nap routine on the fridge', 'Last feed at 9 AM — next due around noon', 'Pick up from the preschool gate at 2:30 PM', 'No sugar or juice please', 'Please bring the play kit — she loves the kitchen set', 'Grandma will be home; help with the baby only', 'We are at a wedding reception, back by 10 PM', 'First time with CareOps — a little nervous!', 'Doctor appointment for me, back by 1 PM'];
  const REVIEWS = {
    5: ["Didn't want her to leave!", 'Super punctual and so gentle with the baby.', 'Came with a play kit — zero screen time all afternoon.', 'Lifesaver on a crazy work day.', 'Handled the nap and feed exactly as we asked.', 'Kids were calm and happy when we got back.', 'Felt like family. Booking again.', 'Sent updates on WhatsApp — very reassuring.'],
    4: ['Good overall, arrived a few minutes late.', 'Kind and caring, could be firmer about screens.', 'Nice visit, kitchen was left a little messy.', 'Good with the kids, could share more updates.'],
    3: ['Was 25 minutes late, rest was fine.', "Okay visit, my son didn't warm up to her.", 'Forgot to log the feed timings.'],
    2: ['Arrived very late and seemed distracted.'],
    1: ['Did not follow the instructions we left.'],
  };

  function defaultSettings() {
    return {
      pricing: { 3: 899, 6: 1599, 9: 2199 },
      urgentFee: 149, newbornFee: 199, siblingFee: 249, extraHourRate: 299,
      payoutPerHour: 115, travelAllowance: 60, fiveStarBonus: 50,
      maxHoursPerDay: 10, bufferMin: 15, maxTravelMin: 45, lateThresholdMin: 10,
      utilizationCap: 0.8, cgWeeklyHours: 40,
      weights: { continuity: 1, proximity: 1, rating: 1, fairness: 1 },
      autoSim: true, autoRefreshDaily: true,
    };
  }

  // Fictional area metadata used only to shape the synthetic data.
  const FIXTURE_AREAS = {
    hsr: { status: 'live', launchedDaysAgo: 135, weight: 30, societies: ['Maple Heights', 'Silver Oak Residency', 'Lotus Greens', 'Cedar Court', 'Sector 2 Villas', 'Parkside Enclave'] },
    harlur: { status: 'live', launchedDaysAgo: 135, weight: 26, societies: ['Banyan Tree Apartments', 'Orchid Springs', 'Amber Woods', 'Kaveri Residency', 'Fernhill Towers'] },
    sarjapur: { status: 'live', launchedDaysAgo: 112, weight: 20, societies: ['Willow Crest', 'Sunrise Towers', 'Green Glen Enclave', 'Palm Grove', 'Lakeshore Homes'] },
    bommanahalli: { status: 'live', launchedDaysAgo: 90, weight: 13, societies: ['Nilgiri Enclave', 'Lakeview Residency', 'Coral Bay Homes', 'Hosur Road Heights'] },
    bellandur: { status: 'live', launchedDaysAgo: 35, weight: 16, societies: ['Ivory Lake Towers', 'Jasmine Court', 'Riverstone Residency', 'Ecoworld Vista'] },
    koramangala: { status: 'next', waitlist: 46 }, btm: { status: 'next', waitlist: 31 }, ecity: { status: 'next', waitlist: 38 },
    marathahalli: { status: 'next', waitlist: 27 }, whitefield: { status: 'next', waitlist: 52 }, indiranagar: { status: 'next', waitlist: 24 },
    jayanagar: { status: 'next', waitlist: 19 }, hebbal: { status: 'next', waitlist: 14 }, mysore: { status: 'next', waitlist: 9 },
  };
  function fixtureAreas() {
    const list = GEO.CATALOG.filter((a) => FIXTURE_AREAS[a.id]).map((a) => Object.assign({}, a, FIXTURE_AREAS[a.id]));
    GEO.setAreas(list);
    return list;
  }
  // One step of simulated field activity for the tests: caregivers leave on time, check in, finish.
  // Bookings with sim.hold are frozen so the staged scenarios wait for an ops action.
  const simStep = function (s, b, now) {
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


  function generate(opts) {
    const now = opts.now;
    const r = U.rng(opts.seed || 20261128);
    const t0 = U.startOfDay(now);
    const S = defaultSettings();
    const s = {
      version: 1,
      meta: { rev: 1, seededAt: now, clockOffset: 0, anchorDay: U.dayKey(now), next: { booking: 10001, ticket: 301, applicant: 1, caregiver: 1, family: 1, leave: 1, event: 1, payout: 1 } },
      settings: S,
      areas: fixtureAreas().map((a) => ({ id: a.id, name: a.name, short: a.short, lat: a.lat, lon: a.lon, status: a.status, waitlist: a.waitlist || 0, societies: a.societies || [], launchedAt: a.launchedDaysAgo != null ? U.addDays(t0, -a.launchedDaysAgo) : null })),
      caregivers: [], families: [], bookings: [], applicants: [], tickets: [], payouts: [], leaves: [], events: [],
    };
    const N = s.meta.next;
    const usedNames = new Set();
    const personName = () => {
      for (let i = 0; i < 500; i++) { const n = r.pick(CG_FIRST) + ' ' + r.pick(CG_LAST); if (!usedNames.has(n)) { usedNames.add(n); return n; } }
      return 'Caregiver ' + usedNames.size;
    };
    const phone = () => '+91 ' + r.pick(['98', '99', '97', '96', '95', '94', '93', '91', '90', '89', '88', '87', '80', '70', '63']) + String(r.int(10000000, 99999999));
    const areaById = (id) => s.areas.find((a) => a.id === id);
    const nearestLive = (id) => {
      const a = areaById(id);
      if (a && a.status === 'live') return id;
      let best = 'hsr', bt = 1e9;
      for (const x of s.areas) if (x.status === 'live') { const t = GEO.travelMin(id, x.id); if (t < bt) { bt = t; best = x.id; } }
      return best;
    };
    const cgLanguages = () => {
      const L = [];
      if (r.chance(0.7)) L.push('Kannada');
      if (r.chance(0.55)) L.push('Hindi');
      if (r.chance(0.25)) L.push('Telugu');
      if (r.chance(0.25)) L.push('Tamil');
      if (r.chance(0.2)) L.push('English');
      if (r.chance(0.07)) L.push('Bengali');
      if (r.chance(0.06)) L.push('Odia');
      if (r.chance(0.05)) L.push('Malayalam');
      if (!L.length) L.push(r.pick(['Kannada', 'Hindi', 'Tamil']));
      return L;
    };
    // Home clusters follow demand; Bellandur (newest) is deliberately thin — that's the supply gap to solve.
    const TARGET = { hsr: 0.27, harlur: 0.24, sarjapur: 0.21, bommanahalli: 0.16, bellandur: 0.07 };
    const homeFor = (joinedAt) => {
      const live = s.areas.filter((a) => a.launchedAt != null && a.launchedAt <= joinedAt + 7 * DAY);
      const counts = {};
      for (const c of s.caregivers) counts[c.area] = (counts[c.area] || 0) + 1;
      const total = s.caregivers.length + 1, wsum = live.reduce((t, a) => t + TARGET[a.id], 0);
      let best = live[0].id, bestD = -1e9;
      for (const a of live) { const d = TARGET[a.id] / wsum - (counts[a.id] || 0) / total + r() * 0.03; if (d > bestD) { bestD = d; best = a.id; } }
      return best;
    };
    const event = (t, kind, tone, text, sub, ref) => s.events.push({ id: 'EV-' + N.event++, t, kind, tone, text, sub: sub || '', ref: ref || null });

    function makeCaregiver(name, area, joinedAt) {
      const type = r.weighted([['full', 42], ['morning', 22], ['evening', 20], ['flex', 16]]);
      const base = { full: [8, 20], morning: [7, 16], evening: [12, 22], flex: [9, 19] }[type];
      const off = r.weighted([[0, 30], [1, 15], [2, 12], [3, 12], [4, 12], [5, 10], [6, 9]]);
      const shifts = [];
      for (let wd = 0; wd < 7; wd++) shifts.push(wd === off ? null : [base[0], base[1]]);
      const skills = ['toddler', 'school'];
      if (r.chance(0.78)) skills.unshift('infant');
      if (skills[0] === 'infant' && r.chance(0.6)) skills.unshift('newborn');
      const cg = {
        id: 'CG-' + U.pad2(N.caregiver++), name, area, joinedAt, status: 'active', phone: phone(), age: r.int(24, 49),
        experienceYears: r.int(1, 15), languages: cgLanguages(), skills, shifts, shiftType: type, urgentOptIn: r.chance(0.65),
        quality: 0.8 + r() * 0.18, hue: r.int(0, 359),
        verification: { idAt: joinedAt - r.int(18, 30) * DAY, policeAt: joinedAt - r.int(8, 14) * DAY, trainingHours: 48 },
        notes: '',
      };
      s.caregivers.push(cg);
      return cg;
    }

    function makeFamily(area, joinedAt) {
      const id = 'FM-' + String(N.family++).padStart(4, '0');
      const mom = r.pick(MOM), dad = r.pick(DAD), sur = r.pick(SURNAME);
      const momLead = r.chance(0.72);
      const youngest = r.weighted([[0, 9], [1, 24], [2, 45], [3, 22]]);
      const months = [r.int(0, 5), r.int(6, 17), r.int(18, 47), r.int(48, 100)][youngest];
      const kidNames = r.shuffle(KIDS);
      const children = [{ id: id + '-1', name: kidNames[0], dob: joinedAt - months * 30.44 * DAY }];
      if (r.chance(0.33)) children.push({ id: id + '-2', name: kidNames[1], dob: joinedAt - (months + r.int(24, 60)) * 30.44 * DAY });
      const society = r.pick(GEO.byId[area].societies);
      const f = {
        id, name: (momLead ? mom : dad) + ' ' + sur, partner: momLead ? dad : mom, area, society,
        address: 'Tower ' + 'ABCDEFG'[r.int(0, 6)] + ', Flat ' + r.int(1, 18) + U.pad2(r.int(1, 12)) + ', ' + society + ', ' + GEO.name(area),
        joinedAt, children, phone: phone(), hue: r.int(0, 359),
        language: r.weighted([['English', 48], ['Hindi', 27], ['Kannada', 14], ['Telugu', 6], ['Tamil', 5]]),
        source: r.weighted([['Society WhatsApp group', 34], ['Friend referral', 26], ['Instagram', 15], ['Preschool flyer', 10], ['Google search', 10], ['LinkedIn', 5]]),
        notes: r.chance(0.7) ? r.pick(FAMILY_NOTES) : '', preferredCgIds: [], blockedCgIds: [],
      };
      s.families.push(f);
      return f;
    }

    // =============== 1. Hiring pipeline (last 75 days) ===============
    const PASS = { screen: 0.62, id: 0.72, skills: 0.31, police: 0.64, training: 0.9 };
    const SRC = [['Caregiver referral', 20], ['Field drive', 28], ['Job portal', 37], ['NGO partner', 10], ['Walk-in', 5]];
    const SRC_MULT = { 'Caregiver referral': 1.32, 'NGO partner': 1.12, 'Field drive': 1.0, 'Walk-in': 0.95, 'Job portal': 0.86 };
    const STAGE_DAYS = { screen: [0.4, 2], id: [1, 3], skills: [1.5, 4], police: [5, 10], training: [6, 9] };
    const REJ_W = { screen: [35, 25, 20, 20], id: [60, 40], skills: [55, 30, 15], police: [85, 15], training: [70, 30] };
    const ORDER = ['screen', 'id', 'skills', 'police', 'training'];
    const appAreas = [['hsr', 20], ['harlur', 16], ['sarjapur', 15], ['bommanahalli', 18], ['bellandur', 9], ['btm', 8], ['ecity', 9], ['koramangala', 3], ['mysore', 2]];
    for (let d = APPLICANT_DAYS; d >= 0; d--) {
      const day = U.addDays(t0, -d);
      const n = r.poisson(d <= 30 ? 3.8 : 3.4);
      for (let k = 0; k < n; k++) {
        const appliedAt = day + r.int(8 * 60, 20 * 60) * MIN;
        if (appliedAt > now) continue;
        const src = r.weighted(SRC);
        const a = {
          id: 'AP-' + String(N.applicant++).padStart(4, '0'), name: personName(), phone: phone(), area: r.weighted(appAreas),
          source: src, appliedAt, stage: 'screen', stageAt: appliedAt, history: [{ stage: 'screen', at: appliedAt }],
          languages: cgLanguages(), experienceYears: r.int(0, 12), age: r.int(21, 48), modules: {}, test: null, reason: null, notes: '',
        };
        let t = appliedAt;
        for (const st of ORDER) {
          const span = STAGE_DAYS[st];
          const tEnd = t + (span[0] + r() * (span[1] - span[0])) * DAY;
          if (tEnd > now) {
            a.stage = st; a.stageAt = t;
            if (st === 'training') {
              const frac = (now - t) / (tEnd - t);
              let h = 0;
              for (const m of E.MODULES) { if ((h + m.hours) / 48 <= frac + 0.05) { a.modules[m.key] = true; h += m.hours; } else break; }
            }
            break;
          }
          if (!r.chance(Math.min(0.95, PASS[st] * SRC_MULT[src]))) {
            const reasons = E.REJECT_REASONS[st];
            const reason = r.weighted(reasons.map((x, i) => [x, REJ_W[st][i]]));
            a.stage = E.WITHDRAW_REASONS.has(reason) ? 'withdrawn' : 'rejected';
            a.reason = reason; a.failedAt = st; a.stageAt = tEnd;
            a.history.push({ stage: a.stage, at: tEnd });
            if (st === 'skills') a.test = { at: tEnd, answers: { choking: reason !== "Couldn't explain choking response", sleep: reason !== 'Unsafe sleep-practice answer', medicine: true, bottle: r.chance(0.5), tantrum: r.chance(0.4) }, pass: false };
            break;
          }
          if (st === 'skills') a.test = { at: tEnd, answers: { choking: true, sleep: true, medicine: true, bottle: r.chance(0.85), tantrum: true }, pass: true };
          if (st === 'training') for (const m of E.MODULES) a.modules[m.key] = true;
          const next = ORDER[ORDER.indexOf(st) + 1] || 'active';
          a.history.push({ stage: next, at: tEnd });
          a.stage = next; a.stageAt = tEnd; t = tEnd;
          if (next === 'active') { a.activatedAt = tEnd; break; }
        }
        s.applicants.push(a);
      }
    }

    // =============== 2. Caregivers ===============
    const launchTs = U.addDays(t0, -LAUNCH_DAYS);
    const founding = [['hsr', 3], ['harlur', 3]];
    for (const [area, n] of founding) for (let i = 0; i < n; i++) makeCaregiver(personName(), area, launchTs - r.int(3, 10) * DAY);
    const earlyEnd = U.addDays(t0, -(APPLICANT_DAYS + 1));
    let jt = launchTs + 6 * DAY;
    while (jt < earlyEnd) {
      makeCaregiver(personName(), homeFor(jt), jt);
      jt += r.int(4, 7) * DAY;
    }
    const activated = s.applicants.filter((a) => a.stage === 'active').sort((a, b) => a.activatedAt - b.activatedAt);
    for (const a of activated) {
      const home = homeFor(a.activatedAt);
      a.area = home;
      const cg = makeCaregiver(a.name, home, a.activatedAt);
      cg.languages = a.languages; cg.phone = a.phone; cg.applicantId = a.id; cg.experienceYears = a.experienceYears; cg.age = a.age;
      cg.verification.idAt = a.history.find((h) => h.stage === 'skills').at;
      cg.verification.policeAt = a.history.find((h) => h.stage === 'training').at;
      a.caregiverId = cg.id;
    }
    // Bellandur opened recently: make sure two caregivers live there (hired for the launch).
    const bellLaunch = areaById('bellandur').launchedAt;
    const bell = s.caregivers.filter((c) => c.area === 'bellandur');
    const recruits = s.caregivers.filter((c) => c.area !== 'bellandur' && c.joinedAt >= bellLaunch - 10 * DAY && c.applicantId).sort((a, b) => a.joinedAt - b.joinedAt);
    while (bell.length < 2 && recruits.length) { const c = recruits.shift(); c.area = 'bellandur'; bell.push(c); }
    // Two of the earliest caregivers have since left.
    const leavers = s.caregivers.filter((c) => c.joinedAt < launchTs + 40 * DAY).slice(2, 4);
    for (const c of leavers) { c.status = 'inactive'; c.leftAt = U.addDays(t0, -r.int(20, 50)); c.notes = 'Moved back to native place'; }
    const newbornIds = s.caregivers.filter((c) => c.skills.includes('newborn'));
    if (newbornIds.length < 8) for (const c of s.caregivers.filter((x) => x.skills.includes('infant') && !x.skills.includes('newborn')).slice(0, 8 - newbornIds.length)) c.skills.unshift('newborn');

    // =============== 3. Families & bookings ===============
    const sims = [];
    const dayMap = new Map();
    const famSim = new Map();
    function pickCaregiver(b, list, x) {
      const cands = [];
      const wd = new Date(b.start).getDay(), sH = U.hourOf(b.start), skill = E.CARE[b.careType].skill;
      for (const cg of s.caregivers) {
        if (cg.joinedAt > b.start - 12 * HOUR) continue;
        if (cg.leftAt && cg.leftAt <= b.start) continue;
        const sh = cg.shifts[wd];
        if (!sh || sH < sh[0] || sH + b.hours > sh[1]) continue;
        if (!cg.skills.includes(skill)) continue;
        const tr = GEO.travelMin(cg.area, b.area);
        if (tr > S.maxTravelMin) continue;
        let hours = 0, ok = true;
        for (const o of list) {
          if (o.cgId !== cg.id || o.status === 'cancelled') continue;
          hours += o.hours;
          const after = o.end + (GEO.travelMin(o.area, b.area) + S.bufferMin) * MIN <= b.start;
          const before = b.end + (GEO.travelMin(b.area, o.area) + S.bufferMin) * MIN <= o.start;
          if (!after && !before) { ok = false; break; }
        }
        if (!ok || hours + b.hours > S.maxHoursPerDay) continue;
        cands.push({ cg, tr, hours });
      }
      if (!cands.length) return null;
      if (x.lastCg && r.chance(0.5)) { const c = cands.find((c2) => c2.cg.id === x.lastCg); if (c) return c.cg; }
      let best = null, bestS = -1e9;
      for (const c of cands) {
        const sc = (c.tr <= 15 ? 20 : 20 - (c.tr - 15) * 0.7) - c.hours * 1.1 + c.cg.quality * 10 + r() * 9;
        if (sc > bestS) { bestS = sc; best = c.cg; }
      }
      return best;
    }

    function simulateBooking(x, day, isNew) {
      const wd = new Date(day).getDay();
      const fam = x.f || null;
      const kidsAll = fam ? fam.children : x.proto.children;
      let kids = kidsAll;
      if (kids.length === 2 && r.chance(0.5)) kids = [kids[r.int(0, 1)]];
      const care = E.careTypeForChildren(kids, day);
      let startH, hours;
      if (care === 'school' && wd >= 1 && wd <= 5 && r.chance(0.8)) {
        startH = r.weighted([[13.5, 25], [14, 30], [14.5, 20], [15, 15], [16, 10]]);
        hours = r.weighted([[3, 62], [6, 38]]);
      } else {
        startH = r.weighted([[7, 4], [7.5, 4], [8, 9], [8.5, 9], [9, 11], [9.5, 8], [10, 8], [10.5, 6], [11, 6], [12, 5], [13, 6], [14, 6], [15, 5], [16, 6], [17, 6], [18, 4], [18.5, 2], [19, 2]]);
        hours = r.weighted([[3, 52], [6, 33], [9, 15]]);
      }
      while (startH + hours > 22 && hours > 3) hours -= 3;
      if (startH + hours > 22) startH = 19;
      const start = U.atHour(day, startH), end = start + hours * HOUR;
      const urgentReq = r.chance(x.cadence === 'regular' ? 0.22 : 0.45);
      const lead = urgentReq ? r.int(35, 300) * MIN : r.int(14 * 60, 4 * 24 * 60) * MIN;
      const createdAt = start - lead;
      if (createdAt > now) return null;
      const f = fam || (x.f = makeFamily(x.proto.area, createdAt));
      if (!fam) {
        f.children = x.proto.children.map((c, i) => ({ id: f.id + '-' + (i + 1), name: c.name, dob: c.dob }));
        kids = f.children.filter((c) => kids.some((k) => k.name === c.name));
      }
      const childIds = kids.map((c) => c.id);
      const urgent = E.isUrgent(createdAt, start);
      const b = {
        id: 'BK-' + N.booking++, familyId: f.id, childIds, area: f.area, start, end, hours, careType: care, urgent,
        status: 'unassigned', cgId: null, createdAt, channel: r.weighted([['app', 58], ['whatsapp', 36], ['call', 6]]),
        visitCode: String(r.int(1000, 9999)), price: E.price(S, hours, { urgent, careType: care, kids: childIds.length }), payout: E.payout(S, hours),
      };
      if (r.chance(0.22)) b.notes = r.pick(BOOKING_NOTES);
      const dk = U.dayKey(start);
      let list = dayMap.get(dk);
      if (!list) dayMap.set(dk, (list = []));
      const cg = pickCaregiver(b, list, x);
      const assignDelay = (urgent ? r.int(2, 14) : r.int(5, 50)) * MIN;
      let lateMin = 0;
      if (!cg) {
        if (start <= now + 30 * MIN) { b.status = 'cancelled'; b.cancelledBy = 'company'; b.cancelReason = 'No caregiver available'; b.cancelledAt = Math.max(createdAt + 20 * MIN, start - r.int(30, 120) * MIN); }
      } else if (createdAt + assignDelay <= now) {
        b.cgId = cg.id; b.status = 'assigned'; b.assignedAt = createdAt + assignDelay; b.assignedBy = 'ops';
        if (start <= now && r.chance(0.05)) {
          b.status = 'cancelled'; b.cancelledBy = 'parent'; b.cancelReason = r.weighted([['Plans changed', 40], ['Child unwell', 26], ['Found other help', 14], ['Booked by mistake', 10], ['Price', 10]]);
          b.cancelledAt = Math.max(createdAt + 10 * MIN, start - r.int(20, 600) * MIN);
        } else if (start <= now) {
          const tr = GEO.travelMin(cg.area, b.area);
          const late = r.chance(cg.quality < 0.86 ? 0.09 : 0.05) && start < now - 30 * MIN;
          lateMin = late ? r.int(11, 35) : U.clamp(Math.round(r.normal(-6, 4)), -15, 4);
          b.enRouteAt = start - (tr + r.int(0, 12)) * MIN + Math.max(0, lateMin) * MIN;
          b.checkInAt = Math.min(now - MIN, start + lateMin * MIN);
          if (end <= now) {
            b.status = 'completed'; b.completedAt = end + r.int(0, 8) * MIN;
            const ages = kids.map((c) => E.ageMonths(c.dob, start));
            if (start > now - 14 * DAY) b.checklist = { fed: r.chance(0.85), nap: hours >= 6 || Math.min.apply(null, ages) < 24 ? r.chance(0.9) : false, diaper: Math.min.apply(null, ages) < 36, activities: r.shuffle(E.ACTIVITIES).slice(0, r.int(2, 3)), note: '' };
            if (r.chance(0.66)) {
              const q = cg.quality - (lateMin > 10 ? 0.3 : 0);
              const stars = r.weighted([[5, 60 + q * 30], [4, 24 - q * 10], [3, 4 + (lateMin > 10 ? 6 : 0)], [2, 1], [1, 0.4]]);
              const ratedAt = b.completedAt + r.int(10, 300) * MIN;
              if (ratedAt <= now) { b.rating = stars; b.ratedAt = ratedAt; if (r.chance(0.4)) b.review = r.pick(REVIEWS[stars]); }
            }
          } else b.status = 'checked_in';
        }
      }
      list.push(b);
      s.bookings.push(b);
      x.count++;
      if (cg) x.lastCg = cg.id;
      const bad = (b.status === 'cancelled' && b.cancelledBy === 'company') || lateMin > 10;
      x.alive = r.chance((x.count === 1 ? P_SECOND : LOYALTY[x.cadence]) * (bad ? 0.8 : 1));
      const gap = GAP_DAYS[x.cadence];
      x.nextDue = U.addDays(day, r.int(gap[0], gap[1]));
      return b;
    }

    for (let d = 0; d <= LAUNCH_DAYS + 3; d++) {
      const day = U.addDays(launchTs, d);
      const wd = new Date(day).getDay();
      const wdf = [0.8, 1.05, 1.05, 1.05, 1.05, 1.1, 0.95][wd];
      const live = s.areas.filter((a) => a.launchedAt != null && a.launchedAt <= day);
      const tt = Math.min(1, d / LAUNCH_DAYS);
      const lam = (ACQ_START + (ACQ_END - ACQ_START) * Math.pow(tt, 1.2)) * wdf;
      const todays = [];
      for (const x of sims) if (x.alive && x.nextDue <= day) todays.push(x);
      const nNew = r.poisson(lam);
      for (let k = 0; k < nNew; k++) {
        const area = r.weighted(live.map((a) => [a.id, GEO.byId[a.id].weight * Math.min(1, 0.35 + (day - a.launchedAt) / (40 * DAY))]));
        const youngest = r.weighted([[0, 9], [1, 24], [2, 45], [3, 22]]);
        const months = [r.int(0, 5), r.int(6, 17), r.int(18, 47), r.int(48, 100)][youngest];
        const names = r.shuffle(KIDS);
        const children = [{ name: names[0], dob: day - months * 30.44 * DAY }];
        if (r.chance(0.33)) children.push({ name: names[1], dob: day - (months + r.int(24, 60)) * 30.44 * DAY });
        const x = { f: null, proto: { area, children }, alive: true, nextDue: day, count: 0, cadence: r.weighted([['regular', 20], ['frequent', 40], ['occasional', 40]]), lastCg: null };
        todays.push(x);
      }
      for (const x of todays) {
        const b = simulateBooking(x, day, !x.f);
        if (b && !sims.includes(x)) sims.push(x);
      }
    }
    for (const x of sims) if (x.f) famSim.set(x.f.id, x);
    s.meta.rev++;

    // =============== 4. Today's scenario ===============
    const refresh = () => { s.meta.rev++; };
    const at = (h) => U.atHour(t0, h);
    const cgById = (id) => s.caregivers.find((c) => c.id === id);
    const famBookings = (fid) => s.bookings.filter((b) => b.familyId === fid && b.status !== 'cancelled');
    function draft(f, start, hours, kids) {
      kids = kids || f.children;
      const care = E.careTypeForChildren(kids, start);
      return {
        id: 'BK-' + N.booking++, familyId: f.id, childIds: kids.map((c) => c.id), area: f.area, start, end: start + hours * HOUR, hours, careType: care,
        urgent: false, status: 'unassigned', cgId: null, createdAt: start - DAY, channel: 'app', visitCode: String(r.int(1000, 9999)),
        price: 0, payout: E.payout(S, hours), notes: '', flags: {}, log: [], sim: {},
      };
    }
    function finalize(b) {
      b.urgent = E.isUrgent(b.createdAt, b.start);
      b.price = E.price(S, b.hours, { urgent: b.urgent, careType: b.careType, kids: b.childIds.length });
      s.bookings.push(b); refresh();
      return b;
    }
    function freeCaregiver(b, areas, filter) {
      refresh();
      const list = s.caregivers.filter((c) => c.status === 'active' && areas.includes(c.area) && (!filter || filter(c)));
      for (const c of list) if (E.check(s, c, b).ok) return c;
      for (const c of s.caregivers) if (c.status === 'active' && (!filter || filter(c)) && E.check(s, c, b).ok) return c;
      return null;
    }
    const pickFamily = (area, pred) => {
      const list = s.families.filter((f) => f.area === area && (!pred || pred(f)));
      return list.length ? list[r.int(0, list.length - 1)] : null;
    };
    const ageNow = (c) => E.ageMonths(c.dob, now);
    const used = new Set();
    // A family never gets two overlapping visits.
    const famFree = (f, start, end) => !s.bookings.some((b) => b.familyId === f.id && b.status !== 'cancelled' && b.start < end + HOUR && b.end > start - HOUR);
    const returning = (f) => famBookings(f.id).filter((b) => b.start < t0).length >= 2 && !used.has(f.id);

    // a) Late: caregiver en route but the 10:15 visit has started.
    const fLate = pickFamily('hsr', (f) => returning(f) && famFree(f, now - 15 * MIN, now + 165 * MIN) && f.children.some((c) => ageNow(c) >= 18 && ageNow(c) < 48)) || pickFamily('hsr', (f) => famFree(f, now - 15 * MIN, now + 165 * MIN));
    used.add(fLate.id);
    const bLate = draft(fLate, now - 15 * MIN, 3, [fLate.children.find((c) => ageNow(c) >= 18) || fLate.children[0]]);
    const cLate = freeCaregiver(bLate, ['harlur', 'hsr']);
    let lateB = null, lateF = fLate, lateCg = cLate;
    if (cLate) {
      Object.assign(bLate, { cgId: cLate.id, status: 'en_route', assignedAt: now - 19 * HOUR, assignedBy: 'ops', enRouteAt: now - 38 * MIN, createdAt: now - 26 * HOUR, channel: 'whatsapp', notes: 'Client call at 10:45 — please be on time' });
      bLate.sim.hold = true;
      lateB = finalize(bLate);
    } else {
      N.booking--;
      lateB = s.bookings.find((b) => b.cgId && (b.status === 'checked_in' || b.status === 'en_route') && b.start >= now - 40 * MIN && b.start <= now - 8 * MIN);
      if (lateB) {
        Object.assign(lateB, { status: 'en_route', checkInAt: null, enRouteAt: lateB.start - 25 * MIN, channel: 'whatsapp', sim: { hold: true } });
        lateF = s.families.find((f) => f.id === lateB.familyId); lateCg = cgById(lateB.cgId); used.add(lateF.id); refresh();
      }
    }
    // b) At risk: caregiver has not started travel, and the visit starts soon.
    const fRisk = pickFamily('harlur', (f) => returning(f) && famFree(f, now, now + 240 * MIN) && f.children.some((c) => ageNow(c) >= 6)) || pickFamily('harlur', (f) => famFree(f, now, now + 240 * MIN)) || pickFamily('harlur');
    used.add(fRisk.id);
    const riskKid = [fRisk.children.find((c) => ageNow(c) >= 6) || fRisk.children[0]];
    let riskB = null;
    const riskCands = s.caregivers.filter((c) => c.status === 'active' && c.id !== (lateCg && lateCg.id))
      .map((c) => ({ c, t: GEO.travelMin(c.area, 'harlur') })).sort((x, y) => (y.t >= 20) - (x.t >= 20) || x.t - y.t);
    const riskFams = [fRisk].concat(['hsr', 'sarjapur', 'bommanahalli', 'bellandur'].map((ar) => pickFamily(ar, (f) => !used.has(f.id) && famFree(f, now, now + 240 * MIN))).filter(Boolean));
    riskSearch: for (const rf of riskFams) for (const rc0 of riskCands) {
      const rc = { c: rc0.c, t: GEO.travelMin(rc0.c.area, rf.area) };
      const start = Math.ceil((now + Math.max(10, rc.t - 5) * MIN) / (5 * MIN)) * 5 * MIN;
      const cand = draft(rf, start, 3, [rf.children.find((c) => ageNow(c) >= 6) || rf.children[0]]);
      refresh();
      if (!E.check(s, rc.c, cand).ok) { N.booking--; continue; }
      Object.assign(cand, { cgId: rc.c.id, status: 'assigned', assignedAt: now - 22 * HOUR, assignedBy: 'ops', createdAt: now - 30 * HOUR });
      cand.sim.hold = true;
      finalize(cand);
      if (E.live(s, cand, now).key === 'at_risk') { riskB = cand; used.add(rf.id); break riskSearch; }
      s.bookings.pop(); N.booking--; refresh();
    }
    if (!riskB) {
      // Busy morning: freeze a visit whose caregiver should already be on the way.
      const pool = E.dayList(s, now).filter((x) => x.cgId && x.cgId !== (lateCg && lateCg.id) && (x.status === 'en_route' || x.status === 'assigned') && x.start > now && !(x.sim && x.sim.hold) && !used.has(x.familyId));
      pool.sort((x, y) => E.leaveBy(s, x) - E.leaveBy(s, y));
      riskB = pool.find((x) => E.leaveBy(s, x) < now + 20 * MIN) || null;
      if (riskB) {
        Object.assign(riskB, { status: 'assigned', enRouteAt: null });
        riskB.sim = { hold: true };
        used.add(riskB.familyId);
        refresh();
      }
    }
    // c) Backup needed: a caregiver called in sick for an afternoon visit.
    let cSick = null, bBack = null, fBack = null;
    backupSearch: for (const [h, hrs] of [[14, 6], [14, 3], [15, 3], [13, 3], [16, 3], [12, 3], [17, 3], [15.5, 3]]) {
      for (const area of ['bellandur', 'harlur', 'sarjapur']) {
        const fam = pickFamily(area, (f) => !used.has(f.id) && famFree(f, at(h), at(h + hrs)) && f.children.some((c) => ageNow(c) >= 6)) || pickFamily(area, (f) => !used.has(f.id) && famFree(f, at(h), at(h + hrs)));
        if (!fam) continue;
        const cand = draft(fam, at(h), hrs, [fam.children.find((c) => ageNow(c) >= 6) || fam.children[0]]);
        const c = freeCaregiver(cand, [area, 'harlur', 'hsr'], (x) => x.joinedAt < now - 7 * DAY);
        if (c) { cSick = c; bBack = cand; fBack = fam; break backupSearch; }
        N.booking--;
      }
    }
    if (fBack) used.add(fBack.id);
    if (cSick) {
      Object.assign(bBack, { createdAt: now - 2 * DAY, channel: 'app', prevCgIds: [cSick.id], flags: { needsBackup: true }, notes: 'Work from home day — two long meetings' });
      bBack.log.push({ t: now - 48 * MIN, kind: 'drop', tone: 'critical', who: 'caregiver', text: U.firstName(cSick.name) + ' dropped · Unwell' });
      finalize(bBack);
      s.leaves.push({ id: 'LV-' + N.leave++, cgId: cSick.id, from: now - 50 * MIN, to: U.addDays(t0, 1), reason: 'Unwell', createdAt: now - 50 * MIN });
      for (const b of s.bookings) {
        if (b.cgId === cSick.id && b.start >= now && b.start < U.addDays(t0, 1) && b.status === 'assigned') {
          b.cgId = null; b.status = 'unassigned'; b.prevCgIds = [cSick.id]; b.flags = { needsBackup: true }; b.assignedAt = null;
          b.log = (b.log || []).concat([{ t: now - 48 * MIN, kind: 'drop', tone: 'critical', who: 'caregiver', text: U.firstName(cSick.name) + ' dropped · Unwell' }]);
        }
      }
      refresh();
    }
    // d) Newborn request: only newborn-certified caregivers qualify.
    let fNew = pickFamily('harlur', (f) => !used.has(f.id) && famFree(f, at(11.5), at(21)) && f.children.some((c) => ageNow(c) < 5));
    if (!fNew) {
      fNew = makeFamily('harlur', now - 30 * MIN);
      fNew.children = [{ id: fNew.id + '-1', name: 'Nitya', dob: now - 98 * DAY }];
    }
    used.add(fNew.id);
    const baby = fNew.children.find((c) => ageNow(c) < 6) || fNew.children[0];
    let bNew = null;
    search: for (const hrs of [6, 3]) {
      for (const h of [13, 12.5, 14, 13.5, 15, 12, 16, 11.5, 17]) {
        const cand = draft(fNew, at(h), hrs, [baby]);
        cand.careType = 'newborn';
        refresh();
        if (s.caregivers.some((c) => c.status === 'active' && E.check(s, c, cand).ok)) { bNew = cand; break search; }
        N.booking--;
      }
    }
    if (!bNew) { bNew = draft(fNew, at(13), 6, [baby]); bNew.careType = 'newborn'; }
    Object.assign(bNew, { createdAt: now - 22 * MIN, channel: 'whatsapp', notes: 'Baby is 3 months old · feeds every 2.5 hours · expressed milk in the fridge' });
    finalize(bNew);
    // e) Repeat family asking for "the same didi".
    let fRep = null, wRep = null, bRep = null;
    const repeatPairs = [];
    for (const f of s.families) {
      if (used.has(f.id) || f.area === 'bellandur' || !famFree(f, at(13.5), at(21))) continue;
      const cnt = U.countBy(famBookings(f.id).filter((b) => b.status === 'completed' && b.cgId), (b) => b.cgId);
      for (const [cid, n] of cnt) if (n >= 3) repeatPairs.push({ f, cid, n });
    }
    repeatPairs.sort((a, b) => b.n - a.n);
    rep: for (const h of [15.5, 16, 14.5, 17, 13.5, 18]) {
      for (const p of repeatPairs) {
        const cand = draft(p.f, at(h), 3);
        refresh();
        const c = cgById(p.cid);
        if (c && c.status === 'active' && E.check(s, c, cand).ok && !E.check(s, c, bNew).ok) { fRep = p.f; wRep = c; bRep = cand; break rep; }
        N.booking--;
      }
    }
    if (bRep) {
      used.add(fRep.id);
      fRep.preferredCgIds = [wRep.id];
      Object.assign(bRep, { createdAt: now - 35 * MIN, channel: 'app', notes: 'Please send ' + U.firstName(wRep.name) + ' didi again if she is free — ' + fRep.children[0].name + ' loves her 🙏' });
      finalize(bRep);
    }
    // f) Urgent same-day request in Sarjapur.
    const fUrg = pickFamily('sarjapur', (f) => !used.has(f.id) && famFree(f, now + 75 * MIN, now + 255 * MIN)) || pickFamily('sarjapur');
    used.add(fUrg.id);
    const bUrg = draft(fUrg, now + 75 * MIN, 3);
    Object.assign(bUrg, { createdAt: now - 8 * MIN, channel: 'app', notes: 'Our regular nanny did not turn up today' });
    finalize(bUrg);

    // Leave tomorrow + day after for another caregiver (family function): their visits need re-matching.
    refresh();
    const tomorrow = U.addDays(t0, 1);
    const leaveCg = s.caregivers.filter((c) => c.status === 'active' && c.id !== (cSick && cSick.id) && s.bookings.some((b) => b.cgId === c.id && b.start >= tomorrow && b.start < U.addDays(t0, 2)))[0];
    if (leaveCg) {
      s.leaves.push({ id: 'LV-' + N.leave++, cgId: leaveCg.id, from: tomorrow, to: U.addDays(t0, 3), reason: 'Family function', createdAt: now - 3 * HOUR });
      for (const b of s.bookings) {
        if (b.cgId === leaveCg.id && b.start >= tomorrow && b.start < U.addDays(t0, 3)) {
          b.cgId = null; b.status = 'unassigned'; b.assignedAt = null;
          b.log = (b.log || []).concat([{ t: now - 3 * HOUR, kind: 'note', tone: 'serious', who: 'ops', text: U.firstName(leaveCg.name) + ' on leave (family function) · needs re-matching' }]);
        }
      }
    }
    const lv2 = s.caregivers.filter((c) => c.status === 'active' && c !== leaveCg && c !== cSick)[5];
    if (lv2) s.leaves.push({ id: 'LV-' + N.leave++, cgId: lv2.id, from: U.addDays(t0, 4), to: U.addDays(t0, 9), reason: 'Village visit', createdAt: now - 5 * DAY });
    // A share of tomorrow's freshest requests are still waiting for a caregiver.
    const tmr = s.bookings.filter((b) => b.status === 'assigned' && b.start >= tomorrow && b.start < U.addDays(t0, 2)).sort((a, b) => b.createdAt - a.createdAt);
    for (const b of tmr.slice(0, Math.min(6, Math.round(tmr.length * 0.3)))) { b.cgId = null; b.status = 'unassigned'; b.assignedAt = null; }
    const dayAfter = s.bookings.filter((b) => b.status === 'assigned' && b.start >= U.addDays(t0, 2)).sort((a, b) => b.createdAt - a.createdAt);
    for (const b of dayAfter.slice(0, Math.round(dayAfter.length * 0.45))) { b.cgId = null; b.status = 'unassigned'; b.assignedAt = null; }
    refresh();

    // Bring every other visit up to date with the clock (travel started, checked in, completed).
    for (const b of s.bookings) {
      if (b.start > now + 6 * HOUR || b.end < now - 2 * DAY) continue;
      for (let i = 0; i < 4; i++) {
        const step = simStep(s, b, now);
        if (!step) break;
        Object.assign(b, step);
        if (step.status === 'completed') b.checklist = b.checklist || { fed: true, nap: b.hours >= 6, diaper: true, activities: r.shuffle(E.ACTIVITIES).slice(0, 2), note: '' };
      }
    }
    refresh();

    // =============== 5. Support tickets ===============
    const ticket = (o) => {
      const t = Object.assign({ id: 'TK-' + N.ticket++, status: 'open', priority: 'normal', type: 'request', firstResponseAt: null, resolvedAt: null, familyId: null, cgId: null, bookingId: null }, o);
      t.messages.sort((a, b) => a.at - b.at);
      const firstOps = t.messages.find((m) => m.from === 'ops');
      if (firstOps) t.firstResponseAt = firstOps.at;
      s.tickets.push(t);
      return t;
    };
    const fname = (f) => U.shortName(f.name);
    if (lateB) ticket({ createdAt: now - 6 * MIN, channel: 'whatsapp', from: 'parent', fromName: fname(lateF), familyId: lateF.id, bookingId: lateB.id, type: 'complaint', priority: 'high', subject: 'Babysitter not here yet', messages: [{ from: 'parent', at: now - 6 * MIN, text: "Hi, it's " + U.fmtTime(now - 6 * MIN) + " and nobody has come yet. I have a client call at 10:45 😟" }] });
    if (cSick) ticket({ createdAt: now - 50 * MIN, channel: 'whatsapp', from: 'caregiver', fromName: U.shortName(cSick.name), cgId: cSick.id, bookingId: bBack.id, type: 'request', priority: 'high', status: 'pending', subject: "Unwell — can't do the " + U.fmtTime(bBack.start) + ' ' + GEO.short(bBack.area) + ' visit', messages: [{ from: 'caregiver', at: now - 50 * MIN, text: "Didi, I have fever since morning. I can't do the " + U.fmtTime(bBack.start) + ' visit today. Sorry 🙏' }, { from: 'ops', at: now - 44 * MIN, text: "Take rest and get well soon. We'll arrange a backup and inform the family." }] });
    const liveB = s.bookings.filter((b) => b.status === 'checked_in' && b.end > now + HOUR && !used.has(b.familyId));
    if (liveB.length) {
      const lb = liveB[0], lf = s.families.find((f) => f.id === lb.familyId);
      used.add(lf.id);
      ticket({ createdAt: now - 12 * MIN, channel: 'whatsapp', from: 'parent', fromName: fname(lf), familyId: lf.id, bookingId: lb.id, type: 'change', subject: "Extend today's booking by 2 hours?", messages: [{ from: 'parent', at: now - 12 * MIN, text: "My meeting got pushed — can we extend today's booking by 2 hours? 🙏" }] });
    }
    const hindi = s.families.find((f) => !used.has(f.id) && f.language === 'Hindi' && s.bookings.some((b) => b.familyId === f.id && b.start > now && b.status !== 'cancelled'));
    if (hindi) { used.add(hindi.id); ticket({ createdAt: now - 18 * MIN, channel: 'app', from: 'parent', fromName: fname(hindi), familyId: hindi.id, bookingId: s.bookings.find((b) => b.familyId === hindi.id && b.start > now).id, type: 'request', subject: 'Can the caregiver speak Hindi?', messages: [{ from: 'parent', at: now - 18 * MIN, text: 'My mother-in-law will be at home and only speaks Hindi. Can you send someone who speaks Hindi?' }] }); }
    const favF = repeatPairs.find((p) => !used.has(p.f.id));
    if (favF) {
      used.add(favF.f.id);
      const c = cgById(favF.cid);
      ticket({ createdAt: now - 41 * MIN, channel: 'whatsapp', from: 'parent', fromName: fname(favF.f), familyId: favF.f.id, type: 'request', subject: 'Same caregiver next Tuesday?', messages: [{ from: 'parent', at: now - 41 * MIN, text: 'Can ' + U.firstName(c.name) + ' didi come again next Tuesday 9 to 3? ' + favF.f.children[0].name + ' keeps asking for her 😊' }, { from: 'ops', at: now - 33 * MIN, text: "Checking her schedule — we'll confirm in a bit!" }] });
    }
    const pf = s.families.filter((f) => !used.has(f.id));
    ticket({ createdAt: now - 16.5 * HOUR, channel: 'app', from: 'parent', fromName: fname(pf[3]), familyId: pf[3].id, type: 'payment', priority: 'low', subject: 'Invoice for November', messages: [{ from: 'parent', at: now - 16.5 * HOUR, text: 'Can I get a consolidated invoice for this month? Need it for office reimbursement.' }] });
    const refundB = s.bookings.find((b) => b.status === 'cancelled' && b.cancelledBy === 'parent' && b.start > now - 3 * DAY && b.start < now);
    if (refundB) { const rf = s.families.find((f) => f.id === refundB.familyId); ticket({ createdAt: now - 20 * HOUR, channel: 'whatsapp', from: 'parent', fromName: fname(rf), familyId: rf.id, bookingId: refundB.id, type: 'payment', status: 'pending', subject: 'Refund for cancelled booking', messages: [{ from: 'parent', at: now - 20 * HOUR, text: "I cancelled yesterday's booking — when will the refund come?" }, { from: 'ops', at: now - 19.6 * HOUR, text: 'Refund initiated — it takes 3–5 working days to reflect.' }] }); }
    const gateCg = s.caregivers.find((c) => c.status === 'active' && c.area === 'sarjapur') || s.caregivers[6];
    ticket({ createdAt: at(8.2), channel: 'call', from: 'caregiver', fromName: U.shortName(gateCg.name), cgId: gateCg.id, type: 'request', priority: 'high', status: 'resolved', resolvedAt: at(8.45), subject: 'Security not allowing entry at the gate', messages: [{ from: 'caregiver', at: at(8.2), text: 'Security at the gate is not letting me in, says no entry pass.' }, { from: 'ops', at: at(8.25), text: 'Called the parent — they have added you on the visitor app. Please try again.' }, { from: 'caregiver', at: at(8.4), text: 'Inside now, thank you!' }] });
    ticket({ createdAt: at(7.9), channel: 'whatsapp', from: 'parent', fromName: fname(pf[5]), familyId: pf[5].id, type: 'change', status: 'resolved', resolvedAt: at(8.15), subject: 'Change start time to 9:30 tomorrow', messages: [{ from: 'parent', at: at(7.9), text: "Can we move tomorrow's start to 9:30 instead of 9?" }, { from: 'ops', at: at(8.0), text: 'Done! Your caregiver has been informed. ✅' }] });
    ticket({ createdAt: now - 21 * HOUR, channel: 'whatsapp', from: 'parent', fromName: fname(pf[7]), familyId: pf[7].id, type: 'feedback', priority: 'low', status: 'resolved', resolvedAt: now - 20.5 * HOUR, subject: 'Kids loved the storytelling 💛', messages: [{ from: 'parent', at: now - 21 * HOUR, text: 'Just wanted to say the kids loved the storytelling session today. Thank you CareOps!' }, { from: 'ops', at: now - 20.8 * HOUR, text: "That made our day! We'll pass it on to her 🧡" }] });
    const incB = s.bookings.find((b) => b.status === 'completed' && b.start > now - 2 * DAY && b.start < t0 && b.careType === 'toddler');
    if (incB) {
      const fi = s.families.find((f) => f.id === incB.familyId), ci = cgById(incB.cgId);
      ticket({ createdAt: incB.start + 2.2 * HOUR, channel: 'call', from: 'caregiver', fromName: U.shortName(ci.name), cgId: ci.id, familyId: fi.id, bookingId: incB.id, type: 'incident', priority: 'high', status: 'resolved', resolvedAt: incB.start + 3.5 * HOUR, subject: 'Minor fall at the park — first aid given', messages: [{ from: 'caregiver', at: incB.start + 2.2 * HOUR, text: 'Child slipped at the society park and scraped his knee. Cleaned and applied a bandage. He is fine and playing now.' }, { from: 'ops', at: incB.start + 2.3 * HOUR, text: 'Thank you for acting quickly. Informing the parent now and logging an incident report.' }, { from: 'ops', at: incB.start + 3.4 * HOUR, text: 'Parent called and thanked her. Incident report filed. Closing.' }] });
    }
    ticket({ createdAt: at(9.05), channel: 'app', from: 'parent', fromName: fname(pf[9]), familyId: pf[9].id, type: 'payment', status: 'resolved', resolvedAt: at(9.3), subject: 'Payment link not opening', messages: [{ from: 'parent', at: at(9.05), text: 'The UPI payment link is not opening on my phone.' }, { from: 'ops', at: at(9.15), text: 'Sent a fresh link — it should work now.' }, { from: 'parent', at: at(9.25), text: 'Paid, thanks!' }] });
    for (const t of s.tickets) if (t.createdAt >= t0 && t.createdAt <= now) event(t.createdAt, 'support', t.priority === 'high' ? 'serious' : 'info', 'New ' + E.CHANNELS[t.channel] + ' message · ' + t.fromName, t.subject, { type: 'ticket', id: t.id });

    // =============== 6. Payouts for finished weeks ===============
    const thisWeek = U.weekStart(now);
    for (let w = 1; w <= 20; w++) {
      const ws = thisWeek - w * 7 * DAY;
      if (ws < launchTs - 7 * DAY) break;
      const paidAt = ws + 8 * DAY + 11 * HOUR;
      if (paidAt > now) continue;
      for (const row of E.payoutRows(s, ws)) s.payouts.push({ id: 'PO-' + N.payout++, cgId: row.cgId, weekStart: ws, amount: row.total, visits: row.visits, paidAt, ref: 'UPI-' + r.int(100000, 999999) });
    }

    // =============== 7. Hiring events today ===============
    for (const a of s.applicants) {
      for (const h of a.history) {
        if (h.at < t0 || h.at > now) continue;
        if (h.stage === 'screen') event(h.at, 'hiring', 'info', 'New application · ' + U.shortName(a.name), a.source + ' · ' + GEO.name(a.area), { type: 'applicant', id: a.id });
        else if (h.stage === 'active') event(h.at, 'hiring', 'good', U.shortName(a.name) + ' completed training and is now live', GEO.name(nearestLive(a.area)), { type: 'applicant', id: a.id });
        else if (h.stage === 'rejected' || h.stage === 'withdrawn') event(h.at, 'hiring', 'muted', U.shortName(a.name) + ' · ' + a.reason, 'Hiring pipeline', { type: 'applicant', id: a.id });
        else event(h.at, 'hiring', 'info', U.shortName(a.name) + ' moved to ' + E.STAGES[E.STAGE_INDEX[h.stage]].label, 'Hiring pipeline', { type: 'applicant', id: a.id });
      }
    }
    s.meta.scenario = {
      late: lateB ? lateB.id : null, risk: riskB ? riskB.id : null, backup: cSick ? bBack.id : null,
      newborn: bNew.id, repeat: bRep ? bRep.id : null, urgent: bUrg.id,
    };
    s.meta.rev++;
    return s;
  }

  SN.fixtures = { defaultSettings, generate, simStep };
})(typeof window !== 'undefined' ? window : globalThis);
