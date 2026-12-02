/* CareOps landing page: shows whether a backend is connected and how many areas are taking bookings. */
(function (G) {
  'use strict';
  const B = G.SN.backend, esc = G.SN.util.esc;
  const el = G.document.getElementById('status');
  const show = (tone, html) => { el.className = 'banner ' + tone; el.innerHTML = '<div>' + html + '</div>'; };
  async function check() {
    if (!B.isConfigured()) {
      show('warning', '<b>Not connected yet.</b> Add your Supabase project URL and anon key to <code>shared/config.js</code> (or paste them into any app’s first screen).');
      return;
    }
    try {
      await B.init('home');
      const cfg = await B.rpc('get_public_config');
      const live = (cfg.areas || []).filter((a) => a.status === 'live');
      show('good', '<b>Connected to ' + esc(cfg.brand || 'CareOps') + '.</b> ' + (live.length ? 'Taking bookings in ' + esc(live.map((a) => a.name).join(', ')) + '.' : 'No live service areas yet — add them in Ops → Settings.'));
    } catch (e) {
      show('critical', '<b>Can’t reach the backend.</b> ' + esc(e.message) + ' Check the URL and key, and that the database migration has been run.');
    }
  }
  check();
})(window);
