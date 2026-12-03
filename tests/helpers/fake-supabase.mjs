// A small stand-in for @supabase/supabase-js that runs against PGlite (real Postgres compiled to WASM).
// It implements only what CareOps uses: auth (password sign-in), rpc(), a subset of the query builder, and
// Realtime "postgres_changes" (fed by NOTIFY triggers from tests/helpers/realtime-stub.sql).
// Every request runs as the Supabase role `anon` or `authenticated` with the user's JWT claims, so row-level
// security and function grants behave exactly as they do on a hosted project. Works in Node and the browser.

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (s) => {
  if (!IDENT.test(s)) throw new Error('Unsafe identifier: ' + s);
  return '"' + s + '"';
};
const pgArray = (arr) => '{' + arr.map((v) => (v == null ? 'NULL' : '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"')).join(',') + '}';

function normalizeValue(v) {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'bigint') return Number(v);
  if (Array.isArray(v)) return v.map(normalizeValue);
  return v;
}
function normalizeRows(res) {
  const numeric = new Set((res.fields || []).filter((f) => f.dataTypeID === 1700 || f.dataTypeID === 20).map((f) => f.name));
  return res.rows.map((row) => {
    const out = {};
    for (const k of Object.keys(row)) {
      let v = normalizeValue(row[k]);
      if (numeric.has(k) && v != null && typeof v === 'string') v = Number(v);
      out[k] = v;
    }
    return out;
  });
}
function toError(e) {
  return { message: e.message || String(e), code: e.code || '', details: e.detail || '', hint: e.hint || '' };
}

