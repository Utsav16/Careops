/* CareOps — backend connection shared by all three apps (Supabase: auth + database functions). */
(function (G) {
  'use strict';
  const SN = G.SN || (G.SN = {});
  const LS_KEY = 'careops.backend';
  const B = (SN.backend = { client: null, app: null });
  // A password-reset link opens the app with #…type=recovery. Remember it before the library tidies the URL.
  B.recovery = !!(G.location && /(^#|[#&])type=recovery(&|$)/.test(G.location.hash || ''));

  // End-to-end tests open an app with ?e2e=<scenario>; the harness swaps in a local test database.
  // Only for local copies (file:// or localhost), so a published site never loads test code.
  const here = G.document && G.document.currentScript ? G.document.currentScript.src : '';
  const local = G.location && (G.location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(G.location.hostname));
  // ?e2e=unconfigured ignores config.js so the tests can check the "Connect your backend" screen.
  let unconfigured = false;
  if (local && /[?&]e2e=/.test(G.location.search) && here) {
    const scenario = new URLSearchParams(G.location.search).get('e2e');
    if (scenario === 'unconfigured') unconfigured = true;
    else G.__CAREOPS_E2E__ = import(new URL('../../tests/e2e/harness.mjs', here).href).then((m) => m.boot(scenario));
  }

  function stored() {
    try { return JSON.parse(G.localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  B.config = () => {
    if (unconfigured) return { url: '', key: '', fromFile: false };
    const c = G.CAREOPS_CONFIG || {};
    const s = stored();
    const fromFile = !!(c.supabaseUrl && c.supabaseAnonKey);
    return { url: String(fromFile ? c.supabaseUrl : s.url || '').trim().replace(/\/+$/, ''), key: String(fromFile ? c.supabaseAnonKey : s.key || '').trim(), fromFile };
  };
  B.isConfigured = () => !!G.__CAREOPS_E2E__ || (() => { const c = B.config(); return !!(c.url && c.key); })();
  B.saveConfig = (url, key) => {
    url = String(url || '').trim().replace(/\/+$/, '');
    key = String(key || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url)) {
      throw new Error('That does not look like a Supabase Project URL (https://your-project.supabase.co).');
    }
    if (key.length < 20) throw new Error('Paste the full anon / publishable key.');
    if (/service_role|sb_secret_/i.test(key) || keyRole(key) === 'service_role') throw new Error('That is the secret service key. Use the anon / publishable key instead.');
    G.localStorage.setItem(LS_KEY, JSON.stringify({ url, key }));
  };
  B.forgetConfig = () => { try { G.localStorage.removeItem(LS_KEY); } catch (e) { /* ignore */ } };
  function keyRole(key) {
    try { const part = key.split('.')[1]; return JSON.parse(G.atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role; } catch (e) { return null; }
  }

  B.init = async (app) => {
    B.app = app;
    if (G.__CAREOPS_E2E__) { B.client = await G.__CAREOPS_E2E__; return B.client; }
    const c = B.config();
    if (/service_role|sb_secret_/i.test(c.key) || keyRole(c.key) === 'service_role') {
      throw new Error('shared/config.js contains the secret service key. Replace it with the anon / publishable key, and rotate the secret key in Supabase.');
    }
    if (!G.supabase || !G.supabase.createClient) throw new Error('The Supabase library did not load. Check your internet connection and reload.');
    B.client = G.supabase.createClient(c.url, c.key, {
      auth: { storageKey: 'careops-' + app + '-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    return B.client;
  };

  function friendly(message) {
    const m = String(message || '');
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Can’t reach the server. Check your internet connection and try again.';
    if (/JWT expired|invalid JWT|refresh token/i.test(m)) return 'Your session has expired. Please sign in again.';
    if (/permission denied|row-level security/i.test(m)) return 'You don’t have access to do that.';
    if (/Invalid login credentials/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered|already exists/i.test(m)) return 'This email already has an account (one account works in every CareOps app). Sign in instead, or use “Forgot password?”.';
    if (/Email not confirmed/i.test(m)) return 'Please confirm your email first (check your inbox), then sign in.';
    if (/rate limit exceeded|for security purposes/i.test(m)) return 'Too many tries. Please wait a minute and try again.';
    return m || 'Something went wrong. Please try again.';
  }
  B.error = (e) => {
    const err = new Error(friendly(e && e.message));
    err.code = e && e.code;
    err.data = e && e.data;
    return err;
  };

  // Calls a database function. Functions that report an expected failure return { ok: false, error }.
  B.rpc = async (fn, args) => {
    const { data, error } = await B.client.rpc(fn, args || {});
    if (error) throw B.error(error);
    if (data && data.ok === false) throw B.error({ message: data.error, data });
    return data;
  };

  const cleanEmail = (e) => String(e || '').trim().toLowerCase();
  B.auth = {
    async session() { const { data } = await B.client.auth.getSession(); return data ? data.session : null; },
    async signIn(email, password) {
      const { data, error } = await B.client.auth.signInWithPassword({ email: cleanEmail(email), password });
      if (error) throw B.error(error);
      return data.session;
    },
    async signUp(email, password, name) {
      const { data, error } = await B.client.auth.signUp({
        email: cleanEmail(email), password,
        options: { data: { full_name: String(name || '').trim() }, emailRedirectTo: G.location.href.split('#')[0].split('?')[0] },
      });
      if (error) throw B.error(error);
      // With "Confirm email" on, Supabase answers a repeat sign-up with a user that has no identities instead of an error.
      if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw B.error({ message: 'User already registered' });
      return data;
    },
    async signOut() { try { await B.client.auth.signOut(); } catch (e) { /* already signed out */ } },
    async resetPassword(email) {
      const { error } = await B.client.auth.resetPasswordForEmail(cleanEmail(email), { redirectTo: G.location.href.split('#')[0].split('?')[0] });
      if (error) throw B.error(error);
    },
    async updatePassword(password) {
      const { error } = await B.client.auth.updateUser({ password });
      if (error) throw B.error(error);
    },
    onChange(cb) { return B.client.auth.onAuthStateChange(cb); },
  };

  // Live updates (Supabase Realtime). filters: [{ table, filter }] (no table = every published table).
  // onChange fires for each change this user is allowed to see. The handle's status is 'SUBSCRIBED' while live.
  B.live = (name, filters, onChange, onStatus) => {
    const c = B.client;
    const handle = { status: 'off', stop() {} };
    if (!c || typeof c.channel !== 'function') return handle;
    let ch = c.channel(name);
    for (const f of filters) ch = ch.on('postgres_changes', Object.assign({ event: '*', schema: 'public' }, f), (p) => { try { onChange(p); } catch (e) { console.error(e); } });
    handle.status = 'connecting';
    ch.subscribe((status) => { handle.status = status; if (onStatus) onStatus(status); });
    handle.stop = () => { handle.status = 'off'; try { c.removeChannel(ch); } catch (e) { /* already closed */ } };
    return handle;
  };
})(typeof window !== 'undefined' ? window : globalThis);
