/* CareOps — Settings & demo controls */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;

  UI.views.settings = {
    title: 'Settings',
    sub: 'Prices, pay, dispatch rules and demo controls. Every change applies instantly.',
    render(params, now) {
      const s = UI.S(), S = s.settings;
      const num = (path, label, unit, o) => {
        o = o || {};
        const v = path.split('.').reduce((x, k) => x[k], S);
        return '<div class="field"><label for="set-' + path.replace(/\./g, '-') + '">' + esc(label) + '</label><div class="row"><input id="set-' + path.replace(/\./g, '-') + '" type="number" min="0" step="' + (o.step || 1) + '" value="' + v + '" data-change="set-setting" data-path="' + path + '"' + (o.max ? ' max="' + o.max + '"' : '') + '><span class="muted small nowrap">' + esc(unit) + '</span></div>' + (o.hint ? '<span class="hint">' + esc(o.hint) + '</span>' : '') + '</div>';
      };
      const weight = (key, label, hint) => '<div class="field"><label for="w-' + key + '">' + esc(label) + ' <span class="muted">×' + S.weights[key].toFixed(2) + '</span></label><input id="w-' + key + '" type="range" min="0" max="2" step="0.25" value="' + S.weights[key] + '" data-change="set-setting" data-path="weights.' + key + '"><span class="hint">' + esc(hint) + '</span></div>';
      const toggle = (path, label, hint) => '<label class="switch"><input type="checkbox" data-change="set-setting" data-path="' + path + '"' + (S[path] ? ' checked' : '') + '><span><b>' + esc(label) + '</b><br><span class="muted small">' + esc(hint) + '</span></span></label>';
      const pricing = UI.card({ title: 'Pricing', sub: 'Sample prices. Replace them with real rates.', body: '<div class="form-grid">' + num('pricing.3', '3-hour visit', '₹') + num('pricing.6', '6-hour visit', '₹') + num('pricing.9', '9-hour visit', '₹') + num('urgentFee', 'Same-day surcharge', '₹', { hint: 'Booked less than 12 hours ahead' }) + num('newbornFee', 'Newborn care surcharge', '₹', { hint: 'Child under 6 months' }) + num('siblingFee', 'Each additional child', '₹') + num('extraHourRate', 'Extension, per extra hour', '₹') + '</div>' });
      const pay = UI.card({ title: 'Caregiver pay', body: '<div class="form-grid">' + num('payoutPerHour', 'Hourly pay', '₹ / hour') + num('travelAllowance', 'Travel allowance', '₹ / visit') + num('fiveStarBonus', 'Bonus per 5★ rating', '₹') + num('cgWeeklyHours', 'Planned hours per caregiver', 'hours / week') + '</div>' });
      const rules = UI.card({ title: 'Dispatch rules', sub: 'Hard limits applied before any caregiver is suggested', body: '<div class="form-grid">' + num('maxHoursPerDay', 'Max hours per caregiver per day', 'hours', { max: 14 }) + num('bufferMin', 'Buffer between visits', 'minutes', { hint: 'Added on top of travel time' }) + num('maxTravelMin', 'Longest trip allowed', 'minutes') + num('lateThresholdMin', 'Escalate late check-ins after', 'minutes') + num('utilizationCap', 'Bookable share of shift hours', '0–1', { step: 0.05, max: 1, hint: 'Used by the supply planner' }) + '</div>' });
      const weights = UI.card({ title: 'Matching weights', sub: 'How the match score balances what matters. 1× is the default.', body: '<div class="stack">' + weight('continuity', 'Continuity', 'Families who have met a caregiver before, or marked her as a favourite') + weight('proximity', 'Proximity', 'Shorter trips, including from the previous visit') + weight('rating', 'Rating', 'Parent ratings, once a caregiver has 3 or more') + weight('fairness', 'Fair workload', 'Spreads hours so nobody burns out and everyone earns') + '</div>' });
      const demo = UI.card({ title: 'Demo controls', sub: 'For walkthroughs and recordings', body: '<div class="stack">' +
        '<div class="row wrap"><span class="strong">Demo clock: ' + esc(U.fmtTime(now)) + '</span>' + [15, 30, 60, 180].map((m) => '<button class="btn sm" data-act="clock-jump" data-min="' + m + '">+' + (m < 60 ? m + ' min' : m / 60 + 'h') + '</button>').join('') + '<button class="btn sm ghost" data-act="real-clock">Use real time</button></div>' +
        toggle('autoSim', 'Simulate field activity', 'Caregivers leave, check in and finish visits on their own as the clock moves. Staged problems wait for you.') +
        toggle('autoRefreshDaily', 'Refresh demo data every day', 'Re-stages the 10:30 AM scenario when you open the app on a new day.') +
        '<div class="row wrap"><button class="btn" data-act="sim-incoming">' + UI.icon('message', 14) + 'Simulate a request</button><button class="btn danger" data-act="reset-demo">' + UI.icon('refresh', 14) + 'Reset demo to 10:30 AM</button></div>' +
        '<p class="muted small">Tip: open the Caregiver app and the Parent app in separate windows. All windows stay in sync, so you can show a request travel from parent to ops to caregiver live.</p></div>' });
      const data = UI.card({ title: 'Data', body: '<div class="stack"><div class="row wrap"><button class="btn" data-act="export-json">' + UI.icon('download', 14) + 'Export everything (JSON)</button><button class="btn" data-act="export-bookings">' + UI.icon('download', 14) + 'Bookings (CSV)</button><label class="btn">' + UI.icon('upload', 14) + 'Import JSON<input type="file" accept="application/json,.json" data-change="import-json" class="sr"></label></div>' +
        '<p class="muted small">Data lives only in this browser’s local storage (about ' + Math.round(JSON.stringify(s).length / 1024) + ' KB). Nothing is sent anywhere.</p></div>' });
      const about = UI.card({ title: 'About this concept', body: '<div class="stack tight ink2"><p><b>CareOps</b> is a working concept of an end-to-end operations system for on-demand, at-home childcare: dispatch with explainable matching, live risk alerts, caregiver and parent apps, a hiring funnel, supply planning, support, payouts and insights.</p>' +
        '<p>It runs entirely in the browser on <b>fictional sample data</b>, modelled on the everyday problems of on-demand childcare startups in India. A production build would connect to the company’s app, WhatsApp Business, payments and maps.</p><p class="muted small">Built by Utsav Gohat. ' + U.num(s.bookings.length) + ' bookings · ' + s.families.length + ' families · ' + s.caregivers.length + ' caregivers · ' + s.applicants.length + ' applicants in the sample.</p></div>' });
      return '<div class="g-2"><div class="stack">' + demo + pricing + pay + '</div><div class="stack">' + rules + weights + data + about + '</div></div>';
    },
  };

  UI.act({
    'set-setting'(el) {
      const v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.path === 'utilizationCap' && (Number(v) > 1 || Number(v) < 0.1)) { UI.toast('Use a value between 0.1 and 1', 'error'); UI.render(); return; }
      if (UI.result(A.setSetting(el.dataset.path, v))) UI.toast('Saved');
    },
    'real-clock'() { UI.result(A.useRealClock(), 'Demo clock now follows real time'); },
    'reset-demo'() {
      UI.confirm('Reset the demo?', 'This rebuilds all sample data and moves the clock back to 10:30 AM today. Anything you changed will be lost.', 'Reset', () => { Store.reseed(); UI.closeAll(); location.hash = '#/dashboard'; UI.toast('Demo reset to 10:30 AM'); }, true);
    },
    'export-json'() { U.download('careops-' + U.dayKey(Store.now()) + '.json', Store.exportJSON(), 'application/json'); },
    'export-bookings'() {
      const s = UI.S();
      const rows = [['Booking', 'Status', 'Date', 'Start', 'Hours', 'Cluster', 'Family', 'Children', 'Care type', 'Caregiver', 'Channel', 'Price', 'Payout', 'Rating', 'Cancel reason']]
        .concat(s.bookings.map((b) => [b.id, b.status, U.dayKey(b.start), U.fmtTime(b.start), b.hours, GEO.name(b.area), UI.famShort(b.familyId), E.childLabel(s, b), E.CARE[b.careType].label, UI.cgShort(b.cgId), E.CHANNELS[b.channel], b.price, b.payout || '', b.rating || '', b.cancelReason || '']));
      U.download('careops-bookings.csv', U.toCSV(rows), 'text/csv');
    },
    'import-json'(el) {
      const file = el.files && el.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { UI.toast('That file is too large', 'error'); return; }
      const reader = new FileReader();
      reader.onload = () => { const res = Store.importJSON(String(reader.result)); if (UI.result(res, 'Data imported')) { UI.closeAll(); location.hash = '#/dashboard'; } };
      reader.readAsText(file);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
