/* CareOps — Support inbox (WhatsApp-first) */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, E = SN.engine, GEO = SN.geo, Store = SN.store, UI = SN.ui;
  const esc = U.esc, A = Store.actions;
  const { MIN } = U;
  const TYPE = { complaint: 'Complaint', change: 'Change', request: 'Request', payment: 'Payment', feedback: 'Feedback', incident: 'Incident' };

  UI.views.support = {
    title: 'Support inbox',
    sub: 'WhatsApp-first support with first-response timers and context-aware replies',
    render(params, now) {
      const s = UI.S();
      const f = UI.f('support', { status: 'open' });
      const byStatus = U.countBy(s.tickets, (t) => t.status);
      let list = s.tickets.slice();
      if (f.status !== 'all') list = list.filter((t) => t.status === f.status);
      const prio = { high: 0, normal: 1, low: 2 };
      list.sort((a, b) => (f.status === 'resolved' ? b.resolvedAt - a.resolvedAt : prio[a.priority] - prio[b.priority] || lastAt(b) - lastAt(a)));
      const sel = params[0] && E.ticket(s, params[0]) ? E.ticket(s, params[0]) : list[0];
      const head = '<div class="filters">' + UI.seg('support.status', f.status, [{ v: 'open', label: 'Open', n: byStatus.get('open') || 0 }, { v: 'pending', label: 'Waiting on us', n: byStatus.get('pending') || 0 }, { v: 'resolved', label: 'Resolved', n: byStatus.get('resolved') || 0 }, { v: 'all', label: 'All' }]) +
        '<span class="spacer"></span><button class="btn" data-act="new-ticket">' + UI.icon('plus', 14) + 'New conversation</button></div>';
      const items = list.map((t) => item(s, t, now, sel && sel.id === t.id)).join('');
      return head + '<div class="card inbox"><div class="inbox-list" data-sk="inbox-list">' + (items || UI.empty('No conversations here')) + '</div>' + (sel ? conversation(s, sel, now) : '<div class="inbox-conv">' + UI.empty('Pick a conversation') + '</div>') + '</div>';
    },
  };
  const lastAt = (t) => (t.messages.length ? t.messages[t.messages.length - 1].at : t.createdAt);
  function who(s, t) {
    if (t.familyId) { const f = E.family(s, t.familyId); return { p: f, kind: 'Parent', link: '#/families/' + t.familyId }; }
    const c = E.cg(s, t.cgId);
    return { p: c, kind: 'Caregiver', link: '#/caregivers/' + t.cgId };
  }
  function sla(t, now) {
    const w = E.ticketWait(t, now);
    if (w == null) return '';
    const due = t.priority === 'high' ? 5 : t.priority === 'low' ? 240 : 15;
    return UI.pill((w >= due ? 'Waiting ' : 'Reply in ' ) + (w >= due ? U.fmtMins(w) : U.fmtMins(due - w)), w >= due ? 'critical' : 'warning', { sm: true, icon: w >= due ? 'alert' : 'clock' });
  }
  function item(s, t, now, on) {
    const w = who(s, t);
    const last = t.messages[t.messages.length - 1];
    return '<a class="inbox-i' + (on ? ' on' : '') + '" href="#/support/' + t.id + '" style="color:inherit;text-decoration:none">' + UI.avatar(w.p, 'sm', t.familyId ? 'fam' : '') +
      '<div class="inbox-main"><div class="row"><span class="strong ellipsis grow">' + esc(t.fromName) + '</span><span class="muted xs nowrap">' + esc(U.fmtRel(lastAt(t), now)) + '</span></div>' +
      '<div class="small ellipsis">' + esc(t.subject) + '</div><div class="xs muted ellipsis">' + esc(last ? (last.from === 'ops' ? 'You: ' : '') + last.text : '') + '</div>' +
      '<div class="row" style="margin-top:5px;gap:5px">' + UI.pill(E.CHANNELS[t.channel], 'muted', { sm: true }) + (t.priority === 'high' ? UI.pill('High', 'critical', { sm: true, icon: 'alert' }) : '') + UI.pill(TYPE[t.type] || t.type, t.type === 'incident' ? 'serious' : 'info', { sm: true }) + sla(t, now) + '</div></div></a>';
  }
  function quickReplies(s, t, now) {
    const b = t.bookingId && E.booking(s, t.bookingId);
    const cg = b && b.cgId && E.cg(s, b.cgId);
    const q = [];
    if (b && cg && (b.status === 'en_route' || b.status === 'assigned') && t.from === 'parent') q.push('So sorry for the wait! ' + U.firstName(cg.name) + ' is on the way' + (b.eta ? ' and will reach by ' + U.fmtTime(b.eta) : '') + '. We are tracking her live 🙏');
    if (b && b.status === 'checked_in' && t.type === 'change') q.push('Done ✅ ' + (cg ? U.firstName(cg.name) : 'Your caregiver') + ' will stay until ' + U.fmtTime(b.end + 2 * 3600000) + '. The extra 2 hours are added to your bill.');
    if (t.from === 'caregiver') q.push('Thank you for telling us early. Take care, we are arranging a backup 🙏');
    if (t.type === 'payment') q.push('Sharing the invoice on email within the hour. Thank you for your patience!');
    q.push('We are on it. Give us 2 minutes 🙏', 'Done ✅', 'Thank you for letting us know 🧡');
    return q.slice(0, 5);
  }
  function conversation(s, t, now) {
    const w = who(s, t);
    const b = t.bookingId && E.booking(s, t.bookingId);
    const msgs = t.messages.map((m) => '<div class="bubble ' + (m.from === 'ops' ? 'ops' : '') + '"><span class="who">' + esc(m.from === 'ops' ? 'CareOps team' : t.fromName) + '</span>' + esc(m.text) + '<div class="tm">' + esc(U.fmtWhen(m.at, now)) + '</div></div>').join('');
    const bookingChip = b ? '<button class="btn sm" data-act="open-booking" data-id="' + b.id + '">' + UI.icon('calendar', 14) + esc(b.id + ' · ' + UI.when(b, now)) + '</button>' + UI.statusPill(E.live(s, b, now), true) : '';
    const extend = b && b.status === 'checked_in' && t.type === 'change' ? '<button class="btn sm" data-act="extend" data-id="' + b.id + '" data-h="2">Extend booking 2h</button>' : '';
    const statusBtns = t.status === 'resolved' ? '<button class="btn sm" data-act="tk-status" data-id="' + t.id + '" data-s="open">Reopen</button>' : (t.status === 'open' ? '<button class="btn sm" data-act="tk-status" data-id="' + t.id + '" data-s="pending">Mark waiting on us</button>' : '') + '<button class="btn sm primary" data-act="tk-status" data-id="' + t.id + '" data-s="resolved">' + UI.icon('check', 14) + 'Resolve</button>';
    return '<div class="inbox-conv"><div class="conv-h">' + UI.avatar(w.p, '', t.familyId ? 'fam' : '') + '<div class="grow" style="min-width:0"><div class="strong"><a href="' + w.link + '">' + esc(w.p ? w.p.name : t.fromName) + '</a> <span class="muted small">· ' + w.kind + ' · ' + esc(E.CHANNELS[t.channel]) + '</span></div><div class="small ink2 ellipsis">' + esc(t.subject) + '</div></div>' + statusBtns + '</div>' +
      (bookingChip || extend ? '<div class="conv-h" style="padding:8px 18px;background:var(--surface-2)">' + bookingChip + '<span class="spacer"></span>' + extend + '</div>' : '') +
      '<div class="conv-b" data-sk="conv-' + t.id + '">' + msgs + '</div>' +
      '<form class="conv-f" data-form="reply" data-id="' + t.id + '"><div class="quick">' + quickReplies(s, t, now).map((q) => '<button type="button" data-act="quick" data-text="' + esc(q) + '">' + esc(q.length > 48 ? q.slice(0, 46) + '…' : q) + '</button>').join('') + '</div>' +
      '<div class="row"><textarea name="text" id="reply-' + t.id + '" rows="2" placeholder="Reply to ' + esc(t.fromName) + '…" style="min-height:44px"></textarea><button class="btn primary" type="submit">' + UI.icon('send', 14) + 'Send</button></div></form></div>';
  }
  UI.after.push(() => { document.querySelectorAll('.conv-b').forEach((el) => { if (!el.dataset.scrolled) { el.scrollTop = el.scrollHeight; el.dataset.scrolled = '1'; } }); });
  UI.act({
    quick(el) { const ta = el.closest('form').querySelector('textarea'); ta.value = el.dataset.text; ta.focus(); },
    'tk-status'(el) { UI.result(A.setTicketStatus(el.dataset.id, el.dataset.s), el.dataset.s === 'resolved' ? 'Resolved' : el.dataset.s === 'open' ? 'Reopened' : 'Marked as waiting on us'); },
    'new-ticket'() { UI.open('newTicket', {}); },
  });
  UI.form({
    reply(form, fd) {
      const res = A.reply(form.dataset.id, fd.get('text'));
      if (!UI.result(res)) return;
      const c = document.querySelector('.conv-b');
      if (c) c.scrollTop = c.scrollHeight;
    },
    newTicket(form, fd) {
      const who = String(fd.get('who') || '');
      const res = A.createTicket({ familyId: who.startsWith('FM-') ? who : null, cgId: who.startsWith('CG-') ? who : null, channel: fd.get('channel'), priority: fd.get('priority'), type: fd.get('type'), subject: fd.get('subject'), text: fd.get('text') });
      if (res.error) return UI.formError(form, res.error);
      UI.close();
      location.hash = '#/support/' + res.t.id;
    },
  });
  UI.overlays.newTicket = {
    type: 'modal', static: true,
    render() {
      const s = UI.S();
      const fams = s.families.slice().sort((a, b) => a.name.localeCompare(b.name)).map((f) => '<option value="' + f.id + '">' + esc(f.name + ' · ' + GEO.short(f.area)) + '</option>').join('');
      const cgs = s.caregivers.filter((c) => c.status === 'active').map((c) => '<option value="' + c.id + '">' + esc(c.name) + '</option>').join('');
      return UI.formModal('newTicket', 'New conversation', '<div class="field"><label for="nt-w">With</label><select id="nt-w" name="who"><optgroup label="Caregivers">' + cgs + '</optgroup><optgroup label="Families">' + fams + '</optgroup></select></div>' +
        '<div class="form-grid"><div class="field"><label for="nt-c">Channel</label><select id="nt-c" name="channel"><option value="whatsapp">WhatsApp</option><option value="call">Phone call</option><option value="app">App</option></select></div><div class="field"><label for="nt-p">Priority</label><select id="nt-p" name="priority"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select></div>' +
        '<div class="field"><label for="nt-t">Type</label><select id="nt-t" name="type">' + Object.keys(TYPE).map((k) => '<option value="' + k + '">' + TYPE[k] + '</option>').join('') + '</select></div><div class="field"><label for="nt-s">Subject</label><input id="nt-s" name="subject" type="text" maxlength="120"></div></div>' +
        '<div class="field"><label for="nt-x">Their message</label><textarea id="nt-x" name="text" maxlength="1000"></textarea></div>', 'Create');
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
