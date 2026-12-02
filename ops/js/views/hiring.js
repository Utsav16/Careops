/* CareOps — Hiring pipeline */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui, CH = SN.charts;
  const esc = U.esc, A = Store.actions;
  const { DAY } = U;

  UI.views.hiring = {
    title: 'Hiring pipeline',
    sub: 'Bookings grow exponentially, onboarding grows linearly. Make every step of the funnel visible.',
    render(params, now) {
      const s = UI.S();
      const fn = E.funnel(s, now, 60);
      const tiles = '<div class="kpis k5">' + [
        UI.kpi({ label: 'Applied, last 30 days', value: U.num(fn.recent30.applied), sub: 'Field drives, referrals, portals, NGOs' }),
        UI.kpi({ label: 'Activated, last 30 days', value: U.num(fn.recent30.activated), sub: 'Police verified and 48h trained' }),
        UI.kpi({ label: 'Pass rate', value: U.pct(fn.passRate, 1), sub: 'Of applicants with a final outcome' }),
        UI.kpi({ label: 'Days to activate', value: fn.avgDays ? fn.avgDays.toFixed(0) : '—', sub: 'Average, application → first visit' }),
        UI.kpi({ label: 'In training now', value: U.num(fn.inTraining), sub: 'Ready to activate soon' }),
      ].join('') + '</div>';
      const funnelRows = fn.bars.map((b, i) => ({ label: b.label, value: b.n, color: CH.ORDINAL[i], note: i ? U.pct(b.n / Math.max(1, fn.bars[0].n)) : '', sub: i ? U.pct(b.n / Math.max(1, fn.bars[i - 1].n)) + ' of the previous step' : 'Everyone who applied in the last 60 days' }));
      const funnel = CH.card({
        id: 'funnel', title: 'Where applicants drop out', sub: 'Applicants from the last 60 days · ' + fn.open + ' still in progress',
        chart: CH.hbars({ rows: funnelRows }) + '<p class="muted small" style="margin-top:12px">Only about 1 in ' + Math.round(1 / Math.max(0.01, fn.passRate || 0.08)) + ' applicants make it through. That bar is the moat; the job is to raise the top of the funnel, not lower the standard.</p>',
        table: CH.table(['Step', 'Applicants', 'Share of applied'], fn.bars.map((b) => [b.label, U.num(b.n), U.pct(b.n / Math.max(1, fn.bars[0].n))]), [1, 2]),
      });
      const reasons = CH.card({
        id: 'reasons', title: 'Why they don’t make it', sub: 'Rejected or withdrew, last 60 days',
        chart: fn.reasons.length ? CH.hbars({ rows: fn.reasons.slice(0, 9).map(([label, n]) => ({ label, value: n })) }) : UI.empty('No rejections yet'),
        table: CH.table(['Reason', 'Applicants'], fn.reasons.map(([l, n]) => [l, U.num(n)]), [1]),
      });
      const src = fn.sources.filter((x) => x.applied);
      const best = src.filter((x) => x.rate != null && x.decided >= 5).sort((a, b) => b.rate - a.rate)[0];
      const portal = src.find((x) => x.source === 'Job portal');
      let insight = '';
      if (best && portal && portal.rate != null && best.source !== 'Job portal') {
        const head = portal.rate > 0 ? esc(best.source) + 's convert ' + (best.rate / portal.rate).toFixed(1) + '× better than job portals</b> (' + U.pct(best.rate) + ' vs ' + U.pct(portal.rate) + ').' : esc(best.source) + 's convert at ' + U.pct(best.rate) + '; job portals produced no hires</b> from ' + portal.applied + ' applicants.';
        insight = '<div class="callout" style="margin:0 16px 14px">' + UI.icon('info', 18) + '<div><b>' + head + ' A ₹1,000 bonus for the caregiver who refers costs far less than screening ' + (portal.rate > 0 ? Math.round(1 / portal.rate) : 'dozens of') + ' portal applicants per hire.</div></div>';
      }
      const sourceTable = '<table class="tbl"><thead><tr><th>Source</th><th class="num">Applied</th><th class="num">Activated</th><th class="num">Pass rate</th></tr></thead><tbody>' + src.map((x) => '<tr><td>' + esc(x.source) + '</td><td class="num">' + x.applied + '</td><td class="num">' + x.activated + '</td><td class="num">' + (x.rate == null ? '—' : U.pct(x.rate)) + '</td></tr>').join('') + '</tbody></table>';
      return tiles + '<div class="g-2 mb">' + funnel + reasons + '</div>' + '<div class="g-12 mb">' + UI.card({ title: 'Source quality', sub: 'Pass rate among applicants with a final outcome', flush: true, body: insight + sourceTable }) + boardCard(s, now) + '</div>';
    },
  };

  function boardCard(s, now) {
    const cols = E.STAGES.map((st) => {
      let list = s.applicants.filter((a) => a.stage === st.key);
      if (st.key === 'active') list = list.filter((a) => a.activatedAt > now - 21 * DAY);
      list.sort((a, b) => a.stageAt - b.stageAt);
      const cards = list.slice(0, 14).map((a) => {
        const days = (now - a.stageAt) / DAY;
        const overdue = st.slaDays && days > st.slaDays;
        const hrs = E.trainingHours(a);
        return '<button class="acard' + (overdue ? ' overdue' : '') + '" data-act="open-applicant" data-id="' + a.id + '"><div class="nm">' + esc(a.name) + '</div><div class="mt">' + esc(GEO.short(a.area) + ' · ' + a.source) + '</div>' +
          (st.key === 'training' ? '<div class="progress brand" style="margin-top:6px" title="' + hrs + ' of 48 hours"><i style="width:' + (hrs / 48) * 100 + '%"></i></div><div class="mt">' + hrs + ' / 48 hours</div>' : '<div class="mt">' + (st.key === 'active' ? 'Live since ' + U.fmtDateShort(a.activatedAt) : (days < 1 ? 'Today' : Math.floor(days) + 'd in step') + (overdue ? ' · overdue' : '')) + '</div>') + '</button>';
      }).join('');
      return '<div class="bcol" style="max-height:none"><div class="bcol-h">' + esc(st.col) + '<span class="n">' + list.length + '</span></div><div class="bcol-list" style="max-height:440px">' + (cards || '<div class="empty small">Empty</div>') + (list.length > 14 ? '<div class="muted small" style="padding:4px 6px">+' + (list.length - 14) + ' more</div>' : '') + '</div></div>';
    }).join('');
    return UI.card({ title: 'Pipeline board', sub: 'Orange edge = sitting in a step longer than its target', tools: '<button class="btn sm primary" data-act="add-applicant">' + UI.icon('plus', 14) + 'Add applicant</button>', body: '<div class="hboard">' + cols + '</div>' });
  }

  UI.overlays.applicant = {
    type: 'modal',
    render(p) {
      const s = UI.S(), now = UI.now(), a = E.applicant(s, p.id);
      if (!a) return null;
      const st = E.STAGES[E.STAGE_INDEX[a.stage]];
      const stageLabel = a.stage === 'rejected' ? 'Rejected' : a.stage === 'withdrawn' ? 'Withdrew' : st.label;
      const tone = a.stage === 'active' ? 'good' : a.stage === 'rejected' || a.stage === 'withdrawn' ? 'muted' : 'info';
      const info = '<dl class="kv"><dt>Stage</dt><dd>' + UI.pill(stageLabel, tone) + (a.reason ? ' <span class="ink2">' + esc(a.reason) + '</span>' : '') + '</dd><dt>Applied</dt><dd>' + esc(U.fmtDate(a.appliedAt)) + ' via ' + esc(a.source) + '</dd><dt>Lives in</dt><dd>' + esc(GEO.name(a.area)) + '</dd>' +
        '<dt>Phone</dt><dd>' + esc(U.maskPhone(a.phone)) + '</dd><dt>Languages</dt><dd>' + esc(a.languages.join(', ')) + '</dd><dt>Experience</dt><dd>' + a.experienceYears + ' years · age ' + a.age + '</dd>' +
        (a.test ? '<dt>Skills test</dt><dd>' + (a.test.pass ? UI.pill('Passed', 'good', { sm: true }) : UI.pill('Failed', 'critical', { sm: true, icon: 'x' })) + ' <span class="muted small">' + esc(E.SKILLS_TEST.filter((q) => !a.test.answers[q.key]).map((q) => 'missed: ' + q.key).join(', ')) + '</span></dd>' : '') + '</dl>';
      const hist = '<div class="timeline">' + a.history.map((h) => { const x = E.STAGES[E.STAGE_INDEX[h.stage]]; return '<div class="tl-i ops"><span class="t">' + esc(U.fmtDateShort(h.at)) + '</span><span class="d"></span><span class="x">' + esc(x ? (h.stage === 'screen' ? 'Applied' : 'Moved to ' + x.label) : h.stage === 'rejected' ? 'Rejected · ' + a.reason : 'Withdrew · ' + a.reason) + '</span></div>'; }).join('') + '</div>';
      let actions = '';
      const rej = (stage) => '<div class="row wrap"><select class="sm" style="width:auto" id="ap-rej">' + E.REJECT_REASONS[stage].map((r) => '<option>' + esc(r) + '</option>').join('') + '</select><button class="btn sm danger" data-act="ap-reject" data-id="' + a.id + '">Mark as not progressing</button></div>';
      if (a.stage === 'screen') actions = '<div class="row wrap"><button class="btn primary" data-act="ap-advance" data-id="' + a.id + '">' + UI.icon('check', 14) + 'Passed phone screen</button></div>' + rej('screen');
      else if (a.stage === 'id') actions = '<div class="row wrap"><button class="btn primary" data-act="ap-advance" data-id="' + a.id + '">' + UI.icon('shield', 14) + 'ID & documents verified</button></div>' + rej('id');
      else if (a.stage === 'skills') actions = '<div class="row wrap"><button class="btn primary" data-act="ap-test" data-id="' + a.id + '">' + UI.icon('book', 14) + 'Run the baby-care skills test</button></div>';
      else if (a.stage === 'police') actions = '<div class="row wrap"><button class="btn primary" data-act="ap-advance" data-id="' + a.id + '">' + UI.icon('shield', 14) + 'Police verification cleared · start training</button></div>' + rej('police');
      else if (a.stage === 'training') {
        const hrs = E.trainingHours(a);
        actions = '<div class="modlist">' + E.MODULES.map((m) => '<label><input type="checkbox" data-change="ap-module" data-id="' + a.id + '" data-m="' + m.key + '"' + (a.modules[m.key] ? ' checked' : '') + '><span class="grow">' + esc(m.label) + '</span><span class="muted small">' + m.hours + 'h</span></label>').join('') + '</div>' +
          '<div class="row"><div class="progress brand grow"><i style="width:' + (hrs / 48) * 100 + '%"></i></div><b>' + hrs + ' / 48h</b></div>' +
          '<div class="row wrap"><label class="small muted" for="ap-area">Home cluster</label><select id="ap-area" class="sm" style="width:auto">' + UI.areaOptions(E.area(s, a.area) && E.area(s, a.area).status === 'live' ? a.area : 'hsr') + '</select><button class="btn primary" data-act="ap-activate" data-id="' + a.id + '"' + (hrs < 48 ? ' disabled title="Finish all 48 hours first"' : '') + '>' + UI.icon('zap', 14) + 'Activate as caregiver</button></div>' + rej('training');
      } else if (a.stage === 'active') actions = '<a class="btn" href="#/caregivers/' + a.caregiverId + '">Open caregiver profile ' + UI.icon('chevR', 14) + '</a>';
      return UI.modal(esc(a.name), info + '<div><div class="sec-t">Next step</div><div class="stack tight">' + (actions || '<span class="muted">No further steps.</span>') + '</div></div><div><div class="sec-t">History</div>' + hist + '</div>', '', { wide: false, sub: a.id, label: a.name });
    },
  };
  UI.overlays.skillsTest = {
    type: 'modal', static: true,
    render(p) {
      const a = E.applicant(UI.S(), p.id);
      if (!a) return null;
      const qs = E.SKILLS_TEST.map((q, i) => '<div class="qa' + (q.critical ? ' crit' : '') + '"><div class="q">' + (i + 1) + '. ' + esc(q.q) + (q.critical ? ' ' + UI.pill('Must pass', 'serious', { sm: true }) : '') + '</div><div class="h">Look for: ' + esc(q.hint) + '</div>' +
        '<div class="opts"><label><input type="radio" name="' + q.key + '" value="1"> Correct</label><label><input type="radio" name="' + q.key + '" value="0"> Incorrect</label></div></div>').join('');
      return UI.formModal('skillsTest', 'Baby-care skills test · ' + esc(U.firstName(a.name)), '<p class="ink2">Ask each question out loud and mark the answer. Every “must pass” question has to be correct, and at least 4 of 5 overall.</p>' + qs, 'Record result', { wide: true });
    },
  };
  UI.overlays.addApplicant = {
    type: 'modal', static: true,
    render() {
      const areas = UI.S().areas.map((a) => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('') || '<option value="">Add service areas in Settings first</option>';
      const langs = ['Kannada', 'Hindi', 'Telugu', 'Tamil', 'English', 'Bengali', 'Odia', 'Malayalam'];
      return UI.formModal('addApplicant', 'Add applicant', '<div class="form-grid"><div class="field"><label for="aa-n">Full name</label><input id="aa-n" name="name" type="text" maxlength="60" autofocus></div><div class="field"><label for="aa-p">Phone</label><input id="aa-p" name="phone" type="tel" maxlength="16" placeholder="+91"></div>' +
        '<div class="field full"><label for="aa-m">Email (optional, used for the caregiver app later)</label><input id="aa-m" name="email" type="email" maxlength="120"></div>' +
        '<div class="field"><label for="aa-a">Lives in</label><select id="aa-a" name="area">' + areas + '</select></div><div class="field"><label for="aa-s">Source</label><select id="aa-s" name="source">' + E.SOURCES.map((x) => '<option>' + esc(x) + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="aa-e">Years of childcare experience</label><input id="aa-e" name="experienceYears" type="number" min="0" max="40" value="2"></div><div class="field"><label for="aa-g">Age</label><input id="aa-g" name="age" type="number" min="18" max="65" value="30"></div>' +
        '<div class="field full"><span class="lbl-t">Languages</span><div class="checks">' + langs.map((l, i) => '<label><input type="checkbox" name="lang" value="' + l + '"' + (i < 1 ? ' checked' : '') + '> ' + l + '</label>').join('') + '</div></div></div>', 'Add to pipeline');
    },
  };
  UI.act({
    'open-applicant'(el) { if (UI.st.route !== 'hiring') location.hash = '#/hiring'; setTimeout(() => UI.open('applicant', { id: el.dataset.id }), 0); },
    'add-applicant'() { UI.open('addApplicant', {}); },
    'ap-advance'(el) { UI.result(A.advance(el.dataset.id), 'Moved to the next step'); },
    'ap-reject'(el) { const r = document.getElementById('ap-rej'); UI.result(A.reject(el.dataset.id, r && r.value), 'Marked as not progressing'); },
    'ap-test'(el) { UI.open('skillsTest', { id: el.dataset.id }, { stack: true }); },
    'ap-module'(el) { UI.result(A.toggleModule(el.dataset.id, el.dataset.m)); },
    'ap-activate'(el) {
      const area = document.getElementById('ap-area');
      const res = A.activate(el.dataset.id, area && area.value);
      if (!UI.result(res)) return;
      UI.closeAll();
      UI.toast(res.cg.name + ' is live in ' + GEO.name(res.cg.area) + ' and can be matched from today', 'ok', { action: { label: 'View profile', fn: () => { location.hash = '#/caregivers/' + res.cg.id; } } });
    },
  });
  UI.form({
    skillsTest(form, fd) {
      const answers = {};
      for (const q of E.SKILLS_TEST) {
        const v = fd.get(q.key);
        if (v == null) return UI.formError(form, 'Mark every question');
        answers[q.key] = v === '1';
      }
      const id = UI.st.overlay.props.id;
      const res = A.recordTest(id, answers);
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      UI.toast(res.pass ? 'Passed · moved to police verification' : 'Did not pass · ' + res.reason, res.pass ? 'ok' : 'warn');
    },
    addApplicant(form, fd) {
      const res = A.addApplicant({ name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email'), area: fd.get('area'), source: fd.get('source'), experienceYears: fd.get('experienceYears'), age: fd.get('age'), languages: fd.getAll('lang') });
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      UI.toast(res.a.name + ' added · next step: phone screen');
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
