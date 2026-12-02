/* CareOps — SVG/HTML charts.
   Rules: thin marks (≤24px bars, 4px rounded data-end), 2px lines, hairline solid grid, selective direct labels,
   hover + keyboard tooltips (textContent only), every chart has a table twin. Palette validated with the dataviz script. */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, UI = SN.ui;
  const esc = U.esc;
  const CH = (SN.charts = { reg: new Map(), n: 0 });
  CH.SERIES = ['#2a78d6', '#eb6834', '#1baf7a'];
  CH.ORDINAL = ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'];
  CH.SEQ = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#256abf', '#184f95', '#0d366b'];
  CH.nextId = () => 'ch' + ++CH.n;

  function niceMax(max, ticks) {
    if (!(max > 0)) return { max: 1, step: 0.25 };
    const raw = max / ticks, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    return { max: Math.ceil(max / step - 1e-9) * step, step };
  }
  CH.niceMax = niceMax;
  const tick = (v) => (Math.abs(v) >= 10000 ? U.compact(v) : U.num(v));
  function colPath(x, y, w, h, r) {
    if (h <= 0.5) return '';
    r = Math.min(r, h, w / 2);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }

  // Vertical columns, one series (title names it — no legend box).
  CH.columns = function (o) {
    const W = o.width || 560, H = o.height || 210, padL = 40, padR = 12, padT = 22, padB = 28;
    const pw = W - padL - padR, ph = H - padT - padB;
    const vals = o.data.map((d) => d.value);
    const nm = niceMax(Math.max.apply(null, vals.concat([1])), 4);
    const band = pw / o.data.length, bw = Math.min(24, band * 0.62);
    const fmt = o.fmt || U.num;
    let grid = '', bars = '', labels = '', hits = '';
    for (let v = 0; v <= nm.max + 1e-9; v += nm.step) {
      const y = padT + ph - (v / nm.max) * ph;
      grid += '<line class="ch-grid" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y + '" y2="' + y + '"/><text class="ch-axis" x="' + (padL - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + esc((o.tickFmt || tick)(v)) + '</text>';
    }
    const iMax = vals.indexOf(Math.max.apply(null, vals)), last = vals.length - 1;
    o.data.forEach((d, i) => {
      const h = (d.value / nm.max) * ph, x = padL + i * band + (band - bw) / 2, y = padT + ph - h;
      bars += '<path class="ch-bar" d="' + colPath(x, y, bw, h, 4) + '" fill="' + (o.color || CH.SERIES[0]) + '"/>';
      if (i === last || i === iMax) labels += '<text class="ch-val" x="' + (x + bw / 2) + '" y="' + (y - 6) + '" text-anchor="middle">' + esc(fmt(d.value)) + '</text>';
      if (i % (o.every || 1) === 0 || i === last) labels += '<text class="ch-axis" x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.label) + '</text>';
      hits += '<rect class="ch-hit" x="' + (padL + i * band) + '" y="' + padT + '" width="' + band + '" height="' + ph + '" tabindex="0" data-tv="' + esc(fmt(d.value)) + '" data-tip="' + esc(d.tip || d.label) + '"' + (d.sub ? ' data-ts="' + esc(d.sub) + '"' : '') + '/>';
    });
    (o.notes || []).forEach((n) => {
      const x = padL + n.i * band + band / 2;
      labels += '<line class="ch-base" x1="' + x + '" x2="' + x + '" y1="' + (padT - 4) + '" y2="' + (padT + ph) + '"/><text class="ch-lbl" x="' + (x + 5) + '" y="' + (padT + 6) + '">' + esc(n.text) + '</text>';
    });
    const base = '<line class="ch-base" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + (padT + ph) + '" y2="' + (padT + ph) + '"/>';
    return '<div class="chart"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '') + '">' + grid + base + bars + labels + hits + '</svg></div>';
  };

  // Multi-series line chart with crosshair tooltip (hover + arrow keys).
  CH.line = function (o) {
    const id = o.id || CH.nextId();
    const n = o.labels.length;
    const W = o.width || 560, H = o.height || 230, padL = 46, padR = o.endLabels ? 118 : 14, padT = 16, padB = 28;
    const pw = W - padL - padR, ph = H - padT - padB;
    const fmt = o.fmt || U.num;
    const all = [];
    o.series.forEach((s) => s.values.forEach((v) => { if (v != null) all.push(v); }));
    if (o.ref) all.push(o.ref.value);
    const lo = o.yMin != null ? o.yMin : 0;
    let max, step;
    if (o.yMax != null) { max = o.yMax; step = o.yStep || (o.yMax - lo) / 4; }
    else { const nm = niceMax(Math.max.apply(null, all.concat([1])) - lo, 4); max = lo + nm.max; step = nm.step; }
    const x = (i) => padL + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
    const y = (v) => padT + ph - ((v - lo) / (max - lo)) * ph;
    let grid = '';
    for (let v = lo; v <= max + 1e-9; v += step) grid += '<line class="ch-grid" x1="' + padL + '" x2="' + (padL + pw) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="ch-axis" x="' + (padL - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc((o.tickFmt || fmt)(v)) + '</text>';
    let xl = '';
    const every = o.every || Math.max(1, Math.ceil(n / 8));
    o.labels.forEach((l, i) => { if (i % every === 0 || i === n - 1) xl += '<text class="ch-axis" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(l) + '</text>'; });
    let ref = '';
    if (o.ref) ref = '<line class="ch-base" x1="' + padL + '" x2="' + (padL + pw) + '" y1="' + y(o.ref.value) + '" y2="' + y(o.ref.value) + '"/><text class="ch-axis" x="' + (padL + pw - 4) + '" y="' + (y(o.ref.value) - 5) + '" text-anchor="end">' + esc(o.ref.label) + '</text>';
    let paths = '', ends = '';
    const endPts = [];
    o.series.forEach((s) => {
      let d = '', pen = false, lastI = -1;
      s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; lastI = i; });
      if (o.area && o.series.length === 1 && lastI > 0) {
        const first = s.values.findIndex((v) => v != null);
        paths += '<path d="' + d + 'L' + x(lastI).toFixed(1) + ',' + (padT + ph) + 'L' + x(first).toFixed(1) + ',' + (padT + ph) + 'Z" fill="' + s.color + '" fill-opacity="0.1" stroke="none"/>';
      }
      paths += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      if (lastI >= 0) endPts.push({ s, i: lastI, v: s.values[lastI], py: y(s.values[lastI]) });
    });
    endPts.forEach((p) => { ends += '<circle cx="' + x(p.i) + '" cy="' + p.py + '" r="4" fill="' + p.s.color + '" stroke="#fff" stroke-width="2"/>'; });
    if (o.endLabels) {
      const sorted = endPts.slice().sort((a, b) => a.py - b.py);
      let clash = false;
      for (let i = 1; i < sorted.length; i++) if (sorted[i].py - sorted[i - 1].py < 26) clash = true;
      if (!clash) endPts.forEach((p) => {
        ends += '<text class="ch-lbl" x="' + (x(p.i) + 9) + '" y="' + (p.py - 2) + '">' + esc(p.s.short || p.s.name) + '</text><text class="ch-val" x="' + (x(p.i) + 9) + '" y="' + (p.py + 12) + '">' + esc(fmt(p.v)) + '</text>';
      });
    }
    let marks = '';
    o.series.forEach((s, k) => { marks += '<circle data-m="' + k + '" r="4" fill="' + s.color + '" stroke="#fff" stroke-width="2" visibility="hidden" pointer-events="none"/>'; });
    const cross = '<line data-cross class="ch-cross" x1="0" x2="0" y1="' + padT + '" y2="' + (padT + ph) + '" visibility="hidden" pointer-events="none"/>';
    const hit = '<rect class="ch-hit ch-plot" data-ch="' + id + '" x="' + (padL - 6) + '" y="' + padT + '" width="' + (pw + 12) + '" height="' + ph + '" tabindex="0" aria-label="' + esc((o.label || 'Chart') + ' — use arrow keys to read values') + '"/>';
    const base = '<line class="ch-base" x1="' + padL + '" x2="' + (padL + pw) + '" y1="' + (padT + ph) + '" y2="' + (padT + ph) + '"/>';
    CH.reg.set(id, { W, x0: padL, pw, n, labels: o.tipLabels || o.labels, series: o.series, fmt, y, cur: n - 1 });
    return '<div class="chart"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || '') + '">' + grid + base + ref + paths + cross + ends + marks + xl + hit + '</svg></div>';
  };
  function showAt(svg, reg, i, cx, cy) {
    reg.cur = i;
    const xp = reg.x0 + (reg.n === 1 ? reg.pw / 2 : (i / (reg.n - 1)) * reg.pw);
    const c = svg.querySelector('[data-cross]');
    c.setAttribute('x1', xp); c.setAttribute('x2', xp); c.setAttribute('visibility', 'visible');
    reg.series.forEach((s, k) => {
      const m = svg.querySelector('[data-m="' + k + '"]');
      const v = s.values[i];
      if (v == null) { m.setAttribute('visibility', 'hidden'); return; }
      m.setAttribute('cx', xp); m.setAttribute('cy', reg.y(v)); m.setAttribute('visibility', 'visible');
    });
    UI.tipShow({ label: reg.labels[i], rows: reg.series.map((s) => ({ name: s.name, color: s.color, value: s.values[i] == null ? '—' : reg.fmt(s.values[i]) })) }, cx, cy);
  }
  function hideAt(svg) {
    if (!svg) return;
    svg.querySelectorAll('[data-m],[data-cross]').forEach((el) => el.setAttribute('visibility', 'hidden'));
    UI.tipHide();
  }
  document.addEventListener('pointermove', (e) => {
    const p = e.target.closest && e.target.closest('.ch-plot');
    if (!p) return;
    const reg = CH.reg.get(p.dataset.ch);
    if (!reg) return;
    const svg = p.ownerSVGElement, r = svg.getBoundingClientRect();
    const sx = (e.clientX - r.left) * (reg.W / r.width);
    const i = Math.max(0, Math.min(reg.n - 1, Math.round(((sx - reg.x0) / reg.pw) * (reg.n - 1))));
    showAt(svg, reg, i, e.clientX, e.clientY);
  });
  document.addEventListener('pointerout', (e) => {
    const p = e.target.closest && e.target.closest('.ch-plot');
    if (p && document.activeElement !== p) hideAt(p.ownerSVGElement);
  });
  function focusShow(p) {
    const reg = CH.reg.get(p.dataset.ch);
    if (!reg) return;
    const r = p.getBoundingClientRect();
    showAt(p.ownerSVGElement, reg, reg.cur, r.left + r.width * (reg.n > 1 ? reg.cur / (reg.n - 1) : 0.5), r.top + 20);
  }
  document.addEventListener('focusin', (e) => { if (e.target.classList && e.target.classList.contains('ch-plot')) focusShow(e.target); });
  document.addEventListener('focusout', (e) => { if (e.target.classList && e.target.classList.contains('ch-plot')) hideAt(e.target.ownerSVGElement); });
  document.addEventListener('keydown', (e) => {
    const p = e.target;
    if (!(p.classList && p.classList.contains('ch-plot'))) return;
    const reg = CH.reg.get(p.dataset.ch);
    if (!reg) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      reg.cur = Math.max(0, Math.min(reg.n - 1, reg.cur + (e.key === 'ArrowLeft' ? -1 : 1)));
      focusShow(p);
    }
  });

  // Ranked horizontal bars (HTML). Rows may carry their own colour (ordinal ramps).
  CH.hbars = function (o) {
    const max = o.max || Math.max.apply(null, o.rows.map((r) => r.value).concat([1]));
    const fmt = o.fmt || U.num;
    return '<div class="hbars">' + o.rows.map((r) => {
      const w = Math.max(0.5, (r.value / max) * 100);
      return '<div class="hb" tabindex="0" data-tv="' + esc(fmt(r.value)) + '" data-tip="' + esc(r.label) + '"' + (r.sub ? ' data-ts="' + esc(r.sub) + '"' : '') + '>' +
        '<div class="hb-l">' + esc(r.label) + '</div><div class="hb-t"><div class="hb-f" style="width:' + w.toFixed(1) + '%;background:' + (r.color || o.color || CH.SERIES[0]) + '"></div></div>' +
        '<div class="hb-v">' + esc(fmt(r.value)) + (r.note ? ' <span>' + esc(r.note) + '</span>' : '') + '</div></div>';
    }).join('') + '</div>';
  };

  // Stat-tile sparkline: de-emphasis line, current point in the accent.
  CH.spark = function (vals, o) {
    o = o || {};
    if (!vals.length) return '';
    const W = o.width || 150, H = o.height || 30, pad = 5;
    const max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
    const x = (i) => pad + (vals.length === 1 ? 0 : (i / (vals.length - 1)) * (W - 2 * pad));
    const y = (v) => pad + (H - 2 * pad) * (1 - (v - min) / Math.max(1, max - min));
    const d = vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
    const li = vals.length - 1, step = (W - 2 * pad) / Math.max(1, vals.length - 1);
    let hits = '';
    vals.forEach((v, i) => { hits += '<rect x="' + (x(i) - step / 2) + '" y="0" width="' + step + '" height="' + H + '" fill="transparent" data-tv="' + esc((o.fmt || U.num)(v)) + '" data-tip="' + esc(o.labels ? o.labels[i] : '') + '"/>'; });
    return '<svg class="spark" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'trend') + '"><path d="' + d + '" fill="none" stroke="#b5afa6" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + x(li) + '" cy="' + y(vals[li]) + '" r="4" fill="' + CH.SERIES[0] + '" stroke="#fff" stroke-width="2"/>' + hits + '</svg>';
  };

  // Sequential heatmap (one hue, light → dark) with a scale legend.
  CH.heat = function (o) {
    const max = Math.max.apply(null, o.rows.flatMap((r) => r.values).concat([1]));
    const cols = o.cols.length;
    const color = (v) => (v <= 0 ? '#f2f0ec' : CH.SEQ[Math.min(CH.SEQ.length - 1, Math.floor((v / max) * CH.SEQ.length))]);
    let html = '<div class="heat" style="grid-template-columns:' + (o.labelW || 44) + 'px repeat(' + cols + ', minmax(0,1fr))"><div></div>';
    o.cols.forEach((c, i) => { html += '<div class="heat-h">' + (i % (o.every || 1) === 0 ? esc(c) : '') + '</div>'; });
    o.rows.forEach((r) => {
      html += '<div class="heat-r">' + esc(r.label) + '</div>';
      r.values.forEach((v, i) => { html += '<div class="heat-c" tabindex="0" style="background:' + color(v) + '" data-tv="' + esc((o.fmt || U.num)(v)) + '" data-tip="' + esc(r.label + ' · ' + o.cols[i]) + '"></div>'; });
    });
    html += '</div><div class="scale" style="margin-top:10px"><span>' + esc(o.lowLabel || 'Fewer') + '</span><span class="scale-bar">' + CH.SEQ.map((c) => '<i style="background:' + c + '"></i>').join('') + '</span><span>' + esc(o.highLabel || 'More') + '</span></div>';
    return html;
  };

  CH.legend = (items) => '<div class="legend-row">' + items.map((it) => '<span class="lg-i"><span class="' + (it.line ? 'lg-line' : 'lg-sw') + '" style="background:' + it.color + '"></span>' + esc(it.label) + '</span>').join('') + '</div>';
  CH.table = (heads, rows, numCols) => '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + heads.map((h, i) => '<th class="' + (numCols && numCols.includes(i) ? 'num' : '') + '">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map((r) => '<tr>' + r.map((c, i) => '<td class="' + (numCols && numCols.includes(i) ? 'num' : '') + '">' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  CH.card = function (o) {
    const tableOn = !!UI.st.tables[o.id];
    const tools = '<div class="chart-tools">' + (o.tools || '') + '<button class="btn xs ghost" data-act="chart-table" data-id="' + o.id + '" aria-pressed="' + tableOn + '">' + UI.icon(tableOn ? 'chart' : 'table', 14) + (tableOn ? 'Chart' : 'Table') + '</button></div>';
    const body = (o.legend && !tableOn ? o.legend + '<div style="height:10px"></div>' : '') + (tableOn ? o.table : o.chart) + (o.foot || '');
    return UI.card({ title: o.title, sub: o.sub, tools, body, cls: o.cls });
  };
})(typeof window !== 'undefined' ? window : globalThis);
