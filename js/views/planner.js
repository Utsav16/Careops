/* CareOps — Supply planner */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, UI = SN.ui, CH = SN.charts;
  const esc = U.esc;
  const { DAY } = U;
  const STATUS = { ok: ['Covered', 'check'], warning: ['Tight', 'alert'], serious: ['Short', 'alert'], critical: ['Critical', 'alert'] };

  UI.views.planner = {
    title: 'Supply planner',
    sub: 'See caregiver shortages a week ahead, and how many hires the growth plan really needs',
    render(params, now) {
      const s = UI.S();
      return coverageCard(s, now) + '<div class="g-2 mt">' + actionsCard(s, now) + expansionCard(s, now) + '</div>' + growthCard(s, now);
    },
  };

  function coverageCard(s, now) {
    const cells = E.forecast(s, now, 7);
    const areas = E.liveAreas(s);
    const t0 = U.startOfDay(now);
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => U.addDays(t0, i));
    const cols = 'grid-template-columns:120px repeat(21, minmax(0,1fr))';
    let html = '<div class="cov" style="' + cols + '"><div></div>' + days.map((d) => '<div class="cov-day" style="grid-column:span 3">' + esc(U.fmtDay(d, now) === 'Today' || U.fmtDay(d, now) === 'Tomorrow' ? U.fmtDay(d, now) : U.WD[new Date(d).getDay()] + ' ' + new Date(d).getDate()) + '</div>').join('') +
      '<div></div>' + days.map(() => E.SLOTS.map((sl) => '<div class="cov-slot">' + sl.short + '</div>').join('')).join('');
    for (const a of areas) {
      html += '<div class="heat-r strong">' + esc(GEO.name(a.id)) + '</div>';
      for (const c of cells.filter((x) => x.area === a.id)) {
        const stt = E.cellStatus(c);
        const gap = Math.round(c.gap);
        const label = stt === 'ok' ? (c.demand < 2 ? '·' : '✓') : stt === 'warning' ? Math.floor(c.cover * 100) + '%' : '−' + Math.max(1, gap) + 'h';
        const sl = E.SLOTS.find((x) => x.key === c.slot);
        html += '<div class="cov-c ' + stt + '" tabindex="0" data-tv="' + esc(STATUS[stt][0] + (stt === 'ok' ? '' : ' · short ' + gap + ' caregiver-hours')) + '" data-tip="' + esc(GEO.name(a.id) + ' · ' + U.fmtDate(c.day) + ' · ' + sl.label) + '" data-ts="' + esc('Demand ' + c.demand.toFixed(1) + 'h (' + c.booked.toFixed(1) + 'h booked) · supply ' + c.eff.toFixed(1) + 'h from ' + U.plural(c.people, 'caregiver') + ' based here') + '">' +
          (stt === 'ok' ? '' : UI.icon(STATUS[stt][1], 11)) + '<span>' + label + '</span></div>';
      }
    }
    html += '</div>';
    const legend = '<div class="legend-row" style="margin-top:12px">' + [['#f2f0ec', 'Covered'], ['#fab219', 'Tight · 85–99% covered'], ['#ec835a', 'Short · 60–85%'], ['#d03b3b', 'Critical · under 60%']].map((x) => '<span class="lg-i"><span class="lg-sw" style="background:' + x[0] + '"></span>' + x[1] + '</span>').join('') +
      '<span class="muted">Supply counts caregivers who live in the cluster, at ' + U.pct(s.settings.utilizationCap) + ' usable hours (travel and buffers take the rest).</span></div>';
    const table = CH.table(['Cluster', 'Day', 'Slot', 'Demand (h)', 'Booked (h)', 'Supply (h)', 'Coverage'], cells.map((c) => [GEO.name(c.area), U.fmtDate(c.day), E.SLOTS.find((x) => x.key === c.slot).label, c.demand.toFixed(1), c.booked.toFixed(1), c.eff.toFixed(1), c.cover === Infinity ? '—' : U.pct(c.cover)]), [3, 4, 5, 6]);
    return CH.card({ id: 'coverage', title: 'Next 7 days · demand vs caregivers who live nearby', sub: 'Demand = booked hours, or the 4-week trend for that weekday and slot, whichever is higher', chart: html + legend, table });
  }

  function actionsCard(s, now) {
    const sa = E.supplyActions(s, now);
    const S = s.settings;
    const perCg = S.cgWeeklyHours * S.utilizationCap;
    const list = sa.actions.slice(0, 7).map((a) => {
      const sl = E.SLOTS.find((x) => x.key === a.slot);
      const borrow = a.borrow.map((x) => 'borrow ' + Math.round(x.hours) + 'h from ' + GEO.name(x.from) + ' (' + x.travel + ' min)').join(', ');
      const tone = a.hires ? 'critical' : 'serious';
      return '<div class="li"><span class="alert-ic" style="background:var(--' + tone + '-soft);color:var(--' + (tone === 'critical' ? 'critical' : 'serious') + ')">' + UI.icon('alert', 15) + '</span><div class="li-main"><div class="li-t">' + esc(GEO.name(a.area) + ' · ' + sl.label + 's') + ' <span class="muted">· short ' + Math.round(a.gap) + 'h this week</span></div>' +
        '<div class="li-s" style="white-space:normal">' + esc((borrow ? borrow.charAt(0).toUpperCase() + borrow.slice(1) : 'No nearby cluster has spare ' + sl.label.toLowerCase() + 's') + (a.hires ? (borrow ? ', then hire ' : 'Hire ') + U.plural(a.hires, 'caregiver') + ' for ' + sl.label.toLowerCase() + 's' : '')) + '</div></div>' +
        (a.hires ? UI.pill('Hire ' + a.hires, 'critical', { sm: true, icon: 'userPlus' }) : UI.pill('Borrow', 'serious', { sm: true, icon: 'refresh' })) + '</div>';
    }).join('');
    const areaNotes = sa.areas.filter((x) => x.gap > perCg * 0.75).sort((a, b) => b.gap - a.gap).map((x) => '<li><b>' + esc(GEO.name(x.area)) + '</b>: short ' + Math.round(x.gap) + ' caregiver-hours this week. Hiring <b>' + Math.ceil(x.gap / perCg) + '</b> caregivers who live there would end the borrowing and the long commutes.</li>').join('');
    return UI.card({ title: 'What to do this week', sub: 'Shortages are matched slot by slot. Spare afternoons can’t cover a morning gap.', flush: true,
      body: (list ? '<div class="list">' + list + '</div>' : UI.empty('Every cluster is covered this week', 'check')) + (areaNotes ? '<div style="padding:12px 16px 16px"><div class="sec-t">Long-term fix</div><ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px" class="ink2">' + areaNotes + '</ul></div>' : '') });
  }

  function expansionCard(s, now) {
    const next = s.areas.filter((a) => a.status !== 'live');
    const nearbyApplicants = U.countBy(s.applicants.filter((a) => a.appliedAt > now - 60 * DAY && a.stage !== 'rejected' && a.stage !== 'withdrawn'), (a) => a.area);
    const rows = next.map((a) => {
      const g = GEO.byId[a.id];
      let near = 'hsr', bt = 1e9;
      for (const l of E.liveAreas(s)) { const t = GEO.travelMin(a.id, l.id); if (t < bt) { bt = t; near = l.id; } }
      const applicants = (nearbyApplicants.get(a.id) || 0) + a.applicantsNearby;
      const demandPerDay = a.waitlist * 0.18;
      const needCg = Math.max(2, Math.ceil((demandPerDay * 5.2 * 7) / (s.settings.cgWeeklyHours * s.settings.utilizationCap)));
      const ready = applicants >= needCg * 6 || bt <= 25;
      return { a, g, near, bt, applicants, needCg, ready, score: a.waitlist + (bt <= 25 ? 30 : 0) + applicants * 2 };
    }).sort((x, y) => y.score - x.score);
    const body = '<table class="tbl compact"><thead><tr><th>Cluster</th><th class="num">Waiting</th><th class="num">Applicants</th><th>Nearest</th><th>Plan</th></tr></thead><tbody>' + rows.map((r) => '<tr><td class="strong">' + esc(r.g.name) + '</td><td class="num">' + r.a.waitlist + '</td><td class="num">' + r.applicants + '</td><td class="small">' + esc(GEO.short(r.near)) + ' · ' + r.bt + ' min</td><td>' +
      (r.ready ? UI.pill('Hire ' + r.needCg + ', launch', 'good', { sm: true, icon: 'check' }) : UI.pill('Recruit first', 'muted', { sm: true })) + '</td></tr>').join('') + '</tbody></table>';
    return UI.card({ title: 'Expansion readiness', sub: 'Parents on the waitlist vs applicants who live nearby', flush: true, body: '<div class="tbl-wrap">' + body + '</div>' });
  }

  function growthCard(s, now) {
    const fn = E.funnel(s, now, 60);
    const st30 = E.windowStats(s, now - 30 * DAY, now);
    const active = E.activeCaregivers(s).length;
    const f = UI.f('planner', {
      target: 5000, months: 4, avgHours: Math.round((st30.hours / Math.max(1, st30.bookings)) * 10) / 10, hoursPerWeek: 40, utilization: 80, attrition: 5,
      passRate: Math.round((fn.passRate || 0.08) * 1000) / 10, hires: fn.recent30.activated || 9,
    });
    const inp = { currentMonthly: st30.bookings, targetMonthly: Number(f.target) || 0, months: U.clamp(Number(f.months) || 1, 1, 18), avgHours: Number(f.avgHours) || 5, hoursPerWeek: Number(f.hoursPerWeek) || 40, utilization: U.clamp((Number(f.utilization) || 80) / 100, 0.3, 1), attritionPct: Number(f.attrition) || 0, passRate: U.clamp((Number(f.passRate) || 8) / 100, 0.005, 1), currentCg: active, currentHires: Number(f.hires) || 0 };
    const p = E.plan(inp);
    const input = (key, label, unit, step, hint) => '<div class="field"><label for="pl-' + key + '">' + esc(label) + '</label><div class="row"><input id="pl-' + key + '" type="number" step="' + (step || 1) + '" min="0" data-bind="planner.' + key + '" value="' + esc(f[key]) + '"><span class="muted small nowrap">' + esc(unit) + '</span></div>' + (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') + '</div>';
    const inputs = '<div class="planner-in">' + input('target', 'Target bookings per month', 'bookings', 100, 'Today: ' + U.num(st30.bookings) + ' in the last 30 days') + input('months', 'Reach it in', 'months', 1) +
      input('hires', 'Activations per month today', 'caregivers', 1, 'Last 30 days: ' + fn.recent30.activated) + input('passRate', 'Applicant pass rate', '%', 0.5, 'Last 60 days: ' + U.pct(fn.passRate, 1)) +
      input('avgHours', 'Average booking length', 'hours', 0.1) + input('hoursPerWeek', 'Hours per caregiver per week', 'hours', 1) + input('utilization', 'Bookable share of those hours', '%', 5, 'Travel and buffers take the rest') + input('attrition', 'Monthly caregiver attrition', '%', 1) + '</div>';
    const short = p.shortfall;
    const outs = '<div class="planner-out" style="margin-top:14px">' +
      '<div class="o"><b>' + U.num(p.needAtTarget) + '</b><span>caregivers needed at ' + U.num(inp.targetMonthly) + ' bookings a month</span></div>' +
      '<div class="o' + (short > 0 ? ' hot' : '') + '"><b>' + U.num(p.paceAtTarget) + '</b><span>you will have at today’s hiring pace' + (short > 0 ? ', <b>' + U.num(short) + ' short</b>' : '') + '</span></div>' +
      '<div class="o"><b>' + U.num(p.hiresPerMonth) + '</b><span>activations needed per month (peak ' + U.num(p.peakHires) + ')</span></div>' +
      '<div class="o"><b>' + U.num(p.applicantsPerMonth) + '</b><span>applicants per month at a ' + U.pct(inp.passRate, 1) + ' pass rate</span></div></div>';
    const labels = p.rows.map((r) => (r.m === 0 ? 'Now' : 'M' + r.m));
    const monthName = (m) => { const d = new Date(now); d.setMonth(d.getMonth() + m); return U.MON[d.getMonth()] + ' ' + d.getFullYear(); };
    const series = [
      { name: 'Caregivers needed', short: 'Needed', color: CH.SERIES[0], values: p.rows.map((r) => Math.round(r.need)) },
      { name: 'At today’s hiring pace', short: 'Today’s pace', color: CH.SERIES[1], values: p.rows.map((r) => Math.round(r.supplyPace)) },
    ];
    const chart = CH.line({ id: 'growth', labels, tipLabels: p.rows.map((r) => monthName(r.m) + (r.m === 0 ? ' (today)' : '')), series, width: 1040, height: 280, endLabels: true, label: 'Caregivers needed vs supply at today’s hiring pace, by month' });
    const table = CH.table(['Month', 'Bookings / month', 'Caregivers needed', 'At today’s pace', 'Hires needed', 'Applicants needed'], p.rows.map((r) => [monthName(r.m), U.num(r.bookings), U.num(r.need), U.num(r.supplyPace), U.num(r.hires), U.num(r.applicants)]), [1, 2, 3, 4, 5]);
    const story = '<div class="callout" style="margin-top:14px">' + UI.icon('trend', 18) + '<div><b>Demand compounds, hiring adds.</b> Getting from ' + U.num(st30.bookings) + ' to ' + U.num(inp.targetMonthly) + ' bookings a month in ' + inp.months + ' months means growing caregivers from ' + active + ' to ' + U.num(p.needAtTarget) + '. At ' + inp.currentHires + ' activations a month you reach ' + U.num(p.paceAtTarget) + '. Closing the gap takes about ' + U.num(p.applicantsPerMonth) + ' applicants a month, roughly ' + Math.ceil(p.applicantsPerMonth / Math.max(1, fn.recent30.applied || 112)) + '× today’s top of funnel, or a higher pass rate through referrals.</div></div>';
    return '<div class="mt">' + CH.card({ id: 'growthcard', title: 'Growth planner · can supply keep up?', sub: 'Change any input; the plan updates instantly', chart: inputs + outs + '<div style="height:14px"></div>' + CH.legend(series.map((x) => ({ color: x.color, label: x.name, line: true }))) + '<div style="height:8px"></div>' + chart + story, table: inputs + outs + '<div style="height:14px"></div>' + table }) + '</div>';
  }
})(typeof window !== 'undefined' ? window : globalThis);