export function createFakeSupabase(db, opts = {}) {
  // opts.storageKey keeps the session in sessionStorage so a page reload stays signed in (browser tests).
  const store = opts.storageKey && typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  let session = null;
  if (store) { try { session = JSON.parse(store.getItem(opts.storageKey) || 'null'); } catch (e) { session = null; } }
  const saveSession = () => { if (store) { if (session) store.setItem(opts.storageKey, JSON.stringify(session)); else store.removeItem(opts.storageKey); } };
  // opts.confirmEmail mimics Supabase with "Confirm email" switched on.
  let confirmEmail = !!opts.confirmEmail;
  const listeners = new Set();
  const columnTypes = new Map();
  const fnTypes = new Map();
  const emit = (event) => { for (const cb of listeners) { try { cb(event, session); } catch (e) { /* listener errors are not ours */ } } };

  async function tableTypes(table) {
    if (!columnTypes.has(table)) {
      const r = await db.query(`select column_name, data_type, udt_name from information_schema.columns where table_schema = 'public' and table_name = $1`, [table]);
      if (!r.rows.length) throw Object.assign(new Error(`relation "public.${table}" does not exist`), { code: '42P01' });
      columnTypes.set(table, new Map(r.rows.map((x) => [x.column_name, x.data_type === 'ARRAY' ? x.udt_name.replace(/^_/, '') + '[]' : x.udt_name])));
    }
    return columnTypes.get(table);
  }
  async function functionArgTypes(fn) {
    if (!fnTypes.has(fn)) {
      const r = await db.query(`select p.proargnames as names, (select array_agg(format_type(t, null)) from unnest(p.proargtypes) t) as types
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1`, [fn]);
      if (!r.rows.length) throw Object.assign(new Error(`Could not find the function public.${fn}`), { code: 'PGRST202' });
      const m = new Map();
      const names = r.rows[0].names || [], types = r.rows[0].types || [];
      names.forEach((n, i) => m.set(n, types[i]));
      fnTypes.set(fn, m);
    }
    return fnTypes.get(fn);
  }
  function param(value, type, params) {
    if (value == null) { params.push(null); return '$' + params.length + '::' + type; }
    if (type === 'jsonb' || type === 'json') { params.push(JSON.stringify(value)); return '$' + params.length + '::' + type; }
    if (type.endsWith('[]')) { params.push(pgArray(value)); return '$' + params.length + '::' + type; }
    if (value instanceof Date) { params.push(value.toISOString()); return '$' + params.length + '::' + type; }
    if (typeof value === 'object') { params.push(JSON.stringify(value)); return '$' + params.length + '::' + type; }
    params.push(String(value));
    return '$' + params.length + '::' + type;
  }

  async function run(fn) {
    return db.transaction(async (tx) => {
      if (session) {
        await tx.query(`select set_config('role', 'authenticated', true), set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`,
          [session.user.id, JSON.stringify({ sub: session.user.id, role: 'authenticated', email: session.user.email })]);
      } else {
        await tx.query(`select set_config('role', 'anon', true), set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true)`);
      }
      return fn(tx);
    });
  }

  class Query {
    constructor(table) {
      this.table = table; this.op = 'select'; this.cols = '*'; this.filters = []; this.orders = [];
      this.returning = false; this.mode = null; this.from = null; this.to = null; this.lim = null;
    }
    select(cols) { if (this.op === 'select') this.cols = cols || '*'; else this.returning = cols || '*'; return this; }
    insert(rows) { this.op = 'insert'; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
    upsert(rows, o) { this.op = 'upsert'; this.rows = Array.isArray(rows) ? rows : [rows]; this.onConflict = (o && o.onConflict) || 'id'; return this; }
    update(patch) { this.op = 'update'; this.patch = patch; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(c, v) { this.filters.push([c, '=', v]); return this; }
    neq(c, v) { this.filters.push([c, '<>', v]); return this; }
    gt(c, v) { this.filters.push([c, '>', v]); return this; }
    gte(c, v) { this.filters.push([c, '>=', v]); return this; }
    lt(c, v) { this.filters.push([c, '<', v]); return this; }
    lte(c, v) { this.filters.push([c, '<=', v]); return this; }
    in(c, arr) { this.filters.push([c, 'in', arr]); return this; }
    is(c, v) { this.filters.push([c, 'is', v]); return this; }
    order(c, o) { this.orders.push([c, !(o && o.ascending === false)]); return this; }
    range(a, b) { this.from = a; this.to = b; return this; }
    limit(n) { this.lim = n; return this; }
    single() { this.mode = 'single'; return this; }
    maybeSingle() { this.mode = 'maybe'; return this; }
    then(resolve, reject) { return this.exec().then(resolve, reject); }

    colList(spec) {
      if (!spec || spec === '*') return '*';
      return spec.split(',').map((c) => ident(c.trim())).join(', ');
    }
    async exec() {
      try {
        const types = await tableTypes(this.table);
        const params = [];
        const typeOf = (c) => { if (!types.has(c)) throw Object.assign(new Error(`column "${c}" does not exist`), { code: '42703' }); return types.get(c); };
        const where = this.filters.map(([c, op, v]) => {
          if (op === 'in') return ident(c) + ' = any(' + param(v, typeOf(c) + '[]', params) + ')';
          if (op === 'is') return ident(c) + (v === null ? ' is null' : ' is ' + (v ? 'true' : 'false'));
          return ident(c) + ' ' + op + ' ' + param(v, typeOf(c), params);
        });
        const whereSql = where.length ? ' where ' + where.join(' and ') : '';
        const tbl = 'public.' + ident(this.table);
        let sql;
        if (this.op === 'select') {
          sql = 'select ' + this.colList(this.cols) + ' from ' + tbl + whereSql;
          if (this.orders.length) sql += ' order by ' + this.orders.map(([c, asc]) => ident(c) + (asc ? ' asc' : ' desc')).join(', ');
          if (this.from != null) sql += ' limit ' + (this.to - this.from + 1) + ' offset ' + this.from;
          else if (this.lim != null) sql += ' limit ' + Number(this.lim);
        } else if (this.op === 'insert' || this.op === 'upsert') {
          const cols = [...new Set(this.rows.flatMap((r) => Object.keys(r)))];
          const values = this.rows.map((r) => '(' + cols.map((c) => (r[c] === undefined ? 'default' : param(r[c], typeOf(c), params))).join(', ') + ')');
          sql = 'insert into ' + tbl + ' (' + cols.map(ident).join(', ') + ') values ' + values.join(', ');
          if (this.op === 'upsert') {
            const keys = this.onConflict.split(',').map((s) => s.trim());
            const upd = cols.filter((c) => !keys.includes(c));
            sql += ' on conflict (' + keys.map(ident).join(', ') + ') do ' + (upd.length ? 'update set ' + upd.map((c) => ident(c) + ' = excluded.' + ident(c)).join(', ') : 'nothing');
          }
          if (this.returning) sql += ' returning ' + this.colList(this.returning);
        } else if (this.op === 'update') {
          const sets = Object.keys(this.patch).map((c) => ident(c) + ' = ' + param(this.patch[c], typeOf(c), params));
          sql = 'update ' + tbl + ' set ' + sets.join(', ') + whereSql;
          if (this.returning) sql += ' returning ' + this.colList(this.returning);
        } else {
          sql = 'delete from ' + tbl + whereSql;
          if (this.returning) sql += ' returning ' + this.colList(this.returning);
        }
        if (opts.onSql) opts.onSql(sql, params);
        const res = await run((tx) => tx.query(sql, params));
        let data = this.op === 'select' || this.returning ? normalizeRows(res) : null;
        if (this.mode && data) {
          if (data.length > 1 || (this.mode === 'single' && data.length === 0)) {
            return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116', details: '', hint: '' } };
          }
          data = data[0] || null;
        }
        return { data, error: null, count: null, status: 200 };
      } catch (e) {
        return { data: null, error: toError(e), count: null, status: 400 };
      }
    }
  }

  const channels = new Set();
  let listening = null;
  function listen() {
    if (!listening) listening = db.listen('careops_changes', (payload) => { setTimeout(() => dispatch(JSON.parse(payload)), 0); });
    return listening;
  }
  async function visible(change) {
    const col = change.table === 'app_signals' ? 'user_id' : 'id';
    if (change[col] == null) return false;
    const res = await run((tx) => tx.query('select 1 from public.' + ident(change.table) + ' where ' + ident(col) + '::text = $1', [String(change[col])]));
    return res.rows.length > 0;
  }
  async function dispatch(change) {
    for (const ch of Array.from(channels)) {
      for (const b of ch.bindings) {
        const f = b.filter;
        if ((f.schema || 'public') !== change.schema) continue;
        if (f.table && f.table !== change.table) continue;
        if (f.event && f.event !== '*' && f.event !== change.type) continue;
        if (f.filter) {
          const m = /^(\w+)=eq\.(.+)$/.exec(f.filter);
          if (!m || String(change[m[1]]) !== m[2]) continue;
        }
        let ok = change.type === 'DELETE'; // like Supabase, deletes are not filtered by row-level security
        if (!ok) { try { ok = await visible(change); } catch (e) { ok = false; } }
        if (!ok || !ch.joined) continue;
        const rec = { id: change.id, user_id: change.user_id };
        try { b.cb({ schema: change.schema, table: change.table, eventType: change.type, new: change.type === 'DELETE' ? {} : rec, old: change.type === 'DELETE' ? rec : {} }); } catch (e) { /* listener errors are not ours */ }
      }
    }
  }

  const client = {
    from: (table) => new Query(table),
    async rpc(fn, args) {
      try {
        const types = await functionArgTypes(fn);
        const params = [];
        const parts = Object.keys(args || {}).map((k) => {
          if (!types.has(k)) throw Object.assign(new Error(`Could not find the function public.${fn}(${Object.keys(args).join(', ')})`), { code: 'PGRST202' });
          return ident(k) + ' => ' + param(args[k], types.get(k), params);
        });
        const sql = 'select public.' + ident(fn) + '(' + parts.join(', ') + ') as result';
        if (opts.onSql) opts.onSql(sql, params);
        const res = await run((tx) => tx.query(sql, params));
        return { data: normalizeValue(res.rows[0] ? res.rows[0].result : null), error: null };
      } catch (e) {
        return { data: null, error: toError(e) };
      }
    },
    auth: {
      async signUp({ email, password, options }) {
        email = String(email || '').trim().toLowerCase();
        if (!email.includes('@')) return { data: { user: null, session: null }, error: { message: 'Unable to validate email address: invalid format', status: 400 } };
        if (!password || password.length < 6) return { data: { user: null, session: null }, error: { message: 'Password should be at least 6 characters.', status: 422 } };
        const exists = await db.query('select id from auth.users where email = $1', [email]);
        if (exists.rows.length) {
          // Like Supabase: with email confirmation on, a repeat sign-up "succeeds" with a user that has no identities.
          if (confirmEmail) return { data: { user: { id: crypto.randomUUID(), email, identities: [], user_metadata: {} }, session: null }, error: null };
          return { data: { user: null, session: null }, error: { message: 'User already registered', status: 422 } };
        }
        const meta = (options && options.data) || {};
        const r = await db.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at) values ($1, $2, $3::jsonb, case when $4 then null else now() end) returning id, email`, [email, password, JSON.stringify(meta), confirmEmail]);
        const user = { id: r.rows[0].id, email, user_metadata: meta, identities: [{ provider: 'email' }] };
        if (confirmEmail) return { data: { user, session: null }, error: null };
        session = { access_token: 'fake-' + user.id, token_type: 'bearer', user };
        saveSession();
        emit('SIGNED_IN');
        return { data: { user, session }, error: null };
      },
      async signInWithPassword({ email, password }) {
        email = String(email || '').trim().toLowerCase();
        const r = await db.query('select id, email, encrypted_password, raw_user_meta_data, email_confirmed_at from auth.users where email = $1', [email]);
        if (!r.rows.length || r.rows[0].encrypted_password !== password) return { data: { user: null, session: null }, error: { message: 'Invalid login credentials', status: 400 } };
        if (!r.rows[0].email_confirmed_at) return { data: { user: null, session: null }, error: { message: 'Email not confirmed', status: 400 } };
        const user = { id: r.rows[0].id, email, user_metadata: r.rows[0].raw_user_meta_data || {} };
        session = { access_token: 'fake-' + user.id, token_type: 'bearer', user };
        saveSession();
        emit('SIGNED_IN');
        return { data: { user, session }, error: null };
      },
      async signOut() { session = null; saveSession(); emit('SIGNED_OUT'); return { error: null }; },
      async getSession() { return { data: { session }, error: null }; },
      async getUser() { return { data: { user: session ? session.user : null }, error: null }; },
      onAuthStateChange(cb) {
        listeners.add(cb);
        setTimeout(() => { if (listeners.has(cb)) cb('INITIAL_SESSION', session); }, 0);
        return { data: { subscription: { unsubscribe() { listeners.delete(cb); } } } };
      },
      async resetPasswordForEmail() { return { data: {}, error: null }; },
      async updateUser({ password }) {
        if (!session) return { data: { user: null }, error: { message: 'Auth session missing!', status: 401 } };
        if (password) await db.query('update auth.users set encrypted_password = $2 where id = $1', [session.user.id, password]);
        return { data: { user: session.user }, error: null };
      },
    },
    // ---------- Realtime: postgres_changes, delivered only if this user may read the row (as Supabase does) ----------
    channel(name) {
      const ch = {
        name, bindings: [], joined: false,
        on(type, filter, cb) { if (type === 'postgres_changes') ch.bindings.push({ filter: filter || {}, cb }); return ch; },
        subscribe(cb) {
          listen().then(() => { ch.joined = true; channels.add(ch); if (cb) cb('SUBSCRIBED'); }, (e) => { if (cb) cb('CHANNEL_ERROR', e); });
          return ch;
        },
        unsubscribe() { ch.joined = false; channels.delete(ch); return Promise.resolve('ok'); },
      };
      return ch;
    },
    removeChannel(ch) { return ch && ch.unsubscribe ? ch.unsubscribe() : Promise.resolve('ok'); },
    // test helpers
    __setConfirmEmail(on) { confirmEmail = !!on; },
    __db: db,
    __session: () => session,
  };
  return client;
}
