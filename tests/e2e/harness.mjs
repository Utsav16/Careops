// End-to-end harness. When an app is opened with ?e2e=<scenario> (only tests/e2e/run.mjs does this), the app's
// backend is swapped for a real Postgres (PGlite, compiled to WebAssembly) running inside the page, with the real
// CareOps migration applied. The scenario then drives the app's UI like a person would and checks the database.
import { PGlite } from '../node_modules/@electric-sql/pglite/dist/index.js';
import { createFakeSupabase } from '../helpers/fake-supabase.mjs';
import { SCENARIOS } from './scenarios.mjs';

const root = new URL('../../', import.meta.url);
function readText(rel) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', new URL(rel, root).href);
    x.onload = () => (x.status === 0 || x.status === 200 ? resolve(x.responseText) : reject(new Error(rel + ': HTTP ' + x.status)));
    x.onerror = () => reject(new Error('Cannot read ' + rel + ' (start the browser with --allow-file-access-from-files)'));
    x.send();
  });
}

// Messages to the runner go through a CDP binding; without the runner they are logged.
const send = (msg) => {
  if (typeof window.__e2eSend === 'function') window.__e2eSend(JSON.stringify(msg));
  else console.log('[e2e]', JSON.stringify(msg));
};
let ack = null;
window.__e2eAck = () => { const r = ack; ack = null; if (r) r(); };

function tools(db) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const visible = (el) => !!el && el.getClientRects().length > 0;
  const bodyText = () => document.body.innerText;
  async function waitFor(fn, what, timeout = 10000) {
    const t0 = Date.now();
    let last;
    while (Date.now() - t0 < timeout) {
      try { last = await fn(); if (last) return last; } catch (e) { last = e; }
      await sleep(40);
    }
    const err = document.getElementById('err');
    throw new Error('Timed out waiting for ' + what + (err && !err.hidden ? ' — app error: ' + err.textContent : '') + (last instanceof Error ? ' (' + last.message + ')' : ''));
  }
  const find = (sel, text) => $$(sel).find((el) => visible(el) && (text == null || (text instanceof RegExp ? text.test(el.textContent) : el.textContent.includes(text))));
  const t = {
    db, sleep, $, $$, bodyText, waitFor,
    q: async (sql, params) => (await db.query(sql, params)).rows,
    one: async (sql, params) => (await db.query(sql, params)).rows[0],
    client: () => createFakeSupabase(db),
    // A new account, signed in. role: 'admin' | 'ops' makes it staff.
    async user(email, o = {}) {
      const c = createFakeSupabase(db);
      const r = await c.auth.signUp({ email, password: o.password || 'e2e-pass-123', options: { data: { full_name: o.name || '' } } });
      if (r.error) throw new Error(r.error.message);
      if (o.role) await db.query('insert into public.staff (user_id, email, role) values ($1, $2, $3)', [r.data.user.id, email, o.role]);
      return c;
    },
    async rpc(client, fn, args) {
      const { data, error } = await client.rpc(fn, args || {});
      if (error) throw new Error(fn + ': ' + error.message);
      return data;
    },
    // Text checks ignore case: labels may be upper-cased by CSS.
    see: (text, timeout) => waitFor(() => (text instanceof RegExp ? text.test(bodyText()) : bodyText().toLowerCase().includes(String(text).toLowerCase())), 'text ' + JSON.stringify(String(text)), timeout),
    gone: (text, timeout) => waitFor(() => !bodyText().toLowerCase().includes(String(text).toLowerCase()), 'text to disappear ' + JSON.stringify(text), timeout),
    el: (sel, text, timeout) => waitFor(() => find(sel, text), sel + (text ? ' “' + text + '”' : ''), timeout),
    async click(sel, text, timeout) {
      const el = await t.el(sel, text, timeout);
      if (el.disabled) throw new Error('Element is disabled: ' + sel + (text ? ' “' + text + '”' : ''));
      el.click();
      await sleep(30);
      return el;
    },
    async fill(sel, value) {
      const el = await t.el(sel);
      el.focus();
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return el;
    },
    async check(sel, on) {
      const el = await t.el(sel);
      if (el.checked !== on) el.click();
      return el;
    },
    async submit(sel) {
      const form = await t.el(sel);
      form.requestSubmit();
      await sleep(30);
      return form;
    },
    expect(cond, msg) { if (!cond) throw new Error('Expected: ' + msg); },
    eq(a, b, msg) { if (a !== b) throw new Error(msg + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); },
    noAppError() {
      const err = document.getElementById('err');
      if (err && !err.hidden) throw new Error('App error shown: ' + err.textContent);
    },
    // Ask the runner for a screenshot (and a DOM snapshot for the Firefox render check).
    async shot(name) {
      if (typeof window.__e2eSend !== 'function') return;
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      const toasts = document.getElementById('toasts');
      if (toasts) toasts.textContent = '';
      await sleep(250);
      const done = new Promise((r) => { ack = r; });
      send({ type: 'shot', name });
      await done;
    },
  };
  return t;
}

async function run(name, scenario, t, ctx) {
  const results = [];
  let failed = false;
  for (const [title, fn] of scenario.steps) {
    if (failed) { results.push({ title, skipped: true }); continue; }
    const t0 = Date.now();
    try {
      await fn(t, ctx);
      t.noAppError();
      results.push({ title, ok: true, ms: Date.now() - t0 });
    } catch (e) {
      failed = true;
      results.push({ title, ok: false, error: e && e.message ? e.message : String(e), ms: Date.now() - t0 });
      try { await t.shot(name + '--failed'); } catch (e2) { /* ignore */ }
    }
  }
  send({ type: 'done', scenario: name, results });
}

export async function boot(name) {
  const scenario = SCENARIOS[name];
  if (!scenario) {
    send({ type: 'done', scenario: name, results: [{ title: 'load scenario', ok: false, error: 'Unknown scenario: ' + name }] });
    return createFakeSupabase(new PGlite());
  }
  const db = new PGlite();
  await db.exec(await readText('tests/helpers/supabase-stub.sql'));
  await db.exec(await readText('supabase/migrations/20261202000000_careops.sql'));
  if (scenario.seed !== false) await db.exec(await readText('supabase/seed.sql'));
  const t = tools(db);
  let ctx;
  try { ctx = (await scenario.setup(t)) || {}; }
  catch (e) {
    send({ type: 'done', scenario: name, results: [{ title: 'setup', ok: false, error: e.message }] });
    return createFakeSupabase(db);
  }
  window.__E2E__ = { db, t, ctx };
  setTimeout(() => run(name, scenario, t, ctx), 0);
  return ctx.client || t.client();
}
