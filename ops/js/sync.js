/* CareOps — keeps the ops console's in-memory state in sync with Supabase.
   Load everything once, then: push only changed columns (with a version check, so two people never silently
   overwrite each other) and poll for rows changed elsewhere (caregiver and parent apps, teammates). */
(function (G) {
  'use strict';
  const SN = G.SN, U = SN.util, GEO = SN.geo, Store = SN.store, B = SN.backend;

  // kinds: plain | ts (epoch ms <-> ISO) | arr | obj | str | num | bool;  ro = read from the database, never written
  const F = (js, col, kind, ro) => ({ js, col: col || js, kind: kind || 'plain', ro: !!ro });
  const SPECS = {
    areas: { table: 'areas', deletable: true, fields: [F('id'), F('name'), F('short', 'short', 'str'), F('lat'), F('lon'), F('status'), F('waitlist', 'waitlist', 'num'), F('societies', 'societies', 'arr'), F('launchedAt', 'launched_at', 'ts')] },
    caregivers: { table: 'caregivers', fields: [F('id'), F('userId', 'user_id', 'plain', true), F('name'), F('phone', 'phone', 'str'), F('email', 'email', 'str'), F('area', 'area_id'), F('status'), F('languages', 'languages', 'arr'), F('skills', 'skills', 'arr'), F('shifts', 'shifts', 'arr'), F('shiftType', 'shift_type', 'str'), F('urgentOptIn', 'urgent_opt_in', 'bool'), F('experienceYears', 'experience_years', 'num'), F('age'), F('hue', 'hue', 'num'), F('verification', 'verification', 'obj'), F('notes', 'notes', 'str'), F('applicantId', 'applicant_id'), F('joinedAt', 'joined_at', 'ts'), F('leftAt', 'left_at', 'ts')] },
    families: { table: 'families', fields: [F('id'), F('userId', 'user_id', 'plain', true), F('name'), F('partner', 'partner', 'str'), F('phone', 'phone', 'str'), F('email', 'email', 'str'), F('area', 'area_id'), F('society', 'society', 'str'), F('address', 'address', 'str'), F('language', 'language', 'str'), F('source', 'source', 'str'), F('notes', 'notes', 'str'), F('children', 'children', 'arr'), F('preferredCgIds', 'preferred_cg_ids', 'arr'), F('blockedCgIds', 'blocked_cg_ids', 'arr'), F('hue', 'hue', 'num'), F('joinedAt', 'joined_at', 'ts'), F('contactedAt', 'contacted_at', 'ts')] },
    applicants: { table: 'applicants', fields: [F('id'), F('name'), F('phone', 'phone', 'str'), F('email', 'email', 'str'), F('area', 'area_id'), F('source', 'source', 'str'), F('appliedAt', 'applied_at', 'ts'), F('stage'), F('stageAt', 'stage_at', 'ts'), F('history', 'history', 'arr'), F('languages', 'languages', 'arr'), F('experienceYears', 'experience_years', 'num'), F('age'), F('modules', 'modules', 'obj'), F('test'), F('reason'), F('failedAt', 'failed_at'), F('notes', 'notes', 'str'), F('activatedAt', 'activated_at', 'ts'), F('caregiverId', 'caregiver_id')] },
    bookings: { table: 'bookings', fields: [F('id'), F('familyId', 'family_id'), F('childIds', 'child_ids', 'arr'), F('area', 'area_id'), F('start', 'start_at', 'ts'), F('end', 'end_at', 'ts'), F('hours'), F('careType', 'care_type'), F('urgent', 'urgent', 'bool'), F('status'), F('cgId', 'cg_id'), F('prevCgIds', 'prev_cg_ids', 'arr'), F('channel'), F('visitCode', 'visit_code'), F('codeAttempts', 'code_attempts', 'num', true), F('price', 'price', 'num'), F('payout', 'payout', 'num'), F('notes', 'notes', 'str'), F('flags', 'flags', 'obj'), F('log', 'log', 'arr'), F('checklist'), F('assignedAt', 'assigned_at', 'ts'), F('assignedBy', 'assigned_by'), F('enRouteAt', 'en_route_at', 'ts'), F('eta', 'eta', 'ts'), F('checkInAt', 'check_in_at', 'ts'), F('completedAt', 'completed_at', 'ts'), F('cancelledAt', 'cancelled_at', 'ts'), F('cancelReason', 'cancel_reason'), F('cancelledBy', 'cancelled_by'), F('rating'), F('review'), F('ratedAt', 'rated_at', 'ts'), F('createdAt', 'created_at', 'ts')] },
    tickets: { table: 'tickets', fields: [F('id'), F('createdAt', 'created_at', 'ts'), F('channel'), F('from', 'from_role'), F('fromName', 'from_name', 'str'), F('familyId', 'family_id'), F('cgId', 'cg_id'), F('bookingId', 'booking_id'), F('type'), F('priority'), F('status'), F('subject', 'subject', 'str'), F('messages', 'messages', 'arr'), F('firstResponseAt', 'first_response_at', 'ts'), F('resolvedAt', 'resolved_at', 'ts')] },
    payouts: { table: 'payouts', fields: [F('id'), F('cgId', 'cg_id'), F('weekStart', 'week_start', 'ts'), F('amount', 'amount', 'num'), F('visits', 'visits', 'num'), F('paidAt', 'paid_at', 'ts'), F('ref', 'ref', 'str')] },
    leaves: { table: 'leaves', deletable: true, fields: [F('id'), F('cgId', 'cg_id'), F('from', 'from_at', 'ts'), F('to', 'to_at', 'ts'), F('reason', 'reason', 'str'), F('createdAt', 'created_at', 'ts')] },
    events: { table: 'events', fields: [F('id'), F('t', 't', 'ts'), F('kind', 'kind', 'str'), F('tone', 'tone', 'str'), F('text', 'text', 'str'), F('sub', 'sub', 'str'), F('ref')] },
  };
  const ORDER = ['areas', 'caregivers', 'families', 'applicants', 'bookings', 'tickets', 'payouts', 'leaves', 'events'];
  const DEFAULT_SETTINGS = {
    brandName: 'CareOps', timezone: 'Asia/Kolkata', currency: 'INR', supportPhone: '',
    pricing: { 3: 899, 6: 1599, 9: 2199 }, urgentFee: 149, newbornFee: 199, siblingFee: 249, extraHourRate: 299,
    payoutPerHour: 115, travelAllowance: 60, fiveStarBonus: 50,
    maxHoursPerDay: 10, bufferMin: 15, maxTravelMin: 45, lateThresholdMin: 10, utilizationCap: 0.8, cgWeeklyHours: 40,
    weights: { continuity: 1, proximity: 1, rating: 1, fairness: 1 },
  };

  const toIso = (ms) => (ms == null || !isFinite(ms) ? null : new Date(ms).toISOString());
  const toMs = (v) => (v == null ? null : typeof v === 'number' ? v : Date.parse(v));
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function toRow(e, spec) {
    const row = {};
    for (const f of spec.fields) {
      if (f.ro) continue;
      let v = e[f.js];
      if (f.kind === 'ts') v = toIso(v);
      else if (f.kind === 'arr') v = Array.isArray(v) ? v : [];
      else if (f.kind === 'obj') v = v && typeof v === 'object' ? v : {};
      else if (f.kind === 'str') v = v == null ? '' : String(v);
      else if (f.kind === 'num') v = v == null || !isFinite(v) ? 0 : Number(v);
      else if (f.kind === 'bool') v = !!v;
      else if (v === undefined) v = null;
      row[f.col] = v;
    }
    return row;
  }
  function fromRow(r, spec) {
    const e = {};
    for (const f of spec.fields) {
      let v = r[f.col];
      if (f.kind === 'ts') v = toMs(v);
      else if (f.kind === 'arr') v = Array.isArray(v) ? v : [];
      else if (f.kind === 'obj') v = v && typeof v === 'object' ? v : {};
      else if (f.kind === 'num') v = v == null ? 0 : Number(v);
      else if (f.kind === 'plain' && typeof v === 'string' && (f.col === 'hours' || f.col === 'lat' || f.col === 'lon')) v = Number(v);
      e[f.js] = v === undefined ? null : v;
    }
    return e;
  }

  const Sync = (SN.sync = { status: 'idle', lastOk: 0, error: null, listeners: new Set(), onConflict: null, onFatal: null });
  const snap = {};
  const lastSeen = {};
  let settingsSnap = { json: '', version: 0 };
  let pushing = null, again = false, polling = false;
  const notify = () => { for (const fn of Sync.listeners) { try { fn(Sync); } catch (e) { /* ignore */ } } };
  const setStatus = (s, err) => { Sync.status = s; Sync.error = err || null; if (s === 'idle') Sync.lastOk = Date.now(); notify(); };
  const db = () => B.client;
  async function q(builder) {
    const { data, error } = await builder;
    if (error) throw B.error(error);
    return data;
  }
  function record(key, entity, version) {
    const spec = SPECS[key];
    snap[key].set(entity.id, { json: canon(toRow(entity, spec)), version });
  }
  function maxTs(rows, prev) {
    let m = prev || '';
    for (const r of rows) if (r.updated_at && r.updated_at > m) m = r.updated_at;
    return m;
  }

  async function selectAll(table, filter) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let b = db().from(table).select('*');
      if (filter) b = filter(b);
      const rows = await q(b.order('id').range(from, from + 999));
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  }

  Sync.loadAll = async function () {
    const state = Store.blank();
    const sRow = await q(db().from('settings').select('*').eq('id', 1).maybeSingle());
    state.settings = Object.assign({}, DEFAULT_SETTINGS, sRow ? sRow.data : {});
    state.settings.pricing = Object.assign({}, DEFAULT_SETTINGS.pricing, state.settings.pricing);
    state.settings.weights = Object.assign({}, DEFAULT_SETTINGS.weights, state.settings.weights);
    settingsSnap = { json: canon(sRow ? sRow.data : {}), version: sRow ? sRow.version : 0 };
    const sinceBookings = new Date(Date.now() - 400 * 86400000).toISOString();
    const sinceEvents = new Date(Date.now() - 30 * 86400000).toISOString();
    for (const key of ORDER) {
      const spec = SPECS[key];
      const filter = key === 'bookings' ? (b) => b.gte('start_at', sinceBookings) : key === 'events' ? (b) => b.gte('t', sinceEvents) : null;
      const rows = await selectAll(spec.table, filter);
      snap[key] = new Map();
      state[key] = rows.map((r) => { const e = fromRow(r, spec); record(key, e, r.version); return e; });
      lastSeen[key] = maxTs(rows, '');
    }
    setStatus('idle');
    return state;
  };

  function dirtyTables() {
    const st = Store.state;
    if (!st) return [];
    const out = [];
    for (const key of ORDER) {
      const spec = SPECS[key], s = snap[key];
      if (!s) continue;
      let dirty = s.size !== st[key].length;
      if (!dirty) for (const e of st[key]) { const p = s.get(e.id); if (!p || p.json !== canon(toRow(e, spec))) { dirty = true; break; } }
      if (dirty) out.push(key);
    }
    return out;
  }
  Sync.hasLocalChanges = () => dirtyTables().length > 0 || canon(settingsData()) !== settingsSnap.json;
  function settingsData() { return Store.state ? Store.state.settings : {}; }

  async function refetch(key, id) {
    const spec = SPECS[key];
    const row = await q(db().from(spec.table).select('*').eq('id', id).maybeSingle());
    const list = Store.state[key];
    const i = list.findIndex((x) => x.id === id);
    if (!row) { if (i >= 0) list.splice(i, 1); snap[key].delete(id); return null; }
    const e = fromRow(row, spec);
    if (i >= 0) list[i] = e; else list.push(e);
    record(key, e, row.version);
    return e;
  }

  async function push() {
    const st = Store.state;
    if (!st) return;
    setStatus('saving');
    const conflicts = [];
    try {
      const sJson = canon(st.settings);
      if (sJson !== settingsSnap.json) {
        const rows = settingsSnap.version
          ? await q(db().from('settings').update({ data: st.settings }).eq('id', 1).eq('version', settingsSnap.version).select('version, data'))
          : await q(db().from('settings').insert({ id: 1, data: st.settings }).select('version, data'));
        if (rows.length) settingsSnap = { json: sJson, version: rows[0].version };
        else {
          const fresh = await q(db().from('settings').select('*').eq('id', 1).single());
          st.settings = Object.assign({}, DEFAULT_SETTINGS, fresh.data);
          settingsSnap = { json: canon(fresh.data), version: fresh.version };
          conflicts.push('settings');
        }
      }
      for (const key of ORDER) {
        const spec = SPECS[key], s = snap[key];
        const seen = new Set();
        const inserts = [];
        for (const e of st[key]) {
          seen.add(e.id);
          const row = toRow(e, spec);
          const json = canon(row);
          const prev = s.get(e.id);
          if (!prev) { inserts.push({ e, row, json }); continue; }
          if (prev.json === json) continue;
          const old = JSON.parse(prev.json);
          const patch = {};
          for (const col of Object.keys(row)) if (canon(row[col]) !== canon(old[col])) patch[col] = row[col];
          const res = await q(db().from(spec.table).update(patch).eq('id', e.id).eq('version', prev.version).select('version'));
          if (res.length) s.set(e.id, { json, version: res[0].version });
          else { await refetch(key, e.id); conflicts.push(key + ':' + e.id); }
        }
        if (inserts.length) {
          const res = await q(db().from(spec.table).insert(inserts.map((x) => x.row)).select('id, version'));
          const v = new Map(res.map((r) => [r.id, r.version]));
          for (const x of inserts) s.set(x.e.id, { json: x.json, version: v.get(x.e.id) || 1 });
        }
        if (spec.deletable) {
          for (const id of [...s.keys()]) {
            if (seen.has(id)) continue;
            await q(db().from(spec.table).delete().eq('id', id));
            s.delete(id);
          }
        }
      }
      setStatus('idle');
    } catch (e) {
      setStatus(/reach the server/.test(e.message) ? 'offline' : 'error', e.message);
      if (/access/.test(e.message) && Sync.onFatal) Sync.onFatal(e);
      else if (Sync.onError) Sync.onError(e);
    }
    if (conflicts.length) {
      Store.state.meta.rev++;
      GEO.setAreas(Store.state.areas);
      Store.emit({ remote: true });
      if (Sync.onConflict) Sync.onConflict(conflicts);
    }
  }
  Sync.schedulePush = function () {
    if (pushing) { again = true; return pushing; }
    pushing = push().finally(() => {
      pushing = null;
      if (again) { again = false; Sync.schedulePush(); }
    });
    return pushing;
  };
  Sync.flush = async () => { while (pushing) await pushing; };

  Sync.busy = () => !!pushing || polling;
  // Fetch rows changed elsewhere. o.tables limits it to those tables (live updates say which table changed).
  Sync.poll = async function (o) {
    if (!Store.state || pushing || polling) return false;
    if (Sync.hasLocalChanges()) { Sync.schedulePush(); return false; }
    const only = o && o.tables ? new Set(o.tables) : null;
    const want = (table) => !only || only.has(table);
    polling = true;
    let changed = false;
    try {
      const sRow = want('settings') ? await q(db().from('settings').select('version, data').eq('id', 1).maybeSingle()) : null;
      if (sRow && sRow.version > settingsSnap.version) {
        Store.state.settings = Object.assign({}, DEFAULT_SETTINGS, sRow.data);
        settingsSnap = { json: canon(sRow.data), version: sRow.version };
        changed = true;
      }
      for (const key of ORDER) {
        const spec = SPECS[key], s = snap[key];
        if (!want(spec.table)) continue;
        const since = lastSeen[key] ? new Date(Date.parse(lastSeen[key]) - 3000).toISOString() : '1970-01-01T00:00:00Z';
        const rows = await q(db().from(spec.table).select('*').gt('updated_at', since).order('updated_at').limit(1000));
        lastSeen[key] = maxTs(rows, lastSeen[key]);
        if (!rows.length) continue;
        const list = Store.state[key];
        const index = new Map(list.map((x, i) => [x.id, i]));
        for (const r of rows) {
          const prev = s.get(r.id);
          if (prev && prev.version >= r.version) continue;
          const i = index.get(r.id);
          if (i != null && prev && canon(toRow(list[i], spec)) !== prev.json) continue; // unsaved local edit: the push resolves it
          const e = fromRow(r, spec);
          if (i != null) list[i] = e; else { index.set(r.id, list.length); list.push(e); }
          record(key, e, r.version);
          changed = true;
        }
      }
      for (const key of ORDER.filter((k) => SPECS[k].deletable && want(SPECS[k].table))) {
        const ids = new Set((await q(db().from(SPECS[key].table).select('id'))).map((r) => r.id));
        const list = Store.state[key];
        for (let i = list.length - 1; i >= 0; i--) {
          if (!ids.has(list[i].id) && snap[key].has(list[i].id)) { snap[key].delete(list[i].id); list.splice(i, 1); changed = true; }
        }
      }
      setStatus('idle');
    } catch (e) {
      setStatus(/reach the server/.test(e.message) ? 'offline' : 'error', e.message);
    } finally {
      polling = false;
    }
    if (changed) {
      Store.state.meta.rev++;
      GEO.setAreas(Store.state.areas);
      Store.emit({ remote: true });
    }
    return changed;
  };

  Sync.loadTeam = async function () {
    try { Store.team = await B.rpc('list_team'); } catch (e) { Store.team = null; }
    return Store.team;
  };

  Sync._internals = { SPECS, toRow, fromRow, canon, snap };
})(typeof window !== 'undefined' ? window : globalThis);
