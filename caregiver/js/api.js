/* CareOps caregiver app — every call the app makes to the server. The visit code never comes down to this
   app; check-in sends the code the parent reads out and the server compares it. */
(function (G) {
  'use strict';
  const SN = G.SN, B = SN.backend;
  SN.caregiverApi = {
    access: () => B.rpc('get_my_access'),
    state: () => B.rpc('cg_get_state'),
    redeem: (code) => B.rpc('redeem_invite', { p_code: code }),
    startTravel: (bookingId) => B.rpc('cg_start_travel', { p_booking_id: bookingId }),
    reportDelay: (bookingId, minutes) => B.rpc('cg_report_delay', { p_booking_id: bookingId, p_minutes: minutes }),
    checkIn: (bookingId, code) => B.rpc('cg_check_in', { p_booking_id: bookingId, p_code: String(code || '') }),
    complete: (bookingId, checklist) => B.rpc('cg_complete_visit', { p_booking_id: bookingId, p_checklist: checklist || {} }),
    drop: (bookingId, reason) => B.rpc('cg_drop_visit', { p_booking_id: bookingId, p_reason: reason }),
    setUrgent: (on) => B.rpc('cg_set_urgent', { p_on: !!on }),
    send: (ticketId, subject, text, bookingId) => B.rpc('cg_send_message', {
      p_ticket_id: ticketId || null, p_subject: subject || null, p_text: text, p_booking_id: bookingId || null,
    }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
