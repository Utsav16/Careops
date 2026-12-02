/* CareOps — Dispatch board */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { MIN } = U;

  const COLS = [
    { key: 'unassigned', title: 'Needs caregiver', dot: 'var(--warning)', match: (b) => b.status === 'unassigned' },
    { key: 'assigned', title: 'Assigned', dot: 'var(--info)', match: (b) => b.status === 'assigned' },
    { key: 'en_route', title: 'On the way', dot: 'var(--violet)', match: (b) => b.status === 'en_route' },
    { key: 'live', title: 'Live', dot: 'var(--good)', match: (b) => b.status === 'checked_in' },
    { key: 'done', title: 'Done', dot: '#b7aea4', match: (b) => b.status === 'completed' || b.status === 'cancelled' },
  ];
  const PRIORITY = { backup: 0, missed: 1, late: 1, unassigned_soon: 2, at_risk: 3, overrun: 4 };

  UI.views.dispatch = {
    title: 'Dispatch',
    sub: 'Continuity first, then distance, rating and fair workload',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('dispatch', { day: 0, area: 'all', view: 'board', q: '' });
      const t0 = U.startOfDay(now);
      const dayTs = U.addDays(t0, f.day);
      let list = E.dayList(s, dayTs).slice();
      if (f.area !== 'all') list = list.filter((b) => b.area === f.area);
      if (f.q) {
        const q = f.q.toLowerCase();
        list = list.filter((b) => {
          const fam = E.family(s, b.familyId), cg = b.cgId && E.cg(s, b.cgId);
          return b.id.toLowerCase().includes(q) || (fam && (fam.name.toLowerCase().includes(q) || fam.society.toLowerCase().includes(q) || fam.children.some((c) => c.name.toLowerCase().includes(q)))) || (cg && cg.name.toLowerCase().includes(q));
        });
      }
      const dayTabs = [0, 1, 2, 3].map((i) => {
        const d = U.addDays(t0, i);
        const n = E.dayList(s, d).filter((b) => b.status === 'unassigned' && (f.area === 'all' || b.area === f.area)).length;
        return { v: i, label: U.fmtDay(d, now), n: n || null };
      });
      const waiting = s.bookings.filter((b) => b.status === 'unassigned' && b.start > now - 30 * MIN && b.start < U.addDays(t0, 3)).length;
      const filters = '<div class="filters">' + UI.seg('dispatch.day', f.day, dayTabs) +
        '<select class="sm" style="width:170px" data-bind="dispatch.area" aria-label="Cluster">' + UI.areaOptions(f.area, true) + '</select>' +
        '<input type="search" class="sm search-inline" id="b-dispatch-q" data-bind="dispatch.q" value="' + esc(f.q) + '" placeholder="Filter by family, caregiver, ID" aria-label="Filter bookings">' +
        '<span class="spacer"></span>' + UI.seg('dispatch.view', f.view, [{ v: 'board', label: 'Board' }, { v: 'list', label: 'List' }]) +
        '<button class="btn" data-act="auto-assign" ' + (waiting ? '' : 'disabled') + '>' + UI.icon('zap', 15) + 'Auto-assign' + (waiting ? ' ' + waiting : '') + '</button></div>';
      return filters + (f.view === 'list' ? table(s, list, now) : board(s, list, now));
    },
  };

  function sortCol(s, key, items, now) {
    const pri = (b) => { const L = E.live(s, b, now); return PRIORITY[L.key] != null ? PRIORITY[L.key] : 9; };
    if (key === 'done') return items.sort((a, b) => (b.completedAt || b.cancelledAt || b.end) - (a.completedAt || a.cancelledAt || a.end));
    return items.sort((a, b) => pri(a) - pri(b) || a.start - b.start);
  }
  function board(s, list, now) {
    const st = UI.st.open;
    return '<div class="board">' + COLS.map((c) => {
      let items = sortCol(s, c.key, list.filter(c.match), now);
      const total = items.length;
      const collapsed = c.key === 'done' && !st['done-col'] && items.length > 6;
      if (collapsed) items = items.slice(0, 6);
      return '<div class="bcol"><div class="bcol-h"><span class="dot" style="background:' + c.dot + '"></span>' + c.title + '<span class="n">' + total + '</span></div>' +
        '<div class="bcol-list" data-sk="col-' + c.key + '">' + (items.length ? items.map((b) => card(s, b, now)).join('') : '<div class="empty small">Nothing here</div>') +
        (collapsed ? '<button class="btn sm ghost block" data-act="toggle" data-k="done-col">Show all ' + total + '</button>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  function card(s, b, now) {
    const fam = E.family(s, b.familyId), cg = b.cgId && E.cg(s, b.cgId), L = E.live(s, b, now);
    const flag = L.tone === 'critical' ? 'flag-critical' : L.tone === 'serious' ? 'flag-serious' : L.key === 'unassigned' ? 'flag-warning' : '';
    let foot = '';
    if (cg) foot = '<div class="bc-foot"><span class="bc-cg">' + UI.avatar(cg, 'sm') + '<span class="ellipsis">' + esc(U.shortName(cg.name)) + '</span></span></div>';
    else if (b.status === 'unassigned') {
      const list = E.suggest(s, b, { now });
      const best = list.find((x) => x.ok);
      foot = best ? '<div class="bc-best">Best match: <b>' + esc(U.shortName(best.cg.name)) + '</b> · ' + esc(best.reasons[0][0]) + '</div>'
        : '<div class="bc-best">No one free · ' + esc(E.whyNoMatch(list).split(',')[0] || 'check shifts') + '</div>';
    }
    return '<button class="bcard ' + flag + (L.key === 'completed' || L.key === 'cancelled' ? ' done' : '') + '" data-act="open-booking" data-id="' + b.id + '">' +
      '<div class="bc-top"><span class="bc-time">' + esc(UI.range(b.start, b.end)) + '</span><span class="pill sm">' + b.hours + 'h</span>' + (b.urgent ? UI.pill('Same-day', 'warning', { sm: true }) : '') + UI.careTag(b) + '</div>' +
      '<div class="bc-fam">' + esc(U.shortName(fam.name)) + ' <span>· ' + esc(E.childLabel(s, b)) + '</span></div>' +
      '<div class="bc-meta">' + UI.icon('pin', 12) + esc(GEO.name(b.area) + ' · ' + fam.society) + '</div>' + foot +
      '<div class="bc-status">' + UI.statusPill(L, true) + '</div></button>';
  }
  function table(s, list, now) {
    list = list.slice().sort((a, b) => a.start - b.start);
    if (!list.length) return UI.card({ body: UI.empty('No bookings for this day and filter') });
    const rows = list.map((b) => {
      const fam = E.family(s, b.familyId), cg = b.cgId && E.cg(s, b.cgId), L = E.live(s, b, now);
      return '<tr class="click" data-act="open-booking" data-id="' + b.id + '"><td class="nowrap num strong">' + esc(UI.range(b.start, b.end)) + '</td><td class="muted nowrap">' + b.id + '</td>' +
        '<td><div class="who-t">' + esc(U.shortName(fam.name)) + '</div><div class="who-s">' + esc(E.childLabel(s, b)) + '</div></td><td>' + esc(GEO.name(b.area)) + '</td><td>' + esc(E.CARE[b.careType].label) + '</td>' +
        '<td>' + (cg ? '<span class="who">' + UI.avatar(cg, 'sm') + esc(U.shortName(cg.name)) + '</span>' : '<span class="muted">—</span>') + '</td><td>' + UI.statusPill(L, true) + '</td><td class="num">' + U.inr(b.price) + '</td></tr>';
    }).join('');
    return UI.card({ flush: true, body: '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Time</th><th>ID</th><th>Family</th><th>Cluster</th><th>Care</th><th>Caregiver</th><th>Status</th><th class="num">Price</th></tr></thead><tbody>' + rows + '</tbody></table></div>' });
  }

  // ---------- auto-assign preview ----------
  UI.overlays.autoassign = {
    type: 'modal',
    render(p) {
      const s = UI.S(), now = UI.now();
      const res = E.planAutoAssign(s, now, p.ids);
      if (!res.plan.length && !res.failed.length) return UI.modal('Auto-assign', UI.empty('Nothing is waiting for a caregiver right now.', 'check'), '<button class="btn" data-act="close">Close</button>');
      const rows = res.plan.map((x) => {
        const fam = E.family(s, x.b.familyId);
        return '<div class="cand"><div class="cand-main"><div class="strong">' + esc(UI.when(x.b, now)) + ' · ' + esc(U.shortName(fam.name)) + '</div><div class="small muted">' + esc(GEO.name(x.b.area) + ' · ' + E.CARE[x.b.careType].label + ' · ' + x.b.hours + 'h') + '</div></div>' +
          '<div class="cand-side" style="align-items:flex-start;width:250px"><span class="row">' + UI.avatar(x.cg, 'sm') + '<b>' + esc(U.shortName(x.cg.name)) + '</b><span class="muted small" data-tip="Match score" data-tv="' + x.score + ' points" data-ts="' + esc(UI.scoreTip(x)) + '">' + U.plural(x.score, 'point') + '</span></span><div class="cand-reasons" style="margin-top:0">' + x.reasons.slice(0, 2).map((r) => '<span class="reason ' + r[1] + '">' + esc(r[0]) + '</span>').join('') + '</div></div></div>';
      }).join('');
      const fails = res.failed.map((x) => '<div class="cand"><span class="alert-ic" style="background:var(--critical-soft);color:var(--critical)">' + UI.icon('alert', 15) + '</span><div class="cand-main"><div class="strong">' + esc(UI.when(x.b, now)) + ' · ' + UI.famShort(x.b.familyId) + '</div><div class="small muted">No one available: ' + esc(x.reason) + '</div></div><button class="btn sm" data-act="open-booking" data-id="' + x.b.id + '" data-stack="1">Open</button></div>').join('');
      const body = '<p class="ink2">Hardest-to-fill requests are matched first (newborns, backups), so scarce caregivers go where only they can help. Each match passes shift, skills, travel and 15-minute buffer checks.</p>' +
        (rows ? '<div class="cands">' + rows + '</div>' : '') + (fails ? '<div class="sec-t" style="margin:6px 0 0">Needs a human decision</div><div class="cands">' + fails + '</div>' : '');
      return UI.modal(UI.icon('zap', 16) + ' Auto-assign ' + U.plural(res.plan.length, 'booking'), body,
        '<button class="btn ghost" data-act="close">Cancel</button><button class="btn primary" data-act="auto-assign-go" ' + (res.plan.length ? '' : 'disabled') + '>Assign ' + res.plan.length + '</button>', { wide: true, label: 'Auto-assign' });
    },
  };
  UI.act({
    'auto-assign'(el) { UI.open('autoassign', { ids: el.dataset.ids ? el.dataset.ids.split(',') : null }, { stack: !!UI.st.overlay }); },
    'auto-assign-go'() {
      const p = UI.st.overlay && UI.st.overlay.props;
      const res = A.autoAssign(p && p.ids);
      UI.close();
      UI.toast('Assigned ' + U.plural(res.plan.length, 'booking') + (res.failed.length ? ' · ' + res.failed.length + ' still need a decision' : ' · every request matched'));
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
