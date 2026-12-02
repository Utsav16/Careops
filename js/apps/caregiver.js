/* CareOps — Caregiver mobile app (simulated phone) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { DAY, MIN } = U;

  // Sample translations for the field app. Have a native speaker review before real use.
  const T = {
    en: { doneLine: (n) => U.plural(n, 'visit') + ' done', today: 'Today', week: 'Schedule', earn: 'Earnings', learn: 'Training', hello: 'Namaste', next: 'Next visit', now: 'Visit in progress', none: 'No more visits today', start: 'Start travel', arrived: 'I have arrived', finish: 'Finish visit', late: 'Running late', cant: 'Can’t make it', code: 'Enter the visit code', codeHint: 'Ask the parent for the 4-digit code in their app', left: 'left', urgent: 'Available for urgent jobs', fed: 'Fed', nap: 'Nap', diaper: 'Diaper', play: 'Play', story: 'Story', note: 'Note for the parent', week7: 'Next 7 days', visits: 'Visits', hours: 'Hours', rating: 'Rating', kit: 'Bring your play kit', confirm: 'Confirm', back: 'Back', done: 'Visit complete', earned: 'earned', refer: 'Refer a friend', referText: 'Earn ₹1,000 when she completes training', onway: 'You are on the way', leaveBy: 'Leave by', howLate: 'How late will you be?', why: 'What happened?', thisWeek: 'This week', paid: 'Paid', log: 'Log activities', dayOff: 'Day off' },
    hi: { doneLine: (n) => n + ' विज़िट पूरी', today: 'आज', week: 'शेड्यूल', earn: 'कमाई', learn: 'ट्रेनिंग', hello: 'नमस्ते', next: 'अगली विज़िट', now: 'विज़िट चल रही है', none: 'आज और कोई विज़िट नहीं', start: 'निकल रही हूँ', arrived: 'मैं पहुँच गई', finish: 'विज़िट पूरी करें', late: 'देर हो रही है', cant: 'नहीं आ पाऊँगी', code: 'विज़िट कोड डालें', codeHint: 'माता-पिता से उनके ऐप वाला 4 अंकों का कोड पूछें', left: 'बाकी', urgent: 'तुरंत काम के लिए उपलब्ध', fed: 'खाना', nap: 'नींद', diaper: 'डायपर', play: 'खेल', story: 'कहानी', note: 'माता-पिता के लिए नोट', week7: 'अगले 7 दिन', visits: 'विज़िट', hours: 'घंटे', rating: 'रेटिंग', kit: 'प्ले किट साथ लाएँ', confirm: 'पक्का करें', back: 'वापस', done: 'विज़िट पूरी हुई', earned: 'कमाए', refer: 'सहेली को जोड़ें', referText: 'ट्रेनिंग पूरी होने पर ₹1,000 पाएँ', onway: 'आप रास्ते में हैं', leaveBy: 'इतने बजे निकलें', howLate: 'कितनी देर होगी?', why: 'क्या हुआ?', thisWeek: 'इस हफ्ते', paid: 'भुगतान हुआ', log: 'गतिविधि दर्ज करें', dayOff: 'छुट्टी' },
    kn: { doneLine: (n) => n + ' ಭೇಟಿ ಪೂರ್ಣ', today: 'ಇಂದು', week: 'ವೇಳಾಪಟ್ಟಿ', earn: 'ಗಳಿಕೆ', learn: 'ತರಬೇತಿ', hello: 'ನಮಸ್ಕಾರ', next: 'ಮುಂದಿನ ಭೇಟಿ', now: 'ಭೇಟಿ ನಡೆಯುತ್ತಿದೆ', none: 'ಇಂದು ಬೇರೆ ಭೇಟಿ ಇಲ್ಲ', start: 'ಹೊರಡುತ್ತಿದ್ದೇನೆ', arrived: 'ನಾನು ತಲುಪಿದ್ದೇನೆ', finish: 'ಭೇಟಿ ಮುಗಿಸಿ', late: 'ತಡವಾಗುತ್ತಿದೆ', cant: 'ಬರಲು ಆಗುವುದಿಲ್ಲ', code: 'ಭೇಟಿ ಕೋಡ್ ನಮೂದಿಸಿ', codeHint: 'ಪೋಷಕರ ಆ್ಯಪ್‌ನಲ್ಲಿರುವ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ', left: 'ಉಳಿದಿದೆ', urgent: 'ತುರ್ತು ಕೆಲಸಕ್ಕೆ ಲಭ್ಯ', fed: 'ಊಟ', nap: 'ನಿದ್ದೆ', diaper: 'ಡೈಪರ್', play: 'ಆಟ', story: 'ಕಥೆ', note: 'ಪೋಷಕರಿಗೆ ಟಿಪ್ಪಣಿ', week7: 'ಮುಂದಿನ 7 ದಿನ', visits: 'ಭೇಟಿಗಳು', hours: 'ಗಂಟೆಗಳು', rating: 'ರೇಟಿಂಗ್', kit: 'ಆಟದ ಕಿಟ್ ತನ್ನಿ', confirm: 'ಖಚಿತಪಡಿಸಿ', back: 'ಹಿಂದೆ', done: 'ಭೇಟಿ ಪೂರ್ಣಗೊಂಡಿದೆ', earned: 'ಗಳಿಸಿದ್ದು', refer: 'ಗೆಳತಿಯನ್ನು ಸೇರಿಸಿ', referText: 'ತರಬೇತಿ ಮುಗಿದಾಗ ₹1,000 ಪಡೆಯಿರಿ', onway: 'ನೀವು ದಾರಿಯಲ್ಲಿದ್ದೀರಿ', leaveBy: 'ಹೊರಡುವ ಸಮಯ', howLate: 'ಎಷ್ಟು ತಡವಾಗುತ್ತದೆ?', why: 'ಏನಾಯಿತು?', thisWeek: 'ಈ ವಾರ', paid: 'ಪಾವತಿಯಾಗಿದೆ', log: 'ಚಟುವಟಿಕೆ ದಾಖಲಿಸಿ', dayOff: 'ರಜೆ' },
  };
  const ACTS = ['fed', 'nap', 'diaper', 'play', 'story'];

  function defaultCg(s, now) {
    const sc = s.meta.scenario || {};
    const pick = [sc.risk, sc.late].map((id) => id && E.booking(s, id)).find((b) => b && b.cgId);
    if (pick) return pick.cgId;
    const b = E.dayList(s, now).find((x) => x.cgId && (x.status === 'assigned' || x.status === 'en_route'));
    return b ? b.cgId : s.caregivers[0].id;
  }

  UI.device = (left, phone, right) => '<div class="device-wrap"><div class="device-side">' + left + '</div><div class="device"><div class="phone">' + phone + '</div></div><div class="device-side r">' + (right || '') + '</div></div>';
  UI.phoneStatus = (now) => '<div class="ph-island"></div><div class="ph-status"><span>' + esc(U.fmtTime(now).replace(' AM', '').replace(' PM', '')) + '</span><span class="xs">4G ▮▮▮ 82%</span></div>';

  UI.views['caregiver-app'] = {
    device: true,
    title: 'Caregiver app',
    sub: 'What a caregiver sees on her phone. Every tap updates ops live.',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('cga', { cg: null, tab: 'today', lang: 'en', sheet: null, log: {} });
      if (!f.cg || !E.cg(s, f.cg)) f.cg = defaultCg(s, now);
      const cg = E.cg(s, f.cg), t = T[f.lang] || T.en;
      if (f.sheet) { const sb = E.booking(s, f.sheet.id); if (!sb || sb.cgId !== cg.id) f.sheet = null; }
      const mine = E.cgBookings(s, cg.id);
      const today = mine.filter((b) => U.daysBetween(now, b.start) === 0 && b.status !== 'cancelled');
      const current = today.find((b) => b.status === 'checked_in') || today.find((b) => b.status === 'en_route') || today.find((b) => b.status === 'assigned');
      let body = '';
      if (f.tab === 'today') body = todayTab(s, cg, t, f, today, current, now);
      else if (f.tab === 'week') body = weekTab(s, cg, t, mine, now);
      else if (f.tab === 'earn') body = earnTab(s, cg, t, mine, now);
      else body = learnTab(cg, t);
      const tabs = '<div class="ph-tabs" role="tablist">' + [['today', 'home', t.today], ['week', 'calendar', t.week], ['earn', 'wallet', t.earn], ['learn', 'book', t.learn]].map((x) => '<button class="ph-tab' + (f.tab === x[0] ? ' on' : '') + '" role="tab" aria-selected="' + (f.tab === x[0]) + '" data-act="set" data-k="cga.tab" data-v="' + x[0] + '">' + UI.icon(x[1], 20) + esc(x[2]) + '</button>').join('') + '</div>';
      const phone = UI.phoneStatus(now) + '<div class="ph-body" data-sk="cga-body">' + body + '</div>' + tabs + sheet(s, cg, t, f, now);
      const options = s.caregivers.filter((c) => c.status === 'active').map((c) => {
        const n = E.dayList(s, now).filter((b) => b.cgId === c.id && b.status !== 'cancelled' && b.status !== 'completed').length;
        return { c, n };
      }).sort((a, b) => b.n - a.n || a.c.name.localeCompare(b.c.name));
      const left = '<h2>Caregiver app</h2><p class="lead">Built for caregivers on the move: big buttons, three languages, and a visit code that proves she is at the right door.</p>' +
        '<div class="field"><label for="cga-cg">Signed in as</label><select id="cga-cg" data-bind="cga.cg">' + options.map((o) => '<option value="' + o.c.id + '"' + (o.c.id === cg.id ? ' selected' : '') + '>' + esc(o.c.name + (o.n ? ' · ' + U.plural(o.n, 'visit') + ' today' : '')) + '</option>').join('') + '</select></div>' +
        '<ul><li>No code, no check-in. The parent reads it out from their app.</li><li>“Running late” and “Can’t make it” alert ops at once, so a backup can leave early.</li><li>The activity log becomes the parent’s visit summary.</li><li>Open the ops console in another window and watch it update.</li></ul>';
      const right = current ? opsMirror(s, current, now) : '<h2>What ops sees</h2><p class="lead">No open visit for ' + esc(U.firstName(cg.name)) + ' today.</p>';
      return UI.device(left, phone, right);
    },
  };

  function langToggle(f) {
    return '<div class="ph-lang" role="group" aria-label="Language">' + [['en', 'EN'], ['kn', 'ಕನ್ನಡ'], ['hi', 'हिंदी']].map((l) => '<button class="' + (f.lang === l[0] ? 'on' : '') + '" data-act="set" data-k="cga.lang" data-v="' + l[0] + '">' + l[1] + '</button>').join('') + '</div>';
  }
  function visitCard(s, b, t, f, now) {
    const fam = E.family(s, b.familyId);
    const L = E.live(s, b, now);
    let status = '', actions = '';
    if (b.status === 'assigned') {
      status = L.key === 'late' ? '<span class="pill t-critical">' + UI.icon('alert', 13) + esc(L.label) + '</span>' : '<span class="pill t-' + (L.key === 'at_risk' ? 'serious' : 'info') + '">' + UI.icon('clock', 13) + esc(t.leaveBy + ' ' + U.fmtTime(E.leaveBy(s, b))) + '</span>';
      actions = '<button class="ph-btn go" data-act="cga-start" data-id="' + b.id + '">' + UI.icon('nav', 18) + esc(t.start) + '</button><div class="ph-2"><button class="ph-btn line" data-act="cga-sheet" data-s="late" data-id="' + b.id + '">' + esc(t.late) + '</button><button class="ph-btn line" data-act="cga-sheet" data-s="drop" data-id="' + b.id + '">' + esc(t.cant) + '</button></div>';
    } else if (b.status === 'en_route') {
      status = '<span class="pill t-' + (L.key === 'late' ? 'critical' : 'violet') + '">' + UI.icon(L.key === 'late' ? 'alert' : 'nav', 13) + esc(L.key === 'late' ? L.label : t.onway + (b.eta ? ' · ETA ' + U.fmtTime(b.eta) : '')) + '</span>';
      actions = '<button class="ph-btn go" data-act="cga-sheet" data-s="code" data-id="' + b.id + '">' + UI.icon('lock', 18) + esc(t.arrived) + '</button><div class="ph-2"><button class="ph-btn line" data-act="cga-sheet" data-s="late" data-id="' + b.id + '">' + esc(t.late) + '</button><button class="ph-btn line" data-act="cga-sheet" data-s="drop" data-id="' + b.id + '">' + esc(t.cant) + '</button></div>';
    } else if (b.status === 'checked_in') {
      const pct = U.clamp(((now - b.start) / (b.end - b.start)) * 100, 0, 100);
      const log = f.log[b.id] || {};
      status = '<span class="pill t-good"><span class="dot"></span>' + esc(U.fmtMins(Math.max(0, (b.end - now) / MIN)) + ' ' + t.left) + '</span>';
      actions = '<div class="progress" style="height:8px"><i style="width:' + pct.toFixed(0) + '%"></i></div><div class="ph-k">' + esc(t.log) + '</div><div class="ph-chips">' + ACTS.map((k) => '<button class="' + (log[k] ? 'on' : '') + '" data-act="cga-log" data-id="' + b.id + '" data-k="' + k + '">' + (log[k] ? '✓ ' : '') + esc(t[k]) + '</button>').join('') + '</div>' +
        '<button class="ph-btn ok" data-act="cga-sheet" data-s="finish" data-id="' + b.id + '">' + UI.icon('check', 18) + esc(t.finish) + '</button>';
    }
    return '<div class="ph-card hero"><div class="ph-row"><span class="ph-k grow">' + esc(b.status === 'checked_in' ? t.now : t.next) + '</span>' + status + '</div>' +
      '<div class="ph-big">' + esc(UI.range(b.start, b.end)) + '</div>' +
      '<div><div class="strong">' + esc(E.childLabel(s, b)) + '</div><div class="ph-sub">' + esc(U.firstName(fam.name) + ' · ' + E.CARE[b.careType].label) + '</div></div>' +
      '<div class="ph-row small">' + UI.icon('pin', 15) + '<span>' + esc(fam.address) + '</span></div>' +
      (b.notes || fam.notes ? '<div class="small" style="background:#fff7ef;border-radius:10px;padding:8px 10px">' + esc(b.notes || fam.notes) + '</div>' : '') +
      '<div class="ph-trust"><span>' + UI.icon('gift', 12) + esc(t.kit) + '</span></div>' + actions + '</div>';
  }
  function todayTab(s, cg, t, f, today, current, now) {
    const first = U.firstName(cg.name);
    const later = today.filter((b) => b !== current && b.status !== 'completed' && b.start > now);
    const done = today.filter((b) => b.status === 'completed');
    const earned = U.sum(done, (b) => b.payout || 0);
    const sh = cg.shifts[new Date(now).getDay()];
    return '<div class="ph-row"><div class="grow"><div class="ph-sub">' + esc(t.hello) + ',</div><div class="ph-h">' + esc(first) + ' 🙏</div></div>' + langToggle(f) + '</div>' +
      '<div class="ph-card" style="padding:10px 14px"><label class="switch"><input type="checkbox" data-change="cga-urgent" data-id="' + cg.id + '"' + (cg.urgentOptIn ? ' checked' : '') + '><span class="strong">' + esc(t.urgent) + '</span></label></div>' +
      (current ? visitCard(s, current, t, f, now) : '<div class="ph-card"><div class="ph-k">' + esc(t.today) + '</div><div class="strong">' + esc(sh ? t.none : t.dayOff) + '</div>' + (done.length ? '<div class="ph-sub">' + esc(t.doneLine(done.length) + ' · ' + U.inr(earned) + ' ' + t.earned) + '</div>' : '') + '</div>') +
      (later.length ? '<div class="ph-k">' + esc(t.today) + '</div>' + later.map((b) => '<div class="ph-card" style="padding:10px 14px"><div class="ph-row"><b>' + esc(UI.range(b.start, b.end)) + '</b><span class="grow"></span><span class="ph-sub">' + esc(GEO.short(b.area)) + '</span></div><div class="ph-sub">' + esc(E.childLabel(s, b)) + '</div></div>').join('') : '') +
      (done.length ? '<div class="ph-card" style="padding:10px 14px;background:#f1f9f1"><div class="ph-row">' + UI.icon('check', 16) + '<span class="strong grow">' + esc(t.doneLine(done.length)) + '</span><b>' + U.inr(earned) + '</b></div></div>' : '');
  }
  function weekTab(s, cg, t, mine, now) {
    let html = '<div class="ph-h">' + esc(t.week7) + '</div>';
    for (let i = 0; i < 7; i++) {
      const d = U.addDays(U.startOfDay(now), i);
      const list = mine.filter((b) => U.daysBetween(d, b.start) === 0 && b.status !== 'cancelled');
      const sh = cg.shifts[new Date(d).getDay()];
      html += '<div class="ph-card" style="padding:10px 14px;gap:6px"><div class="ph-row"><b class="grow">' + esc(U.fmtDay(d, now) + (i > 1 ? '' : ' · ' + U.fmtDate(d))) + '</b><span class="ph-sub">' + esc(sh ? U.fmtHour(sh[0]) + '–' + U.fmtHour(sh[1]) : t.dayOff) + '</span></div>' +
        (list.length ? list.map((b) => '<div class="ph-row small"><span class="strong" style="width:110px">' + esc(UI.range(b.start, b.end)) + '</span><span class="grow ellipsis">' + esc(E.childLabel(s, b)) + '</span><span class="ph-sub">' + esc(GEO.short(b.area)) + '</span></div>').join('') : '<div class="ph-sub">—</div>') + '</div>';
    }
    return html;
  }
  function earnTab(s, cg, t, mine, now) {
    const ws = U.weekStart(now);
    const rows = E.payoutRows(s, ws).find((r) => r.cgId === cg.id) || { total: 0, visits: 0, hours: 0, bonus: 0 };
    const st = E.cgStats(s, now).get(cg.id) || {};
    const paid = s.payouts.filter((p) => p.cgId === cg.id).sort((a, b) => b.weekStart - a.weekStart).slice(0, 4);
    const code = 'SNUG-' + U.firstName(cg.name).toUpperCase().slice(0, 5) + cg.id.slice(-2);
    return '<div class="ph-h">' + esc(t.earn) + '</div><div class="ph-card hero"><div class="ph-k">' + esc(t.thisWeek) + '</div><div class="ph-big">' + U.inr(rows.total) + '</div><div class="ph-2"><div><div class="ph-k">' + esc(t.visits) + '</div><b>' + rows.visits + '</b></div><div><div class="ph-k">' + esc(t.hours) + '</div><b>' + rows.hours + '</b></div></div>' +
      '<div class="ph-sub">' + esc(t.rating + ' ★ ' + (st.rating ? st.rating.toFixed(2) : '—') + ' · 5★ bonus ' + U.inr(rows.bonus)) + '</div></div>' +
      (paid.length ? '<div class="ph-k">' + esc(t.paid) + '</div>' + paid.map((p) => '<div class="ph-card" style="padding:10px 14px"><div class="ph-row"><span class="grow">' + esc(U.fmtDateShort(p.weekStart) + ' – ' + U.fmtDateShort(p.weekStart + 6 * DAY)) + '</span><b>' + U.inr(p.amount) + '</b></div><div class="ph-sub">' + esc(p.ref + ' · ' + U.fmtDateShort(p.paidAt)) + '</div></div>').join('') : '') +
      '<div class="ph-card" style="background:#fff4ea"><div class="ph-row">' + UI.icon('gift', 20) + '<div class="grow"><div class="strong">' + esc(t.refer) + '</div><div class="ph-sub">' + esc(t.referText) + '</div></div></div><div class="ph-row"><span class="code" style="font-size:14px">' + esc(code) + '</span><span class="grow"></span><button class="btn sm" data-act="copy" data-label="Referral message copied" data-text="' + esc('Join me at CareOps as a caregiver! Training is free and pay is weekly. Use my code ' + code + ' when you apply 🙏') + '">Share</button></div></div>';
  }
  function learnTab(cg, t) {
    return '<div class="ph-h">' + esc(t.learn) + '</div><div class="ph-card"><div class="ph-row"><b class="grow">48 / 48 hours</b>' + UI.pill('Certified', 'good', { sm: true, icon: 'check' }) + '</div><div class="progress"><i style="width:100%"></i></div>' +
      E.MODULES.map((m) => '<div class="ph-row small">' + UI.icon('check', 15) + '<span class="grow">' + esc(m.label) + '</span><span class="ph-sub">' + m.hours + 'h</span></div>').join('') + '</div>' +
      '<div class="ph-k">Quick refreshers</div>' + [['Choking: back blows, then abdominal thrusts (over 1 year)', 'alert'], ['Safe sleep: on the back, firm surface, nothing loose', 'shield'], ['Never give any medicine without the parent’s instruction', 'lock'], ['Wash hands before every feed and after every change', 'check']].map((x) => '<div class="ph-card" style="padding:10px 14px"><div class="ph-row small">' + UI.icon(x[1], 16) + '<span>' + esc(x[0]) + '</span></div></div>').join('');
  }
  function sheet(s, cg, t, f, now) {
    if (!f.sheet) return '';
    const b = E.booking(s, f.sheet.id);
    if (!b) return '';
    let inner = '';
    if (f.sheet.type === 'code') {
      inner = '<form data-form="cga-code" class="stack"><div class="ph-h">' + esc(t.code) + '</div><div class="ph-sub">' + esc(t.codeHint) + '</div><input class="ph-input" name="code" inputmode="numeric" maxlength="4" autocomplete="off" id="cga-code-in" autofocus aria-label="Visit code"><div class="form-err" data-err></div>' +
        '<button class="ph-btn go" type="submit">' + esc(t.confirm) + '</button><button class="ph-btn soft" type="button" data-act="cga-close">' + esc(t.back) + '</button><div class="ph-sub xs">Demo: the parent’s code is ' + esc(b.visitCode) + '</div></form>';
    } else if (f.sheet.type === 'late') {
      inner = '<div class="ph-h">' + esc(t.howLate) + '</div><div class="ph-2">' + [10, 20, 30, 45].map((m) => '<button class="ph-btn soft" data-act="cga-late" data-m="' + m + '">' + m + ' min</button>').join('') + '</div><button class="ph-btn line" data-act="cga-close">' + esc(t.back) + '</button>';
    } else if (f.sheet.type === 'drop') {
      inner = '<div class="ph-h">' + esc(t.why) + '</div>' + E.DROP_REASONS.map((r) => '<button class="ph-btn soft" data-act="cga-drop" data-r="' + esc(r) + '">' + esc(r) + '</button>').join('') + '<button class="ph-btn line" data-act="cga-close">' + esc(t.back) + '</button>';
    } else if (f.sheet.type === 'finish') {
      const log = f.log[b.id] || {};
      inner = '<form data-form="cga-finish" class="stack"><div class="ph-h">' + esc(t.finish) + '</div><div class="ph-chips">' + ACTS.map((k) => '<button type="button" class="' + (log[k] ? 'on' : '') + '" data-act="cga-log" data-id="' + b.id + '" data-k="' + k + '">' + (log[k] ? '✓ ' : '') + esc(t[k]) + '</button>').join('') + '</div>' +
        '<label class="ph-k" for="cga-note">' + esc(t.note) + '</label><textarea id="cga-note" name="note" rows="3" maxlength="300" data-bind="cga.note" placeholder="Ate well, napped 1–2:30, loved the kitchen set">' + esc(f.note || '') + '</textarea><button class="ph-btn ok" type="submit">' + UI.icon('check', 18) + esc(t.done) + '</button><button class="ph-btn soft" type="button" data-act="cga-close">' + esc(t.back) + '</button></form>';
    }
    return '<div class="ph-sheet" data-act="cga-backdrop"><div class="ph-sheet-b" role="dialog" aria-modal="true">' + inner + '</div></div>';
  }
  function opsMirror(s, b, now) {
    const L = E.live(s, b, now);
    return '<h2>What ops sees</h2><p class="lead">The same visit, live in the Control tower and on the Dispatch board.</p><div class="card"><div class="card-b" style="padding-top:14px"><div class="row">' + UI.statusPill(L) + '</div><div class="strong" style="margin-top:8px">' + esc(UI.famShort(b.familyId) + ' · ' + E.childLabel(s, b)) + '</div><div class="muted small">' + esc(UI.when(b, now) + ' · ' + GEO.name(b.area)) + '</div>' +
      '<div class="muted small" style="margin-top:6px">Visit code <b class="code" style="font-size:13px">' + esc(b.visitCode) + '</b> · shown in the parent app</div><div style="margin-top:12px"><button class="btn sm" data-act="open-booking" data-id="' + b.id + '">Open in dispatch</button></div></div></div>';
  }

  const F = () => UI.f('cga', {});
  UI.act({
    'cga-start'(el) { UI.result(A.startTravel(el.dataset.id), 'Ops can see you are on the way'); },
    'cga-sheet'(el) { F().sheet = { type: el.dataset.s, id: el.dataset.id }; UI.render(); setTimeout(() => { const i = document.getElementById('cga-code-in'); if (i) i.focus(); }, 30); },
    'cga-close'() { F().sheet = null; UI.render(); },
    'cga-backdrop'(el, e) { if (e.target === el) { F().sheet = null; UI.render(); } },
    'cga-late'(el) { const id = F().sheet.id; F().sheet = null; UI.result(A.reportDelay(id, Number(el.dataset.m), 'caregiver'), 'Ops and the parent will see your new arrival time'); },
    'cga-drop'(el) { const id = F().sheet.id; F().sheet = null; if (UI.result(A.drop(id, el.dataset.r, 'caregiver'))) UI.toast('Ops has been alerted to send a backup. Take care 🙏', 'warn'); },
    'cga-log'(el) { const f = F(); const l = f.log[el.dataset.id] || (f.log[el.dataset.id] = {}); l[el.dataset.k] = !l[el.dataset.k]; UI.render(); },
    'cga-urgent'(el) { UI.result(A.toggleUrgentOptIn(el.dataset.id)); },
  });
  UI.form({
    'cga-code'(form, fd) {
      const id = F().sheet.id;
      const res = A.checkIn(id, fd.get('code'), 'caregiver');
      if (res.error) { UI.formError(form, res.error); const i = form.querySelector('input'); if (i) { i.value = ''; i.focus(); } return; }
      F().sheet = null;
      UI.render();
      UI.toast(res.late > 5 ? 'Checked in · ' + res.late + ' min late' : 'Checked in on time · the parent has been notified');
    },
    'cga-finish'(form, fd) {
      const f = F(), id = f.sheet.id, log = f.log[id] || {};
      const res = A.complete(id, { fed: !!log.fed, nap: !!log.nap, diaper: !!log.diaper, activities: [log.play ? 'Free play from the kit' : null, log.story ? 'Story time' : null].filter(Boolean), note: String(fd.get('note') || '').trim().slice(0, 300) });
      if (!UI.result(res)) return;
      f.sheet = null;
      f.note = '';
      UI.render();
      UI.toast('Visit complete · summary sent to the parent');
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
