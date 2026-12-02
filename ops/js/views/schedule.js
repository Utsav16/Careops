/* CareOps — Schedule (caregiver × time) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, UI = SN.ui;
  const esc = U.esc;
  const H0 = 7, H1 = 22, SPAN = H1 - H0;
  const pct = (h) => ((U.clamp(h, H0, H1) - H0) / SPAN) * 100;

  UI.views.schedule = {
    title: 'Schedule',
    sub: 'Every caregiver’s day on one screen: visits, travel, gaps and leave',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('schedule', { day: 0, area: 'all', all: false });
      const t0 = U.startOfDay(now), day = U.addDays(t0, f.day), wd = new Date(day).getDay();
      const dayEnd = U.addDays(day, 1);
      const list = E.dayList(s, day).filter((b) => b.status !== 'cancelled');
      const inArea = (b) => f.area === 'all' || b.area === f.area;
      const byCg = U.groupBy(list.filter((b) => b.cgId), (b) => b.cgId);
      const un = list.filter((b) => b.status === 'unassigned' && inArea(b)).sort((a, b) => a.start - b.start);
      const lanes = [];
      for (const b of un) { let lane = lanes.find((l) => l[l.length - 1].end <= b.start); if (!lane) lanes.push((lane = [])); lane.push(b); }

      const dayTabs = [-1, 0, 1, 2].map((i) => ({ v: i, label: U.fmtDay(U.addDays(t0, i), now) }));
      let hidden = 0;
      const groups = E.liveAreas(s).filter((a) => f.area === 'all' || a.id === f.area).map((a) => {
        const cgs = s.caregivers.filter((c) => c.status === 'active' && c.joinedAt < dayEnd && (c.area === a.id || (f.area !== 'all' && (byCg.get(c.id) || []).some(inArea))))
          .sort((x, y) => x.name.localeCompare(y.name));
        const rows = [];
        for (const c of cgs) {
          const mine = byCg.get(c.id) || [];
          const sh = c.shifts[wd];
          const leave = E.onLeave(s, c.id, U.atHour(day, H0), U.atHour(day, H1));
          if (!f.all && !mine.length && (!sh || leave)) { hidden++; continue; }
          rows.push(row(s, c, mine, sh, leave, day, now));
        }
        return rows.length ? '<div class="g-grp">' + esc(GEO.name(a.id)) + '<span style="font-weight:500;text-transform:none;letter-spacing:0">· ' + U.plural(rows.length, 'caregiver') + '</span></div>' + rows.join('') : '';
      }).join('');

      let hours = '';
      for (let h = H0; h < H1; h++) hours += '<span style="left:' + pct(h) + '%">' + esc(U.fmtHour(h).replace(':00', '')) + '</span>';
      const nowLine = f.day === 0 && U.hourOf(now) > H0 && U.hourOf(now) < H1 ? '<div class="g-now" style="left:calc(220px + (100% - 220px) * ' + (pct(U.hourOf(now)) / 100).toFixed(4) + ')"></div>' : '';
      const unRows = lanes.map((lane, i) => '<div class="g-row"><div class="g-name">' + (i === 0 ? '<span class="pill t-warning sm"><span class="dot"></span>' + un.length + ' need a caregiver</span>' : '') + '</div><div class="g-track">' + grid() + lane.map((b) => block(s, b, now)).join('') + '</div></div>').join('');
      const legend = '<div class="legend-row">' + [['#dbe8f9', 'Assigned'], ['#e6e2fa', 'On the way'], ['#dcf1dc', 'Live'], ['#ece8e3', 'Completed'], ['#fdf0d0', 'Needs caregiver'], ['#f9dede', 'Late'], ['#f4f0eb', 'Off shift']].map((x) => '<span class="lg-i"><span class="lg-sw" style="background:' + x[0] + '"></span>' + x[1] + '</span>').join('') + '<span class="lg-i"><span class="lg-sw" style="background:repeating-linear-gradient(90deg,#cdc5bb 0 4px,transparent 4px 7px)"></span>Travel</span></div>';
      const filters = '<div class="filters">' + UI.seg('schedule.day', f.day, dayTabs) + '<select class="sm" style="width:170px" data-bind="schedule.area" aria-label="Cluster">' + UI.areaOptions(f.area, true) + '</select>' +
        '<label class="switch small"><input type="checkbox" data-bind="schedule.all"' + (f.all ? ' checked' : '') + '> Show caregivers off today</label><span class="spacer"></span>' + legend + '</div>';
      const head = '<div class="g-head"><div class="g-name muted small">' + esc(U.fmtDate(day)) + '</div><div class="g-hours">' + hours + '</div></div>';
      return filters + UI.card({ flush: true, body: '<div class="gantt">' + head + (unRows ? '<div class="g-grp">Unassigned</div>' + unRows : '') + groups + nowLine + '</div>' + (hidden ? '<div class="card-f muted small">' + U.plural(hidden, 'caregiver') + ' off or on leave hidden</div>' : '') });
    },
  };

  function grid() {
    let g = '';
    for (let h = H0 + 1; h < H1; h++) g += '<span class="g-grid" style="left:' + pct(h) + '%"></span>';
    return g;
  }
  function row(s, c, mine, sh, leave, day, now) {
    let shade = '';
    if (!sh) shade = '<span class="g-off" style="left:0;width:100%"></span>';
    else {
      if (sh[0] > H0) shade += '<span class="g-off" style="left:0;width:' + (pct(sh[0]) - pct(H0)) + '%"></span>';
      if (sh[1] < H1) shade += '<span class="g-off" style="left:' + pct(sh[1]) + '%;width:' + (100 - pct(sh[1])) + '%"></span>';
    }
    let lv = '';
    if (leave) {
      const a = Math.max(U.hourOf(Math.max(leave.from, U.atHour(day, H0))), H0), b = leave.to >= U.atHour(day, H1) ? H1 : U.hourOf(leave.to);
      lv = '<span class="g-leave" style="left:' + pct(a) + '%;width:' + Math.max(4, pct(b) - pct(a)) + '%">On leave · ' + esc(leave.reason) + '</span>';
    }
    const booked = U.sum(mine, (b) => b.hours);
    const sub = leave && !mine.length ? 'On leave' : !sh ? 'Day off' + (booked ? ' · ' + booked + 'h booked' : '') : booked + 'h of ' + (sh[1] - sh[0]) + 'h · ' + U.fmtHour(sh[0]).replace(':00', '') + '–' + U.fmtHour(sh[1]).replace(':00', '');
    let travel = '';
    for (const b of mine) {
      if (b.status === 'unassigned') continue;
      const t = E.travelFor(s, b) / 60, h = U.hourOf(b.start);
      if (h - t >= H0) travel += '<span class="g-travel" style="left:' + pct(h - t) + '%;width:' + (pct(h) - pct(h - t)) + '%" data-tip="Travel" data-tv="' + Math.round(t * 60) + ' min"></span>';
    }
    return '<div class="g-row"><a class="g-name" href="#/caregivers/' + c.id + '" style="color:inherit;text-decoration:none">' + UI.avatar(c, 'sm') + '<span class="grow" style="min-width:0"><div class="who-t ellipsis">' + esc(c.name) + '</div><div class="who-s ellipsis">' + esc(sub) + '</div></span></a>' +
      '<div class="g-track">' + shade + grid() + lv + travel + mine.map((b) => block(s, b, now)).join('') + '</div></div>';
  }
  function block(s, b, now) {
    const L = E.live(s, b, now);
    const cls = L.key === 'late' ? 's-late' : 's-' + b.status;
    const fam = E.family(s, b.familyId);
    const h = U.hourOf(b.start);
    const icon = L.tone === 'critical' ? UI.icon('alert', 12) : b.status === 'completed' ? UI.icon('check', 12) : '';
    return '<button class="g-block ' + cls + '" style="left:' + pct(h) + '%;width:' + (pct(h + b.hours) - pct(h)) + '%" data-act="open-booking" data-id="' + b.id + '" data-tip="' + esc(fam.name + ' · ' + E.childLabel(s, b)) + '" data-tv="' + esc(UI.range(b.start, b.end)) + '" data-ts="' + esc(L.label + ' · ' + GEO.name(b.area)) + '">' + icon + '<span class="lbl">' + esc(U.shortName(fam.name) + ' · ' + E.CARE[b.careType].short) + '</span></button>';
  }
})(typeof window !== 'undefined' ? window : globalThis);
