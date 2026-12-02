/* CareOps — Control tower */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, UI = SN.ui, CH = SN.charts;
  const esc = U.esc;
  const { MIN, HOUR } = U;
  const SEV = { critical: 'Critical', serious: 'Urgent', warning: 'Soon', info: 'FYI' };

  UI.views.dashboard = {
    title: 'Control tower',
    sub: (now) => 'Live operations across Bengaluru · ' + U.fmtDate(now),
    render(params, now) {
      const s = UI.S();
      const f = UI.f('dash', { tab: 'live' });
      const k = E.kpis(s, now);
      const alerts = E.alerts(s, now);
      return kpis(s, k, now) +
        '<div class="g-21"><div class="stack">' + alertsCard(s, alerts, now) + todayCard(s, now, f) + '</div>' +
        '<div class="stack">' + mapCard(s, now, alerts) + feedCard(s, now) + '</div></div>';
    },
  };

  function kpis(s, k, now) {
    const days = E.dailyCounts(s, now, 14);
    return '<div class="kpis">' + [
      UI.kpi({ label: 'Bookings today', value: U.num(k.today), sub: k.live + ' live now · ' + k.upcoming + ' still to start', spark: CH.spark(k.spark, { labels: days.map((d) => U.fmtDate(d.day)), label: 'Bookings per day, last 14 days' }) }),
      UI.kpi({ label: 'Needs action', icon: 'alert', value: U.num(k.action), sub: k.critical ? k.critical + ' critical · handle below' : 'All clear', alarm: k.critical > 0 }),
      UI.kpi({ label: 'On-time arrivals', value: U.pct(k.onTime), delta: UI.delta(k.onTime, k.onTimePrev, { pts: true }), sub: 'Last 7 days vs the 7 before' }),
      UI.kpi({ label: 'Fill rate', value: U.pct(k.fill), delta: UI.delta(k.fill, k.fillPrev, { pts: true }), sub: 'Requests matched, last 7 days' }),
      UI.kpi({ label: 'Rebook rate', value: U.pct(k.rebook), sub: U.pct(k.newFaceRate) + ' rebook even after a new caregiver' }),
      UI.kpi({ label: 'Caregivers working', value: U.num(k.busy) + '<small>/ ' + k.working + '</small>', sub: U.pct(k.utilization) + ' of shift hours booked today' }),
    ].join('') + '</div>';
  }

  function actBtn(x, a) {
    const b = a.b;
    switch (x) {
      case 'call': return b && b.cgId ? '<button class="btn sm" data-act="call" data-cg="' + b.cgId + '">' + UI.icon('call', 13) + 'Call</button>' : '';
      case 'delay': return '<button class="btn sm" data-act="delay" data-id="' + b.id + '">Log delay</button>';
      case 'backup': return '<button class="btn sm" data-act="find-backup" data-id="' + b.id + '">Find backup</button>';
      case 'enroute': return '<button class="btn sm" data-act="start-travel" data-id="' + b.id + '">Mark as left</button>';
      case 'assign': return '<button class="btn sm primary" data-act="open-booking" data-id="' + b.id + '">Assign</button>';
      case 'reply': return '<button class="btn sm" data-act="open-ticket" data-id="' + a.ticket.id + '">Reply</button>';
      case 'autoassign': return '<button class="btn sm" data-act="auto-assign">' + UI.icon('zap', 13) + 'Auto-assign</button>';
      case 'complete': return '<button class="btn sm" data-act="complete" data-id="' + b.id + '">Close visit</button>';
      case 'extend': return '<button class="btn sm" data-act="extend" data-id="' + b.id + '" data-h="1">+1 hour</button>';
      default: return '';
    }
  }
  function alertsCard(s, alerts, now) {
    const waiting = s.bookings.filter((b) => b.status === 'unassigned' && b.start > now - 30 * MIN && b.start < U.addDays(U.startOfDay(now), 3)).length;
    const shown = alerts.slice(0, 10);
    const rows = shown.map((a) => {
      const open = a.b ? 'data-act="open-booking" data-id="' + a.b.id + '"' : a.ticket ? 'data-act="open-ticket" data-id="' + a.ticket.id + '"' : 'data-act="auto-assign"';
      return '<div class="alert sev-' + a.sev + '"><span class="alert-ic">' + UI.sevIcon(a.sev) + '</span><button class="alert-b" ' + open + '><div class="alert-t"><span class="sev-tag">' + SEV[a.sev] + '</span>' + esc(a.title) + '</div><div class="alert-s">' + esc(a.text) + '</div></button>' +
        '<div class="alert-a">' + (a.acts || []).map((x) => actBtn(x, a)).join('') + '</div></div>';
    }).join('');
    return UI.card({
      title: 'Needs attention', sub: alerts.length ? U.plural(alerts.length, 'item') + ', most urgent first' : 'Everything is on track',
      tools: waiting ? '<button class="btn sm" data-act="auto-assign">' + UI.icon('zap', 14) + 'Auto-assign ' + waiting + '</button>' : '',
      flush: true, body: alerts.length ? '<div class="alerts">' + rows + '</div>' : UI.empty('Nothing needs attention right now', 'check'),
      foot: alerts.length > shown.length ? '<span class="muted small">+' + (alerts.length - shown.length) + ' more on the Dispatch board</span><span class="spacer"></span><a class="btn sm" href="#/dispatch">Open dispatch</a>' : '',
    });
  }

  function todayCard(s, now, f) {
    const today = E.dayList(s, now).filter((b) => b.status !== 'cancelled');
    const groups = {
      live: today.filter((b) => b.status === 'checked_in'),
      next: today.filter((b) => b.status !== 'checked_in' && b.status !== 'completed' && b.start <= now + 3 * HOUR),
      later: today.filter((b) => b.status !== 'checked_in' && b.status !== 'completed' && b.start > now + 3 * HOUR),
      done: today.filter((b) => b.status === 'completed').reverse(),
    };
    const tabs = UI.seg('dash.tab', f.tab, [
      { v: 'live', label: 'Live', n: groups.live.length }, { v: 'next', label: 'Next 3 hours', n: groups.next.length },
      { v: 'later', label: 'Later', n: groups.later.length }, { v: 'done', label: 'Done', n: groups.done.length },
    ]);
    const list = groups[f.tab] || [];
    return UI.card({ title: "Today's visits", tools: tabs, flush: true, body: list.length ? '<div class="list">' + list.map((b) => visitRow(s, b, now)).join('') + '</div>' : UI.empty('No visits in this group') });
  }
  function visitRow(s, b, now) {
    const fam = E.family(s, b.familyId), cg = b.cgId && E.cg(s, b.cgId), L = E.live(s, b, now);
    const prog = b.status === 'checked_in' ? '<div class="progress" style="width:110px" title="Time elapsed"><i style="width:' + U.clamp(((now - b.start) / (b.end - b.start)) * 100, 0, 100).toFixed(0) + '%"></i></div>' : '';
    return '<button class="li" data-act="open-booking" data-id="' + b.id + '"><div class="li-time">' + esc(UI.range(b.start, b.end)) + '<span>' + b.hours + 'h · ' + esc(E.CARE[b.careType].short) + '</span></div>' +
      '<div class="li-main"><div class="li-t">' + esc(U.shortName(fam.name)) + ' <span class="muted">· ' + esc(E.childLabel(s, b)) + '</span></div><div class="li-s">' + esc(GEO.name(b.area) + ' · ' + fam.society) + '</div></div>' +
      '<div class="row" style="width:150px">' + (cg ? UI.avatar(cg, 'sm') + '<span class="small strong ellipsis">' + esc(U.shortName(cg.name)) + '</span>' : '<span class="muted small">No caregiver yet</span>') + '</div>' +
      '<div class="li-r">' + UI.statusPill(L, true) + prog + '</div></button>';
  }

  function freeNow(s, area, now) {
    let n = 0;
    const wd = new Date(now).getDay(), h = U.hourOf(now);
    for (const c of s.caregivers) {
      if (c.status !== 'active' || c.area !== area || c.joinedAt > now) continue;
      const sh = c.shifts[wd];
      if (!sh || h < sh[0] || h >= sh[1] - 2) continue;
      if (E.onLeave(s, c.id, now, now + HOUR)) continue;
      const busy = E.dayList(s, now).some((b) => b.cgId === c.id && b.status !== 'cancelled' && b.status !== 'completed' && b.start - 45 * MIN < now + 3 * HOUR && b.end > now);
      if (!busy) n++;
    }
    return n;
  }
  // Zoomed on the live clusters; far expansion clusters are pinned to the edge with a direction arrow.
  const BOUNDS = { lon0: 77.585, lon1: 77.735, lat0: 12.975, lat1: 12.85 };
  const LIVE_LABEL = { hsr: 'n', harlur: 's', sarjapur: 'e', bommanahalli: 'w', bellandur: 'e' };
  const NEXT_LABEL = { btm: 'w', whitefield: 'w' };
  function mapCard(s, now, alerts) {
    const W = 420, H = 330, B = BOUNDS;
    const px = (lon) => 16 + ((lon - B.lon0) / (B.lon1 - B.lon0)) * (W - 32);
    const py = (lat) => 14 + ((B.lat0 - lat) / (B.lat0 - B.lat1)) * (H - 28);
    const today = E.dayList(s, now);
    const hot = new Map();
    for (const a of alerts) if (a.b && (a.sev === 'critical' || a.sev === 'serious')) hot.set(a.b.area, (hot.get(a.b.area) || 0) + 1);
    const road = (pts) => '<path class="m-road" d="' + pts.map((p, i) => (i ? 'L' : 'M') + px(p[0]).toFixed(1) + ',' + py(p[1]).toFixed(1)).join('') + '"/>';
    const roads = road([[77.585, 12.917], [77.623, 12.917], [77.645, 12.925], [77.678, 12.933], [77.701, 12.956], [77.706, 12.975]]) +
      road([[77.623, 12.917], [77.624, 12.903], [77.64, 12.88], [77.66, 12.85]]) + road([[77.645, 12.925], [77.68, 12.91], [77.70, 12.90], [77.735, 12.888]]);
    let next = '', live = '', labels = '', hits = '';
    const rows = [];
    const text = (x, y, anchor, a, b) => '<text class="m-lbl" x="' + x.toFixed(1) + '" y="' + (y - 1).toFixed(1) + '" text-anchor="' + anchor + '">' + esc(a) + '</text>' +
      (b ? '<text class="m-sub" x="' + x.toFixed(1) + '" y="' + (y + 11).toFixed(1) + '" text-anchor="' + anchor + '">' + esc(b) + '</text>' : '');
    const place = (pos, x, y, r) => (pos === 'w' ? [x - r - 6, y, 'end'] : pos === 's' ? [x, y + r + 13, 'middle'] : pos === 'nw' ? [x - r * 0.7 - 4, y - r * 0.7 - 10, 'end'] : pos === 'n' ? [x, y - r - 16, 'middle'] : [x + r + 6, y, 'start']);
    for (const a of s.areas) {
      const g = GEO.byId[a.id];
      let x = px(g.lon), y = py(g.lat), arrow = '';
      if (a.status !== 'live') {
        if (y < 14) { y = 14; arrow += '↑'; } else if (y > H - 14) { y = H - 14; arrow += '↓'; }
        if (x < 16) { x = 16; arrow += '←'; } else if (x > W - 16) { x = W - 16; arrow += '→'; }
        next += '<circle class="m-next" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5"/>';
        const p = place(NEXT_LABEL[a.id] || 'e', x, y, 5);
        labels += '<text class="m-sub" x="' + p[0].toFixed(1) + '" y="' + (p[1] + 3.5).toFixed(1) + '" text-anchor="' + p[2] + '">' + esc(g.short + (arrow ? ' ' + arrow : '')) + '</text>';
        hits += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="13" fill="transparent" tabindex="0" data-tip="' + esc(g.name + ' · next cluster') + '" data-tv="' + a.waitlist + ' parents waiting"/>';
        continue;
      }
      const inArea = today.filter((b) => b.area === a.id && b.status !== 'cancelled');
      const nLive = inArea.filter((b) => b.status === 'checked_in').length;
      const nNext = inArea.filter((b) => b.status !== 'checked_in' && b.status !== 'completed' && b.start <= now + 3 * HOUR).length;
      const nUn = inArea.filter((b) => b.status === 'unassigned').length;
      const free = freeNow(s, a.id, now);
      rows.push({ a, nLive, nNext, nUn, free, alerts: hot.get(a.id) || 0 });
      const r = 8 + Math.sqrt(nLive) * 4;
      live += '<circle class="m-live" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(1) + '"/><circle class="m-core" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" stroke="#fff" stroke-width="2"/>';
      const p = place(LIVE_LABEL[a.id] || 'e', x, y, r);
      labels += text(p[0], p[1], p[2], g.short, nLive + ' live · ' + nNext + ' next');
      if (hot.get(a.id)) live += '<circle class="m-alert" cx="' + (x + r * 0.72).toFixed(1) + '" cy="' + (y - r * 0.72).toFixed(1) + '" r="8"/><text x="' + (x + r * 0.72).toFixed(1) + '" y="' + (y - r * 0.72 + 4).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">!</text>';
      hits += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + Math.max(16, r).toFixed(1) + '" fill="transparent" tabindex="0" data-tip="' + esc(g.name) + '" data-tv="' + nLive + ' live visits" data-ts="' + esc(nNext + ' starting in 3h · ' + nUn + ' need a caregiver · ' + free + ' caregivers free' + (hot.get(a.id) ? ' · ' + hot.get(a.id) + ' urgent alerts' : '')) + '"/>';
    }
    const svg = '<div class="map"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Map of live clusters with live visit counts">' + roads + next + live + labels + hits + '</svg></div>';
    const table = '<table class="tbl compact"><thead><tr><th>Cluster</th><th class="num">Live</th><th class="num">Next 3h</th><th class="num">Waiting</th><th class="num">Free</th></tr></thead><tbody>' +
      rows.map((r) => '<tr><td>' + esc(GEO.name(r.a.id)) + (r.alerts ? ' ' + UI.pill(String(r.alerts), 'critical', { sm: true, icon: 'alert' }) : '') + '</td><td class="num">' + r.nLive + '</td><td class="num">' + r.nNext + '</td><td class="num">' + (r.nUn ? '<b>' + r.nUn + '</b>' : '0') + '</td><td class="num">' + r.free + '</td></tr>').join('') + '</tbody></table>';
    const legend = CH.legend([{ color: 'rgba(42,120,214,.35)', label: 'Live visits (bubble size)' }, { color: '#d03b3b', label: 'Urgent alerts' }, { color: '#e2dcd4', label: 'Next clusters' }]);
    return UI.card({ title: 'Clusters right now', sub: 'Waiting = needs a caregiver · Free = on shift with no visit in the next 3 hours', flush: true, body: '<div style="padding:0 12px">' + svg + '</div><div style="padding:0 16px 12px">' + legend + '</div>' + table });
  }

  function feedCard(s, now) {
    const items = E.feed(s, now, 40);
    const refAttr = (r) => {
      if (!r) return 'data-act="noop"';
      if (typeof r === 'string') return 'data-act="open-booking" data-id="' + r + '"';
      if (r.type === 'ticket') return 'data-act="open-ticket" data-id="' + r.id + '"';
      if (r.type === 'caregiver') return 'data-act="go" data-href="#/caregivers/' + r.id + '"';
      if (r.type === 'applicant') return 'data-act="open-applicant" data-id="' + r.id + '"';
      if (r.type === 'booking') return 'data-act="open-booking" data-id="' + r.id + '"';
      return 'data-act="noop"';
    };
    const body = items.length ? '<div class="feed" data-sk="feed">' + items.map((it) => '<button class="feed-i" ' + refAttr(it.ref) + '><span class="t">' + esc(U.fmtTime(it.t)) + '</span><span class="d ' + (it.tone || 'info') + '"></span><span><div class="x">' + esc(it.text) + '</div><div class="y">' + esc(it.sub || '') + '</div></span></button>').join('') + '</div>' : UI.empty('No activity yet today');
    return UI.card({ title: 'Live activity', sub: 'Everything that happened today, newest first', flush: true, body });
  }
})(typeof window !== 'undefined' ? window : globalThis);
