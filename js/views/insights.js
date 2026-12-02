/* CareOps — Insights */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, UI = SN.ui, CH = SN.charts;
  const esc = U.esc;
  const { DAY } = U;

  UI.views.insights = {
    title: 'Insights',
    sub: 'Growth, reliability and retention, the numbers behind the story',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('insights', { weeks: 12, area: 'all' });
      const area = f.area === 'all' ? null : f.area;
      const ins = E.insights(s, now, f.weeks, area);
      const filters = '<div class="filters">' + UI.seg('insights.weeks', f.weeks, [{ v: 4, label: '4 weeks' }, { v: 8, label: '8 weeks' }, { v: 12, label: '12 weeks' }, { v: 16, label: '16 weeks' }]) +
        '<select class="sm" style="width:170px" data-bind="insights.area" aria-label="Cluster">' + UI.areaOptions(f.area, true) + '</select><span class="muted small">Everything below uses this period and cluster.</span></div>';
      const cur = ins.cur, prev = ins.prev, rb = ins.rebook;
      const half = Math.floor(f.weeks / 2);
      const tiles = '<div class="kpis">' + [
        UI.kpi({ label: 'Bookings', value: U.num(ins.total.bookings), sub: 'Last ' + half + ' weeks vs the ' + half + ' before', delta: UI.delta(cur.bookings, prev.bookings) }),
        UI.kpi({ label: 'Revenue', value: U.inrCompact(ins.total.revenue), sub: 'Completed visits', delta: UI.delta(cur.revenue, prev.revenue) }),
        UI.kpi({ label: 'Rebook rate', value: U.pct(rb.rate), sub: 'Booked again after the first visit' }),
        UI.kpi({ label: 'Rebook after a new caregiver', value: U.pct(rb.newFaceRate), sub: 'Trust is in the experience, not one face' }),
        UI.kpi({ label: 'On-time arrivals', value: U.pct(ins.total.onTime), sub: 'Checked in ≤5 min after start', delta: UI.delta(cur.onTime, prev.onTime, { pts: true }) }),
        UI.kpi({ label: 'Average rating', value: ins.total.rating ? ins.total.rating.toFixed(2) : '—', sub: U.num(ins.total.ratingN) + ' ratings' }),
      ].join('') + '</div>';

      let cum = s.bookings.filter((b) => b.status !== 'cancelled' && b.start < ins.weekly[0].week && (!area || b.area === area)).length;
      const notes = [];
      ins.weekly.forEach((w, i) => { const before = cum; cum += w.bookings; for (const m of [1000, 2000]) if (before < m && cum >= m) notes.push({ i, text: U.num(m) + 'th booking' }); });
      const weekly = CH.card({
        id: 'weekly', title: 'Bookings per week', sub: 'Excluding cancellations · the latest week is still running',
        chart: CH.columns({ data: ins.weekly.map((w) => ({ label: U.fmtDateShort(w.week), value: w.bookings, tip: 'Week of ' + U.fmtDateShort(w.week) + (w.partial ? ' (so far)' : ''), sub: w.revenue ? U.inr(w.revenue) + ' revenue' : '' })), notes, width: 600, height: 230, every: f.weeks > 8 ? 2 : 1, label: 'Bookings per week' }),
        table: CH.table(['Week of', 'Bookings', 'On-time', 'Rating', 'Revenue'], ins.weekly.map((w) => [U.fmtDateShort(w.week) + (w.partial ? ' (so far)' : ''), U.num(w.bookings), U.pct(w.onTime), w.rating ? w.rating.toFixed(2) : '—', U.inr(w.revenue)]), [1, 2, 3, 4]),
      });
      const otVals = ins.weekly.map((w) => w.onTime).filter((v) => v != null);
      const otMin = Math.min(0.8, Math.floor(Math.min.apply(null, otVals.concat([0.8])) * 20) / 20);
      const ontime = CH.card({
        id: 'ontime', title: 'On-time arrivals by week', sub: 'Share of visits checked in within 5 minutes of the start',
        chart: CH.line({ id: 'ontime-line', labels: ins.weekly.map((w) => U.fmtDateShort(w.week)), tipLabels: ins.weekly.map((w) => 'Week of ' + U.fmtDateShort(w.week)), series: [{ name: 'On time', color: CH.SERIES[0], values: ins.weekly.map((w) => w.onTime) }], fmt: (v) => U.pct(v), yMin: otMin, yMax: 1, yStep: 0.05, ref: { value: 0.95, label: 'Target 95%' }, area: true, width: 600, height: 230, label: 'On-time arrivals by week' }),
        table: CH.table(['Week of', 'On-time'], ins.weekly.map((w) => [U.fmtDateShort(w.week), U.pct(w.onTime, 1)]), [1]),
      });
      const hours = [];
      for (let h = 7; h <= 20; h++) hours.push(h);
      const heat = CH.card({
        id: 'heat', title: 'When parents need help', sub: 'Visit start times by weekday and hour',
        chart: CH.heat({ rows: [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ label: U.WD[wd], values: hours.map((h) => ins.heat[wd][h]) })), cols: hours.map((h) => U.fmtHour(h).replace(':00', '').replace(' ', '')), every: 2, fmt: (v) => U.plural(v, 'visit'), labelW: 40 }),
        table: CH.table(['Day'].concat(hours.map((h) => U.fmtHour(h))), [1, 2, 3, 4, 5, 6, 0].map((wd) => [U.WD_LONG[wd]].concat(hours.map((h) => String(ins.heat[wd][h])))), hours.map((_, i) => i + 1)),
      });
      const totalKept = U.sum(ins.dur, (d) => d.n) || 1;
      const mix = (rows) => CH.hbars({ rows: rows.map((r) => ({ label: r.label, value: r.n, note: U.pct(r.n / Math.max(1, U.sum(rows, (x) => x.n))) })) });
      const mixCard = CH.card({
        id: 'mix', title: 'What gets booked', sub: U.pct(ins.urgent) + ' of bookings were same-day requests',
        chart: '<div class="sec-t">Duration</div>' + mix(ins.dur) + '<div class="sec-t" style="margin-top:16px">Care type</div>' + mix(ins.care) + '<div class="sec-t" style="margin-top:16px">Channel</div>' + mix(ins.chan),
        table: CH.table(['Group', 'Value', 'Bookings', 'Share'], [].concat(ins.dur.map((r) => ['Duration', r.label, r.n, U.pct(r.n / totalKept)]), ins.care.map((r) => ['Care type', r.label, r.n, U.pct(r.n / totalKept)]), ins.chan.map((r) => ['Channel', r.label, r.n, U.pct(r.n / totalKept)])).map((r) => r.map(String)), [2, 3]),
      });
      const lostTotal = U.sum(ins.cancels, (c) => c.n);
      const noCg = (ins.cancels.find((c) => c.label === 'No caregiver available') || { n: 0 }).n;
      const lost = CH.card({
        id: 'lost', title: 'Why bookings were lost', sub: U.plural(lostTotal, 'cancellation') + ' in the period',
        chart: ins.cancels.length ? CH.hbars({ rows: ins.cancels.map((c) => ({ label: c.label, value: c.n })) }) + (noCg ? '<div class="callout" style="margin-top:14px">' + UI.icon('alert', 18) + '<div><b>' + U.num(noCg) + ' requests (' + U.pct(noCg / Math.max(1, lostTotal)) + ' of losses) had no caregiver free.</b> That is demand the business already won and could not serve. The Supply planner shows where.</div></div>' : '') : UI.empty('No cancellations'),
        table: CH.table(['Reason', 'Bookings'], ins.cancels.map((c) => [c.label, U.num(c.n)]), [1]),
      });
      const areaRows = ins.areas.sort((a, b) => b.bookings - a.bookings).map((a) => '<tr><td class="strong">' + esc(GEO.name(a.area)) + '</td><td class="num">' + U.num(a.bookings) + '</td><td class="num">' + (a.growth == null ? 'new' : (a.growth >= 0 ? '+' : '') + U.pct(a.growth)) + '</td><td class="num">' + a.cgs + '</td><td class="num">' + (a.perCg == null ? '—' : a.perCg.toFixed(1)) + '</td><td class="num">' + U.pct(a.fill) + '</td><td class="num">' + U.pct(a.onTime) + '</td><td class="num">' + (a.rating ? a.rating.toFixed(2) : '—') + '</td><td class="num">' + U.inr(a.revenue) + '</td></tr>').join('');
      const areaCard = UI.card({ title: 'Clusters, last 30 days', sub: 'Growth compares with the 30 days before. Bookings per caregiver shows where supply is stretched.', flush: true, body: '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cluster</th><th class="num">Bookings</th><th class="num">Growth</th><th class="num">Caregivers based here</th><th class="num">Bookings / caregiver</th><th class="num">Fill rate</th><th class="num">On-time</th><th class="num">Rating</th><th class="num">Revenue</th></tr></thead><tbody>' + areaRows + '</tbody></table></div>' });
      return filters + tiles + '<div class="g-2 mb">' + weekly + ontime + '</div><div class="g-2 mb">' + heat + lost + '</div><div class="g-2 mb">' + mixCard + areaCard + '</div>';
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
