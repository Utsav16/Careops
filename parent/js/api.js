/* CareOps parent app — every call the app makes to the server. Each maps to a database function that
   checks who is calling (see supabase/migrations). Errors arrive as friendly messages. */
(function (G) {
  'use strict';
  const SN = G.SN, B = SN.backend;
  SN.parentApi = {
    access: () => B.rpc('get_my_access'),
    config: () => B.rpc('get_public_config'),
    state: () => B.rpc('parent_get_state'),
    redeem: (code) => B.rpc('redeem_invite', { p_code: code }),
    saveProfile: (profile) => B.rpc('parent_save_profile', { p_profile: profile }),
    saveChild: (child) => B.rpc('parent_save_child', { p_child: child }),
    removeChild: (childId) => B.rpc('parent_remove_child', { p_child_id: childId }),
    requestBooking: (o) => B.rpc('parent_request_booking', {
      p_child_ids: o.childIds, p_start: new Date(o.start).toISOString(), p_hours: o.hours,
      p_notes: o.notes || '', p_preferred_cg_id: o.preferredCgId || null,
    }),
    cancel: (bookingId, reason) => B.rpc('parent_cancel_booking', { p_booking_id: bookingId, p_reason: reason || null }),
    rate: (bookingId, stars, review) => B.rpc('parent_rate_visit', { p_booking_id: bookingId, p_stars: stars, p_review: review || '' }),
    send: (ticketId, subject, text, bookingId) => B.rpc('parent_send_message', {
      p_ticket_id: ticketId || null, p_subject: subject || null, p_text: text, p_booking_id: bookingId || null,
    }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
