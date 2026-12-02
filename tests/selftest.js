/* In-browser smoke test. Open index.html?selftest — uses its own storage key, never touches demo data.
   Results go to document.title and a <pre id="selftest"> block. */
(async function () {
  const SN = window.SN, UI = SN.ui, E = SN.engine, U = SN.util, Store = SN.store;
  const results = [];
  const ok = (c, m) => results.push([!!c, m]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (q, root) => (root || document).querySelector(q);
  const $$ = (q, root) => Array.from((root || document).querySelectorAll(q));
  const go = async (h) => { location.hash = h; await sleep(120); };
  const click = async (el, label) => { if (!el) { ok(false, 'missing element: ' + label); return false; } el.click(); await sleep(90); return true; };
  const errHidden = () => $('#err').hidden;
  const clean = (txt) => !/\bNaN\b|undefined|\[object Object\]|Infinity/.test(txt);
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  try {
    await sleep(200);
    const routes = [
      ['#/dashboard', 'Needs attention'], ['#/dispatch', 'Needs caregiver'], ['#/schedule', 'need a caregiver'], ['#/caregivers', 'Active caregivers'],
      ['#/hiring', 'Where applicants drop out'], ['#/planner', 'Growth planner'], ['#/families', 'Families served'], ['#/support', 'Open'],
      ['#/payouts', 'Total payout'], ['#/insights', 'Bookings per week'], ['#/settings', 'Demo controls'], ['#/caregiver-app', 'Signed in as'], ['#/parent-app', 'Signed in as'],
    ];
    for (const [h, txt] of routes) {
      await go(h);
      const c = $('.content');
      const t = c ? c.textContent : '';
      ok(t.includes(txt), 'route ' + h + ' shows “' + txt + '”');
      ok(clean(t), 'no NaN/undefined on ' + h);
      ok(errHidden(), 'no runtime error on ' + h);
    }
    const s = Store.state, sc = s.meta.scenario;
    const cg0 = s.caregivers.find((c) => c.status === 'active');
    await go('#/caregivers/' + cg0.id);
    ok($('.content').textContent.includes(cg0.name) && clean($('.content').textContent), 'caregiver profile renders');
    const fam0 = s.families.find((f) => E.familyBookings(s, f.id).length > 2);
    await go('#/families/' + fam0.id);
    ok($('.content').textContent.includes(fam0.name) && clean($('.content').textContent), 'family profile renders');
    await go('#/dispatch');
    UI.set('dispatch.view', 'list'); UI.render(); await sleep(60);
    ok($$('.content .tbl tbody tr').length > 5, 'dispatch list view');
    UI.set('dispatch.view', 'board'); UI.render(); await sleep(60);

    // Control tower → late alert → drawer → backup candidates
    await go('#/dashboard');
    ok($$('.alert.sev-critical').length >= 3, 'at least three critical alerts on the control tower');
    await click($('.alert-b[data-id="' + sc.late + '"]'), 'late alert');
    ok($('.drawer') && /late/i.test($('.drawer').textContent), 'late drawer explains the delay');
    ok(clean($('.drawer').textContent), 'drawer text is clean');
    await click($('.drawer [data-act="reassign-mode"]'), 'send backup');
    ok($$('.drawer .cand [data-act="assign"]').length > 0, 'backup candidates listed for late visit');
    await click($('.drawer [data-act="toggle"][data-k^="unav-"]'), 'show unavailable');
    ok($$('.drawer .unav').length > 0, 'unavailable caregivers explained');
    await click($('.drawer [data-act="delay"]'), 'running late');
    await click($('[data-act="delay-go"][data-m="10"]'), 'delay 10');
    ok(E.booking(Store.state, sc.late).eta > Store.now(), 'delay logged with ETA');
    UI.closeAll(); await sleep(60);

    // Repeat family → favourite is the best match
    if (sc.repeat) {
      UI.open('booking', { id: sc.repeat }); await sleep(80);
      const best = $('.drawer .cand.best');
      ok(best && best.textContent.includes('Family favourite'), 'family favourite is the best match');
      await click(best && best.querySelector('[data-act="assign"]'), 'assign favourite');
      ok(E.booking(Store.state, sc.repeat).status === 'assigned', 'repeat booking assigned');
      UI.closeAll(); await sleep(60);
    }
    // Backup booking
    UI.open('booking', { id: sc.backup }); await sleep(80);
    ok(/dropped/i.test($('.drawer').textContent), 'backup drawer shows who dropped');
    const bb = $('.drawer .cand.best [data-act="assign"]');
    if (bb) { await click(bb, 'assign backup'); ok(E.booking(Store.state, sc.backup).assignedBy === 'backup', 'backup assignment recorded'); }
    UI.closeAll(); await sleep(60);

    // Auto-assign
    await go('#/dispatch');
    const before = Store.state.bookings.filter((b) => b.status === 'unassigned').length;
    await click($('.filters [data-act="auto-assign"]'), 'auto-assign');
    ok($('.modal') && $('.modal').textContent.includes('Auto-assign'), 'auto-assign preview opens');
    await click($('[data-act="auto-assign-go"]'), 'assign all');
    const after = Store.state.bookings.filter((b) => b.status === 'unassigned').length;
    ok(after < before, 'auto-assign matched bookings (' + before + ' → ' + after + ')');

    // New booking via the form
    await click($('.top [data-act="new-booking"]'), 'new booking');
    const form = $('form[data-form="newBooking"]');
    ok(form, 'new booking form opens');
    const famSel = form.querySelector('[name=familyId]');
    famSel.value = fam0.id; fire(famSel, 'change'); await sleep(30);
    ok(form.querySelectorAll('[name=child]').length === fam0.children.length, 'children load for the family');
    const daySel = form.querySelector('[name=day]');
    daySel.value = '1'; fire(daySel, 'change'); await sleep(30);
    ok(/₹/.test(form.querySelector('[data-price]').textContent), 'live price preview');
    form.requestSubmit(); await sleep(120);
    const newId = UI.st.overlay && UI.st.overlay.props.id;
    ok(newId && E.booking(Store.state, newId) && E.booking(Store.state, newId).status === 'unassigned', 'booking created from the form');
    await click($('.drawer .cand.best [data-act="assign"]'), 'assign new booking');
    ok(E.booking(Store.state, newId).status === 'assigned', 'new booking assigned');
    await click($('.drawer [data-act="cancel"]'), 'cancel new booking');
    const cf = $('form[data-form="cancelBooking"]');
    cf.requestSubmit(); await sleep(90);
    ok(E.booking(Store.state, newId).status === 'cancelled', 'booking cancelled with reason');
    UI.closeAll(); await sleep(60);

    // New family + booking via the form
    await click($('.top [data-act="new-booking"]'), 'new booking 2');
    const f2 = $('form[data-form="newBooking"]');
    const fs2 = f2.querySelector('[name=familyId]');
    fs2.value = '__new'; fire(fs2, 'change'); await sleep(30);
    f2.querySelector('[name=parentName]').value = 'Test <b>Parent</b>';
    f2.querySelector('[name=childName]').value = 'Kid';
    f2.querySelector('[name=childAge]').value = '30';
    const d2 = f2.querySelector('[name=day]'); d2.value = '2'; fire(d2, 'change');
    f2.requestSubmit(); await sleep(120);
    ok($('.drawer') && $('.drawer').textContent.includes('Test <b>Parent</b>'), 'new family created, HTML in names is escaped');
    UI.closeAll(); await sleep(60);

    // Caregiver app: at-risk caregiver starts travel, checks in with the code
    const risk = E.booking(Store.state, sc.risk);
    UI.f('cga', {}).cg = risk.cgId;
    await go('#/caregiver-app');
    ok($('.phone') && $('.phone').textContent.includes(E.cg(Store.state, risk.cgId).name.split(' ')[0]), 'caregiver app signed in');
    await click($('.phone [data-act="cga-start"][data-id="' + risk.id + '"]'), 'start travel');
    ok(E.booking(Store.state, risk.id).status === 'en_route', 'start travel from caregiver app');
    await click($('.phone [data-act="cga-sheet"][data-s="code"]'), 'arrived');
    const cin = $('#cga-code-in');
    cin.value = '0000';
    $('form[data-form="cga-code"]').requestSubmit(); await sleep(90);
    ok(/doesn’t match/.test($('form[data-form="cga-code"] [data-err]').textContent), 'wrong visit code rejected in the app');
    $('#cga-code-in').value = risk.visitCode;
    $('form[data-form="cga-code"]').requestSubmit(); await sleep(90);
    ok(E.booking(Store.state, risk.id).status === 'checked_in', 'check-in with the right code');
    await click($('.phone [data-act="cga-log"][data-k="fed"]'), 'log fed');
    await click($('.phone [data-act="cga-sheet"][data-s="finish"]'), 'finish');
    $('form[data-form="cga-finish"]').requestSubmit(); await sleep(90);
    ok(E.booking(Store.state, risk.id).status === 'completed' && E.booking(Store.state, risk.id).checklist.fed, 'visit completed with checklist');
    await click($('.ph-lang button:nth-child(2)'), 'kannada');
    ok(/ಇಂದು/.test($('.phone').textContent), 'Kannada labels');
    await click($('.ph-tab[data-v="earn"]'), 'earnings tab');
    ok(/₹/.test($('.phone').textContent), 'earnings tab renders');
    await click($('.ph-tab[data-v="today"]'), 'today tab');

    // Parent app: book → appears in dispatch
    await go('#/parent-app');
    await click($('.phone [data-act="pa-book"]'), 'book');
    ok($('.phone').textContent.includes('Book a babysitter'), 'parent booking screen');
    await click($('.phone .ph-dur button[data-v="6"]'), '6 hours');
    const n0 = Store.state.bookings.length;
    await click($('.phone [data-act="pa-submit"]'), 'request');
    ok(Store.state.bookings.length === n0 + 1, 'parent request created a booking');
    ok($('.phone').textContent.includes('Request received'), 'parent tracking screen');

    // Hiring: open applicant, advance
    await go('#/hiring');
    const card = $('.acard');
    await click(card, 'applicant card');
    ok($('.modal') && clean($('.modal').textContent), 'applicant modal renders');
    UI.closeAll(); await sleep(50);
    await click($('[data-act="add-applicant"]'), 'add applicant');
    const af = $('form[data-form="addApplicant"]');
    af.querySelector('[name=name]').value = 'Selftest Applicant';
    af.requestSubmit(); await sleep(90);
    ok(Store.state.applicants.some((a) => a.name === 'Selftest Applicant'), 'applicant added');

    // Support: reply
    await go('#/support');
    const rf = $('form[data-form="reply"]');
    if (rf) {
      const tid = rf.dataset.id;
      rf.querySelector('textarea').value = 'On it 🙏';
      rf.requestSubmit(); await sleep(90);
      ok(E.ticket(Store.state, tid).messages.slice(-1)[0].text === 'On it 🙏', 'support reply sent');
    } else ok(false, 'support reply form');

    // Planner input updates outputs
    await go('#/planner');
    const tgt = $('#pl-target');
    const out0 = $('.planner-out').textContent;
    tgt.value = '8000'; fire(tgt, 'input'); await sleep(260);
    ok($('.planner-out').textContent !== out0, 'growth planner recalculates');

    // Charts: tooltip + table toggle
    await go('#/insights');
    const hit = $('.ch-hit[data-tv]');
    hit.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 300, clientY: 300 }));
    await sleep(30);
    ok(!$('#tip').hidden && $('#tip').textContent.length > 0, 'chart tooltip shows on hover');
    await click($('[data-act="chart-table"][data-id="weekly"]'), 'table toggle');
    ok($$('.content .tbl').length >= 2, 'chart table view');

    // Payouts
    await go('#/payouts');
    ok($$('.content .tbl tbody tr').length > 0, 'payout rows for last week');

    // Clock jump
    const t1 = Store.now();
    await click($('.top [data-act="clock-jump"][data-min="60"]'), 'clock +1h');
    ok(Store.now() - t1 >= 59 * 60000, 'demo clock moves forward');
    await go('#/dashboard');
    ok(errHidden(), 'no runtime errors at the end');
  } catch (e) {
    ok(false, 'exception: ' + (e && e.stack ? e.stack : e));
  }
  const pass = results.filter((r) => r[0]).length;
  const fail = results.length - pass;
  document.title = 'SELFTEST ' + (fail ? 'FAIL' : 'PASS') + ' ' + pass + '/' + results.length;
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.style.cssText = 'position:fixed;right:10px;top:10px;z-index:200;background:#fff;border:1px solid #ccc;padding:10px;max-height:90vh;overflow:auto;font-size:11px';
  pre.textContent = document.title + '\n' + results.map((r) => (r[0] ? 'PASS ' : 'FAIL ') + r[1]).join('\n');
  document.body.appendChild(pre);
})();
