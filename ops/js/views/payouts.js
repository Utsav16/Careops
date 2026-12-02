/* CareOps — Weekly caregiver payouts */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { DAY } = U;

  UI.views.payouts = {
    title: 'Payouts',
    sub: 'Weekly caregiver pay: hours, travel allowance and 5★ bonuses, paid by UPI',
    render(params, now) {
      const s = UI.S(), S = s.settings;
      const f = UI.f('payouts', { week: -1 });
      const ws = U.weekStart(now) + f.week * 7 * DAY;
      const rows = E.payoutRows(s, ws);
      const total = U.sum(rows, (r) => r.total), revenue = U.sum(rows, (r) => r.revenue);
      const current = f.week === 0;
      const unpaid = rows.filter((r) => !r.paid);
      const label = (current ? 'This week' : f.week === -1 ? 'Last week' : U.fmtDateShort(ws)) + ' · ' + U.fmtDateShort(ws) + ' – ' + U.fmtDateShort(ws + 6 * DAY);
      const nav = '<div class="filters"><button class="btn sm" data-act="set" data-k="payouts.week" data-v="' + (f.week - 1) + '" aria-label="Previous week">' + UI.icon('chevL', 14) + '</button><span class="strong" style="min-width:230px;text-align:center">' + esc(label) + '</span>' +
        '<button class="btn sm" data-act="set" data-k="payouts.week" data-v="' + (f.week + 1) + '" aria-label="Next week"' + (current ? ' disabled' : '') + '>' + UI.icon('chevR', 14) + '</button><span class="spacer"></span>' +
        '<button class="btn" data-act="payout-csv" data-ws="' + ws + '">' + UI.icon('download', 14) + 'Export CSV</button>' +
        '<button class="btn primary" data-act="payout-all" data-ws="' + ws + '"' + (unpaid.length && !current ? '' : ' disabled') + '>Mark ' + unpaid.length + ' as paid</button></div>';
      const tiles = '<div class="kpis k5">' + [
        UI.kpi({ label: 'Total payout', value: U.inrCompact(total), sub: U.plural(rows.length, 'caregiver') }),
        UI.kpi({ label: 'Visits', value: U.num(U.sum(rows, (r) => r.visits)), sub: U.num(U.sum(rows, (r) => r.hours)) + ' hours of care' }),
        UI.kpi({ label: 'Average per caregiver', value: rows.length ? U.inr(total / rows.length) : '—', sub: 'This week' }),
        UI.kpi({ label: 'Revenue from these visits', value: U.inrCompact(revenue), sub: 'Billed to parents' }),
        UI.kpi({ label: 'Gross margin', value: revenue ? U.pct(1 - total / revenue) : '—', sub: 'Before ops and marketing costs' }),
      ].join('') + '</div>';
      const note = current ? '<div class="callout info mb">' + UI.icon('info', 18) + '<div>This week is still running. Payouts are released every Tuesday for the previous Monday–Sunday.</div></div>' : '';
      const body = rows.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Caregiver</th><th>Cluster</th><th class="num">Visits</th><th class="num">Hours</th><th class="num">Hourly pay</th><th class="num">Travel</th><th class="num">5★ bonus</th><th class="num">Total</th><th>Status</th><th></th></tr></thead><tbody>' +
        rows.map((r) => {
          const c = E.cg(s, r.cgId);
          return '<tr><td><div class="who">' + UI.avatar(c, 'sm') + '<a href="#/caregivers/' + c.id + '" class="who-t" style="color:inherit">' + esc(c.name) + '</a></div></td><td>' + esc(GEO.short(c.area)) + '</td><td class="num">' + r.visits + '</td><td class="num">' + r.hours + '</td><td class="num">' + U.inr(r.base) + '</td><td class="num">' + U.inr(r.travel) + '</td><td class="num">' + (r.bonus ? U.inr(r.bonus) : '—') + '</td><td class="num strong">' + U.inr(r.total) + '</td>' +
            '<td>' + (r.paid ? UI.pill('Paid ' + U.fmtDateShort(r.paidAt), 'good', { sm: true, icon: 'check' }) : current ? UI.pill('Accruing', 'muted', { sm: true }) : UI.pill('Due', 'warning', { sm: true })) + '</td><td class="tight">' + (!r.paid && !current ? '<button class="btn xs" data-act="payout-one" data-ws="' + ws + '" data-cg="' + r.cgId + '">Mark paid</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : UI.empty('No completed visits in this week');
      return nav + note + tiles + UI.card({ flush: true, body, foot: '<span class="muted small">Pay = ' + U.inr(S.payoutPerHour) + ' per hour + ' + U.inr(S.travelAllowance) + ' travel per visit + ' + U.inr(S.fiveStarBonus) + ' for every 5★ rating. Change the rates in Settings.</span>' });
    },
  };
  UI.act({
    'payout-one'(el) { UI.result(A.markPaid([el.dataset.cg], Number(el.dataset.ws)), 'Marked as paid'); },
    'payout-all'(el) {
      const ws = Number(el.dataset.ws);
      const rows = E.payoutRows(UI.S(), ws).filter((r) => !r.paid);
      UI.confirm('Mark ' + U.plural(rows.length, 'caregiver') + ' as paid?', 'Total ' + U.inr(U.sum(rows, (r) => r.total)) + '. CareOps records the payout and shows it in each caregiver’s app; send the money itself from your bank or UPI app.', 'Mark as paid', () => UI.result(A.markPaid(rows.map((r) => r.cgId), ws), 'Marked as paid'));
    },
    'payout-csv'(el) {
      const s = UI.S(), ws = Number(el.dataset.ws);
      const rows = E.payoutRows(s, ws);
      const csv = U.toCSV([['Week starting', 'Caregiver', 'Cluster', 'Visits', 'Hours', 'Hourly pay', 'Travel', '5-star bonus', 'Total', 'Status']].concat(rows.map((r) => { const c = E.cg(s, r.cgId); return [U.dayKey(ws), c.name, GEO.name(c.area), r.visits, r.hours, r.base, r.travel, r.bonus, r.total, r.paid ? 'Paid' : 'Due']; })));
      U.download('careops-payouts-' + U.dayKey(ws) + '.csv', csv, 'text/csv');
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
