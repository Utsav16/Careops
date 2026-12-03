// Boots a throwaway Postgres (PGlite) with the Supabase stubs and the CareOps migration applied.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createFakeSupabase } from './fake-supabase.mjs';
import { MIGRATIONS } from './migrations.mjs';

const root = new URL('../../', import.meta.url);
const read = (rel) => fs.readFileSync(new URL(rel, root), 'utf8');
export const SEED = read('supabase/seed.sql');
const STUB = read('tests/helpers/supabase-stub.sql');
const REALTIME = read('tests/helpers/realtime-stub.sql');

// realtime: also install the Realtime stand-in (NOTIFY triggers) used by the fake client's channels.
export async function freshDb({ seed = true, realtime = false } = {}) {
  const db = new PGlite();
  await db.exec(STUB);
  for (const m of MIGRATIONS) await db.exec(read(m));
  if (seed) await db.exec(SEED);
  if (realtime) await db.exec(REALTIME);
  return db;
}

// A signed-in client for a new user. role: 'admin' | 'ops' | null
export async function userClient(db, email, { role = null, password = 'test-pass-123' } = {}) {
  const client = createFakeSupabase(db);
  const res = await client.auth.signUp({ email, password });
  if (res.error) throw new Error(res.error.message);
  if (role) await db.query(`insert into public.staff (user_id, email, role) values ($1, $2, $3)`, [res.data.user.id, email, role]);
  return client;
}

export function anonClient(db) { return createFakeSupabase(db); }

// Tiny test runner: sequential, prints a summary, sets the exit code.
export function runner(title) {
  const tests = [];
  let passed = 0, failed = 0;
  const api = {
    test(name, fn) { tests.push([name, fn]); },
    async run() {
      console.log('\n' + title);
      for (const [name, fn] of tests) {
        try { await fn(); passed++; console.log('  ✓ ' + name); }
        catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); }
      }
      console.log(`  ${passed} passed, ${failed} failed`);
      return failed;
    },
  };
  return api;
}

export function assert(cond, msg) { if (!cond) throw new Error('Assertion failed: ' + msg); }
export function eq(a, b, msg) { if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
export async function ok(promise, msg) {
  const { data, error } = await promise;
  if (error) throw new Error((msg || 'call failed') + ': ' + error.message);
  return data;
}
export async function fails(promise, pattern, msg) {
  const { data, error } = await promise;
  const text = error ? error.message : data && data.ok === false ? data.error : null;
  if (!text) throw new Error((msg || 'expected an error') + ' but the call succeeded: ' + JSON.stringify(data));
  if (pattern && !pattern.test(text)) throw new Error(`${msg || 'error'}: message "${text}" does not match ${pattern}`);
  return text;
}
