-- =====================================================================================
-- CareOps — database schema, security rules and server functions (Supabase / Postgres)
--
-- Apply once to a new Supabase project:
--   Dashboard → SQL Editor → paste this file → Run      (or: supabase db push)
--
-- Security model
--   * Base tables are readable and writable only by team members (rows in public.staff).
--   * Parents and caregivers never touch tables directly. They call the parent_* and cg_*
--     functions below, which check who is calling and return only that person's data.
--     Caregivers never receive the visit code; it is checked on the server at check-in.
--   * People are linked to a caregiver profile, a family or the team with one-time invite
--     codes created in the ops console, so access never depends on email delivery.
-- =====================================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------- helpers (no table references) -------------------------------------------

create or replace function private.ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$
  select (extract(epoch from t) * 1000)::bigint
$$;

create or replace function private.from_ms(v bigint) returns timestamptz
language sql immutable set search_path = '' as $$
  select to_timestamp(v / 1000.0)
$$;

-- Random code from an alphabet without look-alike characters (no I, O, 0, 1).
create or replace function private.random_code(n int) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := decode(md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text), 'hex');
  result text := '';
begin
  for i in 0 .. least(n, 32) - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

create or replace function private.short_id(prefix text) returns text
language sql volatile set search_path = '' as $$
  select prefix || '-' || private.random_code(6)
$$;

create or replace function private.visit_code() returns text
language sql volatile set search_path = '' as $$
  select lpad((((('x' || substr(md5(gen_random_uuid()::text), 1, 7))::bit(28))::int) % 10000)::text, 4, '0')
$$;

create or replace function private.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.version := old.version + 1;
  return new;
end $$;

create or replace function private.care_type_for(p_months int) returns text
language sql immutable set search_path = '' as $$
  select case when p_months < 6 then 'newborn' when p_months < 18 then 'infant' when p_months < 48 then 'toddler' else 'school' end
$$;

create or replace function private.age_months(p_dob_ms bigint, p_at timestamptz) returns int
language sql immutable set search_path = '' as $$
  select (extract(year from age(p_at::date, private.from_ms(p_dob_ms)::date)) * 12
        + extract(month from age(p_at::date, private.from_ms(p_dob_ms)::date)))::int
$$;

create or replace function private.short_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_name is null or btrim(p_name) = '' then ''
    when strpos(btrim(p_name), ' ') = 0 then btrim(p_name)
    else split_part(btrim(p_name), ' ', 1) || ' ' || left(regexp_replace(btrim(p_name), '^.*\s', ''), 1) || '.'
  end
$$;

create or replace function private.log_item(p_kind text, p_tone text, p_who text, p_text text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('t', private.ms(now()), 'kind', p_kind, 'tone', p_tone, 'who', p_who, 'text', p_text)
$$;

-- ---------- tables ------------------------------------------------------------------

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  role text not null default 'ops' check (role in ('admin', 'ops')),
  created_at timestamptz not null default now()
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.areas (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 2 and 60),
  short text not null default '',
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  status text not null default 'live' check (status in ('live', 'next', 'paused')),
  waitlist int not null default 0 check (waitlist >= 0),
  societies text[] not null default '{}',
  launched_at timestamptz,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.caregivers (
  id text primary key default private.short_id('CG'),
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (length(name) between 2 and 80),
  phone text not null default '',
  email text not null default '',
  area_id text references public.areas (id) on update cascade,
  status text not null default 'active' check (status in ('active', 'inactive')),
  languages text[] not null default '{}',
  skills text[] not null default '{toddler,school}',
  shifts jsonb not null default '[null,[8,20],[8,20],[8,20],[8,20],[8,20],[9,17]]'::jsonb check (jsonb_typeof(shifts) = 'array'),
  shift_type text not null default 'full',
  urgent_opt_in boolean not null default true,
  experience_years int not null default 0 check (experience_years between 0 and 60),
  age int check (age between 16 and 90),
  hue int not null default 24,
  verification jsonb not null default '{}'::jsonb,
  notes text not null default '',
  applicant_id text,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.families (
  id text primary key default private.short_id('FM'),
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (length(name) between 2 and 80),
  partner text not null default '',
  phone text not null default '',
  email text not null default '',
  area_id text references public.areas (id) on update cascade,
  society text not null default '',
  address text not null default '',
  language text not null default 'English',
  source text not null default '',
  notes text not null default '',
  children jsonb not null default '[]'::jsonb check (jsonb_typeof(children) = 'array'),
  preferred_cg_ids text[] not null default '{}',
  blocked_cg_ids text[] not null default '{}',
  hue int not null default 24,
  joined_at timestamptz not null default now(),
  contacted_at timestamptz,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.bookings (
  id text primary key default private.short_id('BK'),
  family_id text not null references public.families (id),
  child_ids text[] not null default '{}',
  area_id text references public.areas (id) on update cascade,
  start_at timestamptz not null,
  end_at timestamptz not null,
  hours numeric(4, 1) not null check (hours > 0 and hours <= 14),
  care_type text not null default 'toddler' check (care_type in ('newborn', 'infant', 'toddler', 'school')),
  urgent boolean not null default false,
  status text not null default 'unassigned' check (status in ('unassigned', 'assigned', 'en_route', 'checked_in', 'completed', 'cancelled')),
  cg_id text references public.caregivers (id),
  prev_cg_ids text[] not null default '{}',
  channel text not null default 'app' check (channel in ('app', 'whatsapp', 'call')),
  visit_code text not null default private.visit_code() check (visit_code ~ '^[0-9]{4}$'),
  code_attempts int not null default 0,
  price int not null default 0 check (price >= 0),
  payout int not null default 0 check (payout >= 0),
  notes text not null default '',
  flags jsonb not null default '{}'::jsonb,
  log jsonb not null default '[]'::jsonb check (jsonb_typeof(log) = 'array'),
  checklist jsonb,
  assigned_at timestamptz,
  assigned_by text,
  en_route_at timestamptz,
  eta timestamptz,
  check_in_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  cancelled_by text,
  rating int check (rating between 1 and 5),
  review text,
  rated_at timestamptz,
  created_at timestamptz not null default now(),
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp(),
  check (end_at > start_at)
);

create table public.applicants (
  id text primary key default private.short_id('AP'),
  name text not null check (length(name) between 2 and 80),
  phone text not null default '',
  email text not null default '',
  area_id text references public.areas (id) on update cascade,
  source text not null default 'Walk-in',
  applied_at timestamptz not null default now(),
  stage text not null default 'screen' check (stage in ('screen', 'id', 'skills', 'police', 'training', 'active', 'rejected', 'withdrawn')),
  stage_at timestamptz not null default now(),
  history jsonb not null default '[]'::jsonb,
  languages text[] not null default '{}',
  experience_years int not null default 0,
  age int,
  modules jsonb not null default '{}'::jsonb,
  test jsonb,
  reason text,
  failed_at text,
  notes text not null default '',
  activated_at timestamptz,
  caregiver_id text,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.tickets (
  id text primary key default private.short_id('TK'),
  created_at timestamptz not null default now(),
  channel text not null default 'app' check (channel in ('app', 'whatsapp', 'call')),
  from_role text not null default 'parent' check (from_role in ('parent', 'caregiver', 'ops')),
  from_name text not null default '',
  family_id text references public.families (id),
  cg_id text references public.caregivers (id),
  booking_id text references public.bookings (id),
  type text not null default 'request',
  priority text not null default 'normal' check (priority in ('high', 'normal', 'low')),
  status text not null default 'open' check (status in ('open', 'pending', 'resolved')),
  subject text not null default '',
  messages jsonb not null default '[]'::jsonb check (jsonb_typeof(messages) = 'array'),
  first_response_at timestamptz,
  resolved_at timestamptz,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.payouts (
  id text primary key default private.short_id('PO'),
  cg_id text not null references public.caregivers (id),
  week_start timestamptz not null,
  amount int not null check (amount >= 0),
  visits int not null default 0,
  paid_at timestamptz not null default now(),
  ref text not null default '',
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp(),
  unique (cg_id, week_start)
);

create table public.leaves (
  id text primary key default private.short_id('LV'),
  cg_id text not null references public.caregivers (id),
  from_at timestamptz not null,
  to_at timestamptz not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp(),
  check (to_at > from_at)
);

create table public.events (
  id text primary key default private.short_id('EV'),
  t timestamptz not null default now(),
  kind text not null default 'info',
  tone text not null default 'info',
  text text not null,
  sub text not null default '',
  ref jsonb,
  version int not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);

create table public.invites (
  code text primary key,
  kind text not null check (kind in ('staff', 'caregiver', 'family')),
  target_id text,
  role text not null default 'ops' check (role in ('admin', 'ops')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);

create table private.attempts (
  user_id uuid not null,
  kind text not null,
  at timestamptz not null default now()
);

create index bookings_start_idx on public.bookings (start_at);
create index bookings_family_idx on public.bookings (family_id);
create index bookings_cg_idx on public.bookings (cg_id);
create index bookings_updated_idx on public.bookings (updated_at);
create index tickets_updated_idx on public.tickets (updated_at);
create index tickets_family_idx on public.tickets (family_id);
create index tickets_cg_idx on public.tickets (cg_id);
create index families_updated_idx on public.families (updated_at);
create index caregivers_updated_idx on public.caregivers (updated_at);
create index applicants_updated_idx on public.applicants (updated_at);
create index payouts_updated_idx on public.payouts (updated_at);
create index events_t_idx on public.events (t);
create index attempts_idx on private.attempts (user_id, kind, at);

-- ---------- helpers that read tables ------------------------------------------------

create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid())
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role = 'admin')
$$;

create or replace function private.my_family_id() returns text
language sql stable security definer set search_path = '' as $$
  select f.id from public.families f where f.user_id = auth.uid()
$$;

create or replace function private.my_caregiver_id() returns text
language sql stable security definer set search_path = '' as $$
  select c.id from public.caregivers c where c.user_id = auth.uid()
$$;

create or replace function private.setting_num(p_key text, p_fallback numeric) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.data #>> string_to_array(p_key, '.'))::numeric from public.settings s where s.id = 1), p_fallback)
$$;

create or replace function private.setting_text(p_key text, p_fallback text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select nullif(s.data #>> string_to_array(p_key, '.'), '') from public.settings s where s.id = 1), p_fallback)
$$;

create or replace function private.price_for(p_hours numeric, p_urgent boolean, p_care text, p_kids int) returns int
language sql stable security definer set search_path = '' as $$
  select (private.setting_num('pricing.' || trim(to_char(p_hours, 'FM999')), 0)
        + case when p_urgent then private.setting_num('urgentFee', 0) else 0 end
        + case when p_care = 'newborn' then private.setting_num('newbornFee', 0) else 0 end
        + greatest(0, coalesce(p_kids, 1) - 1) * private.setting_num('siblingFee', 0))::int
$$;

create or replace function private.add_event(p_kind text, p_tone text, p_text text, p_sub text, p_ref jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.events (kind, tone, text, sub, ref) values (p_kind, p_tone, p_text, coalesce(p_sub, ''), p_ref)
$$;

-- Simple per-user rate limit. Callers must not raise afterwards, or the attempt is rolled back.
create or replace function private.over_limit(p_kind text, p_max int, p_window interval) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  select count(*) into n from private.attempts a where a.user_id = auth.uid() and a.kind = p_kind and a.at > now() - p_window;
  if n >= p_max then return true; end if;
  insert into private.attempts (user_id, kind) values (auth.uid(), p_kind);
  delete from private.attempts a where a.at < now() - interval '2 days';
  return false;
end $$;

create or replace function private.ticket_json(t public.tickets) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'subject', t.subject, 'status', t.status, 'bookingId', t.booking_id,
    'createdAt', private.ms(t.created_at), 'updatedAt', private.ms(t.updated_at), 'messages', t.messages)
$$;

create or replace function private.cg_public_json(p_cg_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'hue', c.hue, 'languages', to_jsonb(c.languages),
    'experienceYears', c.experience_years, 'rating', st.rating, 'visits', st.visits,
    'idVerified', (c.verification ->> 'idAt') is not null,
    'policeVerified', (c.verification ->> 'policeAt') is not null,
    'trainingHours', case when jsonb_typeof(c.verification -> 'trainingHours') = 'number'
                          then (c.verification ->> 'trainingHours')::numeric else 0 end)
  from public.caregivers c
  left join lateral (
    select round(avg(x.rating)::numeric, 2) as rating, count(*) as visits
    from public.bookings x where x.cg_id = c.id and x.status = 'completed'
  ) st on true
  where c.id = p_cg_id
$$;

create or replace function private.parent_booking_json(b public.bookings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'childIds', to_jsonb(b.child_ids), 'area', b.area_id,
    'start', private.ms(b.start_at), 'end', private.ms(b.end_at), 'hours', b.hours, 'careType', b.care_type, 'urgent', b.urgent,
    'status', b.status, 'price', b.price, 'notes', b.notes, 'createdAt', private.ms(b.created_at),
    'assignedAt', private.ms(b.assigned_at), 'enRouteAt', private.ms(b.en_route_at), 'eta', private.ms(b.eta),
    'checkInAt', private.ms(b.check_in_at), 'completedAt', private.ms(b.completed_at),
    'cancelledAt', private.ms(b.cancelled_at), 'cancelReason', b.cancel_reason, 'cancelledBy', b.cancelled_by,
    'rating', b.rating, 'review', b.review, 'ratedAt', private.ms(b.rated_at), 'checklist', b.checklist,
    'needsBackup', coalesce((b.flags ->> 'needsBackup')::boolean, false),
    'visitCode', case when b.status in ('unassigned', 'assigned', 'en_route') then b.visit_code end,
    'caregiver', case when b.cg_id is not null then private.cg_public_json(b.cg_id) end)
$$;

create or replace function private.cg_visit_json(b public.bookings) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'start', private.ms(b.start_at), 'end', private.ms(b.end_at), 'hours', b.hours, 'careType', b.care_type,
    'status', b.status, 'notes', b.notes, 'area', b.area_id, 'areaName', (select a.name from public.areas a where a.id = b.area_id),
    'eta', private.ms(b.eta), 'enRouteAt', private.ms(b.en_route_at), 'checkInAt', private.ms(b.check_in_at),
    'completedAt', private.ms(b.completed_at), 'payout', b.payout, 'checklist', b.checklist, 'rating', b.rating,
    'codeLocked', b.code_attempts >= 5,
    'family', (select jsonb_build_object('name', private.short_name(f.name), 'society', f.society, 'address', f.address,
                 'notes', f.notes, 'language', f.language) from public.families f where f.id = b.family_id),
    'children', coalesce((select jsonb_agg(jsonb_build_object('name', e ->> 'name', 'dob', (e ->> 'dob')::bigint))
                 from public.families f, jsonb_array_elements(f.children) e
                 where f.id = b.family_id and (e ->> 'id') = any (b.child_ids)), '[]'::jsonb))
$$;

-- ---------- row-level security ------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['settings', 'areas', 'caregivers', 'families', 'bookings', 'applicants', 'tickets', 'payouts', 'leaves', 'events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "team members manage %1$s" on public.%1$I for all to authenticated using (private.is_staff()) with check (private.is_staff())', t);
    execute format('create trigger touch_%1$s before update on public.%1$I for each row execute function private.touch_row()', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

alter table public.staff enable row level security;
create policy "team members see the team" on public.staff for select to authenticated using (private.is_staff());
revoke all on public.staff from anon, authenticated;
grant select on public.staff to authenticated;

alter table public.invites enable row level security;
create policy "team members see invites" on public.invites for select to authenticated using (private.is_staff());
revoke all on public.invites from anon, authenticated;
grant select on public.invites to authenticated;

-- ---------- functions for every app ---------------------------------------------------

create or replace function public.get_public_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'short', a.short, 'status', a.status) order by a.name)
                       from public.areas a where a.status in ('live', 'next')), '[]'::jsonb),
    'pricing', coalesce((select s.data -> 'pricing' from public.settings s where s.id = 1), '{}'::jsonb),
    'urgentFee', private.setting_num('urgentFee', 0),
    'newbornFee', private.setting_num('newbornFee', 0),
    'siblingFee', private.setting_num('siblingFee', 0),
    'timezone', private.setting_text('timezone', 'Asia/Kolkata'),
    'brand', private.setting_text('brandName', 'CareOps'),
    'supportPhone', private.setting_text('supportPhone', ''))
$$;

create or replace function public.get_my_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('signedIn', false); end if;
  return jsonb_build_object(
    'signedIn', true, 'userId', uid,
    'email', (select u.email from auth.users u where u.id = uid),
    'staffRole', (select s.role from public.staff s where s.user_id = uid),
    'caregiverId', (select c.id from public.caregivers c where c.user_id = uid),
    'familyId', (select f.id from public.families f where f.user_id = uid));
end $$;

create or replace function public.redeem_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  inv public.invites;
  v_email text;
begin
  if uid is null then return jsonb_build_object('ok', false, 'error', 'Please sign in first.'); end if;
  if private.over_limit('invite', 10, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'Too many attempts. Please wait an hour and try again.');
  end if;
  if length(v_code) = 8 then v_code := left(v_code, 4) || '-' || right(v_code, 4); end if;
  select * into inv from public.invites i where i.code = v_code and i.used_at is null and i.expires_at > now() for update;
  if inv.code is null then return jsonb_build_object('ok', false, 'error', 'That code is not valid or has expired. Ask your coordinator for a new one.'); end if;
  select u.email into v_email from auth.users u where u.id = uid;
  if inv.kind = 'staff' then
    insert into public.staff (user_id, email, role) values (uid, coalesce(v_email, ''), inv.role)
    on conflict (user_id) do update set role = case when public.staff.role = 'admin' then 'admin' else excluded.role end;
    perform private.add_event('team', 'good', coalesce(v_email, 'A teammate') || ' joined the team', inv.role, null);
  elsif inv.kind = 'caregiver' then
    if exists (select 1 from public.caregivers c where c.user_id = uid) then
      return jsonb_build_object('ok', false, 'error', 'This account is already linked to a caregiver profile.');
    end if;
    update public.caregivers c set user_id = uid, email = case when c.email = '' then coalesce(v_email, '') else c.email end
    where c.id = inv.target_id and c.user_id is null;
    if not found then return jsonb_build_object('ok', false, 'error', 'That caregiver profile is already linked to another account.'); end if;
    perform private.add_event('caregiver', 'good', (select c.name from public.caregivers c where c.id = inv.target_id) || ' signed in to the caregiver app', '', jsonb_build_object('type', 'caregiver', 'id', inv.target_id));
  else
    if exists (select 1 from public.families f where f.user_id = uid) then
      return jsonb_build_object('ok', false, 'error', 'This account already has a family profile.');
    end if;
    update public.families f set user_id = uid, email = case when f.email = '' then coalesce(v_email, '') else f.email end
    where f.id = inv.target_id and f.user_id is null;
    if not found then return jsonb_build_object('ok', false, 'error', 'That family is already linked to another account.'); end if;
    perform private.add_event('family', 'good', (select f.name from public.families f where f.id = inv.target_id) || ' joined the parent app', '', jsonb_build_object('type', 'family', 'id', inv.target_id));
  end if;
  update public.invites i set used_by = uid, used_at = now() where i.code = inv.code;
  return jsonb_build_object('ok', true, 'kind', inv.kind, 'id', coalesce(inv.target_id, uid::text));
end $$;

-- ---------- team functions (ops console) --------------------------------------------

create or replace function public.create_invite(p_kind text, p_target_id text default null, p_role text default 'ops') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_code text; v_exp timestamptz := now() + interval '7 days';
begin
  if not private.is_staff() then raise exception 'Only team members can create invite codes.'; end if;
  if p_kind not in ('staff', 'caregiver', 'family') then raise exception 'Unknown invite type.'; end if;
  if p_kind = 'staff' then
    if not private.is_admin() then raise exception 'Only admins can invite teammates.'; end if;
    if p_role not in ('admin', 'ops') then raise exception 'Unknown role.'; end if;
  elsif p_kind = 'caregiver' then
    if not exists (select 1 from public.caregivers c where c.id = p_target_id) then raise exception 'Caregiver not found.'; end if;
    if exists (select 1 from public.caregivers c where c.id = p_target_id and c.user_id is not null) then raise exception 'This caregiver is already using the app.'; end if;
  else
    if not exists (select 1 from public.families f where f.id = p_target_id) then raise exception 'Family not found.'; end if;
    if exists (select 1 from public.families f where f.id = p_target_id and f.user_id is not null) then raise exception 'This family is already using the app.'; end if;
  end if;
  if p_target_id is not null then
    delete from public.invites i where i.kind = p_kind and i.target_id = p_target_id and i.used_at is null;
  end if;
  loop
    v_code := private.random_code(4) || '-' || private.random_code(4);
    exit when not exists (select 1 from public.invites i where i.code = v_code);
  end loop;
  insert into public.invites (code, kind, target_id, role, created_by, expires_at)
  values (v_code, p_kind, p_target_id, case when p_kind = 'staff' then p_role else 'ops' end, auth.uid(), v_exp);
  return jsonb_build_object('code', v_code, 'expiresAt', private.ms(v_exp));
end $$;

create or replace function public.revoke_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Only team members can revoke invites.'; end if;
  delete from public.invites i where i.code = p_code and i.used_at is null;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.list_team() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Only team members can see the team.'; end if;
  return jsonb_build_object(
    'members', coalesce((select jsonb_agg(jsonb_build_object('userId', s.user_id, 'email', s.email, 'role', s.role, 'createdAt', private.ms(s.created_at)) order by s.created_at)
                         from public.staff s), '[]'::jsonb),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'kind', i.kind, 'targetId', i.target_id, 'role', i.role,
                           'createdAt', private.ms(i.created_at), 'expiresAt', private.ms(i.expires_at)) order by i.created_at desc)
                         from public.invites i where i.used_at is null and i.expires_at > now()), '[]'::jsonb),
    'appUsers', jsonb_build_object(
      'caregivers', coalesce((select jsonb_agg(c.id) from public.caregivers c where c.user_id is not null), '[]'::jsonb),
      'families', coalesce((select jsonb_agg(f.id) from public.families f where f.user_id is not null), '[]'::jsonb)));
end $$;

create or replace function public.remove_team_member(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins can remove teammates.'; end if;
  if (select s.role from public.staff s where s.user_id = p_user_id) = 'admin'
     and (select count(*) from public.staff s where s.role = 'admin') <= 1 then
    raise exception 'You cannot remove the last admin.';
  end if;
  delete from public.staff s where s.user_id = p_user_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.unlink_app_account(p_kind text, p_target_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Only team members can do this.'; end if;
  if p_kind = 'caregiver' then update public.caregivers c set user_id = null where c.id = p_target_id;
  elsif p_kind = 'family' then update public.families f set user_id = null where f.id = p_target_id;
  else raise exception 'Unknown account type.'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Run once in the SQL editor to make the first admin (the private schema is not reachable from the apps):
--   select private.make_admin('you@example.com');
create or replace function private.make_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  select u.id into uid from auth.users u where lower(u.email) = lower(btrim(p_email));
  if uid is null then return 'No account with that email yet. Sign up in the ops console first, then run this again.'; end if;
  insert into public.staff (user_id, email, role) values (uid, lower(btrim(p_email)), 'admin')
  on conflict (user_id) do update set role = 'admin';
  return 'Done: ' || p_email || ' is now an admin.';
end $$;

-- ---------- parent app --------------------------------------------------------------

create or replace function public.parent_get_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); fam public.families;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  select * into fam from public.families f where f.user_id = uid;
  return jsonb_build_object(
    'email', (select u.email from auth.users u where u.id = uid),
    'suggestedName', (select left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 80) from auth.users u where u.id = uid),
    'config', public.get_public_config(),
    'family', case when fam.id is null then null else jsonb_build_object(
      'id', fam.id, 'name', fam.name, 'partner', fam.partner, 'phone', fam.phone, 'area', fam.area_id,
      'society', fam.society, 'address', fam.address, 'language', fam.language, 'notes', fam.notes,
      'children', fam.children, 'preferredCgIds', to_jsonb(fam.preferred_cg_ids)) end,
    'bookings', case when fam.id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.parent_booking_json(b) order by b.start_at desc)
      from public.bookings b
      where b.family_id = fam.id and (b.start_at > now() - interval '120 days' or b.status not in ('completed', 'cancelled'))), '[]'::jsonb) end,
    'caregivers', case when fam.id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.cg_public_json(x.cg_id) || jsonb_build_object('visitsWithUs', x.n) order by x.n desc)
      from (select b.cg_id, count(*) as n from public.bookings b
            where b.family_id = fam.id and b.status = 'completed' and b.cg_id is not null group by b.cg_id) x), '[]'::jsonb) end,
    'tickets', case when fam.id is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.ticket_json(t) order by t.updated_at desc)
      from public.tickets t where t.family_id = fam.id and t.from_role = 'parent' and t.created_at > now() - interval '90 days'), '[]'::jsonb) end);
end $$;

create or replace function public.parent_save_profile(p_profile jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_name text := left(btrim(coalesce(p_profile ->> 'name', '')), 80);
  v_area text := nullif(btrim(coalesce(p_profile ->> 'area', '')), '');
  fid text;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  if length(v_name) < 2 then raise exception 'Please enter your name.'; end if;
  if v_area is null or not exists (select 1 from public.areas a where a.id = v_area and a.status = 'live') then
    raise exception 'Please pick an area we currently serve.';
  end if;
  select f.id into fid from public.families f where f.user_id = uid;
  if fid is null then
    insert into public.families (user_id, name, partner, phone, email, area_id, society, address, language, notes, source, hue)
    values (uid, v_name,
            left(btrim(coalesce(p_profile ->> 'partner', '')), 80),
            left(btrim(coalesce(p_profile ->> 'phone', '')), 20),
            coalesce((select u.email from auth.users u where u.id = uid), ''),
            v_area,
            left(btrim(coalesce(p_profile ->> 'society', '')), 80),
            left(btrim(coalesce(p_profile ->> 'address', '')), 240),
            left(coalesce(nullif(btrim(p_profile ->> 'language'), ''), 'English'), 20),
            left(btrim(coalesce(p_profile ->> 'notes', '')), 500),
            'Parent app', floor(random() * 360)::int)
    returning id into fid;
    perform private.add_event('family', 'info', v_name || ' joined from the parent app',
      (select a.name from public.areas a where a.id = v_area), jsonb_build_object('type', 'family', 'id', fid));
  else
    update public.families f set
      name = v_name,
      partner = left(btrim(coalesce(p_profile ->> 'partner', f.partner)), 80),
      phone = left(btrim(coalesce(p_profile ->> 'phone', f.phone)), 20),
      area_id = v_area,
      society = left(btrim(coalesce(p_profile ->> 'society', f.society)), 80),
      address = left(btrim(coalesce(p_profile ->> 'address', f.address)), 240),
      language = left(coalesce(nullif(btrim(p_profile ->> 'language'), ''), f.language), 20),
      notes = left(btrim(coalesce(p_profile ->> 'notes', f.notes)), 500)
    where f.id = fid;
  end if;
  return jsonb_build_object('id', fid);
end $$;

create or replace function public.parent_save_child(p_child jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fid text := private.my_family_id();
  kids jsonb;
  v_id text := nullif(btrim(coalesce(p_child ->> 'id', '')), '');
  v_name text := left(btrim(coalesce(p_child ->> 'name', '')), 40);
  v_dob bigint;
  idx int;
begin
  if fid is null then raise exception 'Please complete your family profile first.'; end if;
  if length(v_name) < 1 then raise exception 'Please enter the child''s name.'; end if;
  begin
    v_dob := (p_child ->> 'dob')::bigint;
  exception when others then
    v_dob := null;
  end;
  if v_dob is null or private.from_ms(v_dob) > now() or private.from_ms(v_dob) < now() - interval '14 years' then
    raise exception 'Please enter a valid date of birth (children up to 14 years old).';
  end if;
  select f.children into kids from public.families f where f.id = fid for update;
  if v_id is null then
    if jsonb_array_length(kids) >= 8 then raise exception 'You can add up to 8 children.'; end if;
    v_id := private.short_id('CH');
    kids := kids || jsonb_build_array(jsonb_build_object('id', v_id, 'name', v_name, 'dob', v_dob));
  else
    select (o.n - 1)::int into idx from jsonb_array_elements(kids) with ordinality as o(e, n) where o.e ->> 'id' = v_id;
    if idx is null then raise exception 'Child not found.'; end if;
    kids := jsonb_set(kids, array[idx::text], jsonb_build_object('id', v_id, 'name', v_name, 'dob', v_dob));
  end if;
  update public.families f set children = kids where f.id = fid;
  return jsonb_build_object('id', v_id, 'children', kids);
end $$;

create or replace function public.parent_remove_child(p_child_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare fid text := private.my_family_id(); kids jsonb;
begin
  if fid is null then raise exception 'Please complete your family profile first.'; end if;
  if exists (select 1 from public.bookings b where b.family_id = fid and p_child_id = any (b.child_ids)
             and b.status in ('unassigned', 'assigned', 'en_route', 'checked_in')) then
    raise exception 'This child has an upcoming booking. Cancel it first.';
  end if;
  select coalesce(jsonb_agg(e), '[]'::jsonb) into kids
  from public.families f, jsonb_array_elements(f.children) e where f.id = fid and e ->> 'id' <> p_child_id;
  update public.families f set children = kids where f.id = fid;
  return jsonb_build_object('children', kids);
end $$;

create or replace function public.parent_request_booking(p_child_ids text[], p_start timestamptz, p_hours numeric,
  p_notes text default '', p_preferred_cg_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fam public.families;
  tz text := private.setting_text('timezone', 'Asia/Kolkata');
  v_end timestamptz;
  local_start timestamp;
  local_end timestamp;
  kids jsonb;
  youngest int;
  v_care text;
  v_urgent boolean;
  v_price int;
  bid text;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  select * into fam from public.families f where f.user_id = auth.uid();
  if fam.id is null then raise exception 'Please complete your family profile first.'; end if;
  if not exists (select 1 from public.areas a where a.id = fam.area_id and a.status = 'live') then
    raise exception 'We are not taking bookings in your area yet.';
  end if;
  if p_hours is null or p_hours not in (3, 6, 9) then raise exception 'Please choose 3, 6 or 9 hours.'; end if;
  if p_child_ids is null or cardinality(p_child_ids) = 0 then raise exception 'Please choose who needs care.'; end if;
  select coalesce(jsonb_agg(e), '[]'::jsonb) into kids from jsonb_array_elements(fam.children) e where e ->> 'id' = any (p_child_ids);
  if jsonb_array_length(kids) <> cardinality(p_child_ids) then raise exception 'Please choose children from your profile.'; end if;
  if p_start is null or p_start < now() + interval '45 minutes' then
    raise exception 'Please choose a start time at least 45 minutes from now.';
  end if;
  if p_start > now() + interval '30 days' then raise exception 'You can book up to 30 days ahead.'; end if;
  v_end := p_start + make_interval(mins => (p_hours * 60)::int);
  local_start := p_start at time zone tz;
  local_end := v_end at time zone tz;
  if local_start::time < time '07:00' or local_end::time > time '22:00' or local_end::date <> local_start::date then
    raise exception 'Visits run between 7 AM and 10 PM.';
  end if;
  if exists (select 1 from public.bookings b where b.family_id = fam.id and b.status <> 'cancelled'
             and b.start_at < v_end and b.end_at > p_start) then
    raise exception 'You already have a booking at that time.';
  end if;
  if (select count(*) from public.bookings b where b.family_id = fam.id and b.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many requests in the last hour. Please message us instead.';
  end if;
  select min(private.age_months((e ->> 'dob')::bigint, p_start)) into youngest from jsonb_array_elements(kids) e;
  v_care := private.care_type_for(coalesce(youngest, 24));
  v_urgent := p_start - now() < interval '12 hours';
  v_price := private.price_for(p_hours, v_urgent, v_care, cardinality(p_child_ids));
  insert into public.bookings (family_id, child_ids, area_id, start_at, end_at, hours, care_type, urgent, channel, price, notes)
  values (fam.id, p_child_ids, fam.area_id, p_start, v_end, p_hours, v_care, v_urgent, 'app', v_price, left(btrim(coalesce(p_notes, '')), 300))
  returning id into bid;
  if p_preferred_cg_id is not null
     and exists (select 1 from public.caregivers c where c.id = p_preferred_cg_id and c.status = 'active')
     and not (p_preferred_cg_id = any (fam.preferred_cg_ids)) then
    update public.families f
    set preferred_cg_ids = array_append(f.preferred_cg_ids, p_preferred_cg_id),
        blocked_cg_ids = array_remove(f.blocked_cg_ids, p_preferred_cg_id)
    where f.id = fam.id;
  end if;
  return jsonb_build_object('id', bid, 'price', v_price, 'careType', v_care, 'urgent', v_urgent);
end $$;

create or replace function public.parent_cancel_booking(p_booking_id text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings x where x.id = p_booking_id and x.family_id = private.my_family_id() for update;
  if b.id is null then raise exception 'Booking not found.'; end if;
  if b.status not in ('unassigned', 'assigned', 'en_route') then
    raise exception 'This visit has already started or ended. Please message us.';
  end if;
  update public.bookings x set status = 'cancelled', cancelled_at = now(), cancelled_by = 'parent',
    cancel_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Plans changed'), 120),
    flags = x.flags || '{"needsBackup": false}'::jsonb
  where x.id = b.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.parent_rate_visit(p_booking_id text, p_stars int, p_review text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Please pick 1 to 5 stars.'; end if;
  update public.bookings x set rating = p_stars, review = left(btrim(coalesce(p_review, '')), 500), rated_at = now()
  where x.id = p_booking_id and x.family_id = private.my_family_id() and x.status = 'completed' and x.rating is null;
  if not found then raise exception 'This visit cannot be rated (it may already have a rating).'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.parent_send_message(p_ticket_id text, p_subject text, p_text text, p_booking_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fid text := private.my_family_id();
  v_text text := left(btrim(coalesce(p_text, '')), 1000);
  tid text;
begin
  if fid is null then raise exception 'Please complete your family profile first.'; end if;
  if length(v_text) = 0 then raise exception 'Please type a message.'; end if;
  if private.over_limit('message', 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'You have sent a lot of messages. Please wait a little.');
  end if;
  if p_ticket_id is not null then
    update public.tickets t set
      messages = t.messages || jsonb_build_array(jsonb_build_object('from', 'parent', 'text', v_text, 'at', private.ms(now()))),
      status = case when t.status = 'resolved' then 'open' else t.status end,
      resolved_at = case when t.status = 'resolved' then null else t.resolved_at end
    where t.id = p_ticket_id and t.family_id = fid and t.from_role = 'parent'
    returning t.id into tid;
    if tid is null then return jsonb_build_object('ok', false, 'error', 'Conversation not found.'); end if;
  else
    insert into public.tickets (channel, from_role, from_name, family_id, booking_id, type, priority, status, subject, messages)
    values ('app', 'parent', (select private.short_name(f.name) from public.families f where f.id = fid), fid,
            (select b.id from public.bookings b where b.id = p_booking_id and b.family_id = fid),
            'request', 'normal', 'open', left(coalesce(nullif(btrim(p_subject), ''), left(v_text, 60)), 120),
            jsonb_build_array(jsonb_build_object('from', 'parent', 'text', v_text, 'at', private.ms(now()))))
    returning id into tid;
  end if;
  return jsonb_build_object('ok', true, 'id', tid);
end $$;

-- ---------- caregiver app -----------------------------------------------------------

create or replace function public.cg_get_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.caregivers;
begin
  if uid is null then raise exception 'Please sign in.'; end if;
  select * into c from public.caregivers x where x.user_id = uid;
  if c.id is null then
    return jsonb_build_object('email', (select u.email from auth.users u where u.id = uid), 'caregiver', null);
  end if;
  return jsonb_build_object(
    'email', (select u.email from auth.users u where u.id = uid),
    'caregiver', jsonb_build_object('id', c.id, 'name', c.name, 'area', c.area_id,
      'areaName', (select a.name from public.areas a where a.id = c.area_id), 'status', c.status,
      'languages', to_jsonb(c.languages), 'skills', to_jsonb(c.skills), 'shifts', c.shifts,
      'urgentOptIn', c.urgent_opt_in, 'verification', c.verification, 'joinedAt', private.ms(c.joined_at), 'hue', c.hue),
    'visits', coalesce((select jsonb_agg(private.cg_visit_json(b) order by b.start_at)
                        from public.bookings b
                        where b.cg_id = c.id and b.status <> 'cancelled'
                          and b.start_at > now() - interval '8 days' and b.start_at < now() + interval '15 days'), '[]'::jsonb),
    'stats', (select jsonb_build_object('visits', count(*) filter (where b.status = 'completed'),
                       'rating', round(avg(b.rating)::numeric, 2), 'ratings', count(b.rating),
                       'fiveStar', count(*) filter (where b.rating = 5))
              from public.bookings b where b.cg_id = c.id),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'weekStart', private.ms(p.week_start), 'amount', p.amount,
                           'visits', p.visits, 'paidAt', private.ms(p.paid_at), 'ref', p.ref) order by p.week_start desc)
                         from (select * from public.payouts p2 where p2.cg_id = c.id order by p2.week_start desc limit 8) p), '[]'::jsonb),
    'pay', jsonb_build_object('payoutPerHour', private.setting_num('payoutPerHour', 0),
             'travelAllowance', private.setting_num('travelAllowance', 0), 'fiveStarBonus', private.setting_num('fiveStarBonus', 0)),
    'tickets', coalesce((select jsonb_agg(private.ticket_json(t) order by t.updated_at desc)
                         from public.tickets t where t.cg_id = c.id and t.from_role = 'caregiver'
                           and t.created_at > now() - interval '60 days'), '[]'::jsonb),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'short', a.short, 'lat', a.lat, 'lon', a.lon))
                       from public.areas a), '[]'::jsonb),
    'supportPhone', private.setting_text('supportPhone', ''),
    'brand', private.setting_text('brandName', 'CareOps'));
end $$;

create or replace function private.my_visit(p_booking_id text) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings x where x.id = p_booking_id and x.cg_id = private.my_caregiver_id() for update;
  if b.id is null then raise exception 'Visit not found.'; end if;
  return b;
end $$;

create or replace function public.cg_start_travel(p_booking_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.my_visit(p_booking_id);
begin
  if b.status <> 'assigned' then raise exception 'This visit is not waiting for you to start travel.'; end if;
  update public.bookings x set status = 'en_route', en_route_at = now() where x.id = b.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cg_report_delay(p_booking_id text, p_minutes int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.my_visit(p_booking_id); v_eta timestamptz;
begin
  if b.status not in ('assigned', 'en_route') then raise exception 'You can only report a delay before checking in.'; end if;
  if p_minutes is null or p_minutes not between 5 and 120 then raise exception 'Pick a delay between 5 and 120 minutes.'; end if;
  v_eta := now() + make_interval(mins => p_minutes);
  update public.bookings x set status = 'en_route', en_route_at = coalesce(x.en_route_at, now()), eta = v_eta,
    log = x.log || jsonb_build_array(private.log_item('delay', 'serious', 'caregiver',
      'Delay reported · new ETA ' || to_char(v_eta at time zone private.setting_text('timezone', 'Asia/Kolkata'), 'FMHH12:MI AM')))
  where x.id = b.id;
  return jsonb_build_object('ok', true, 'eta', private.ms(v_eta));
end $$;

create or replace function public.cg_check_in(p_booking_id text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.my_visit(p_booking_id); left_tries int;
begin
  if b.status not in ('assigned', 'en_route') then return jsonb_build_object('ok', false, 'error', 'This visit is not waiting for check-in.'); end if;
  if b.start_at - now() > interval '60 minutes' then return jsonb_build_object('ok', false, 'error', 'Check-in opens 1 hour before the visit.'); end if;
  if b.code_attempts >= 5 then return jsonb_build_object('ok', false, 'error', 'Too many wrong codes. Please call your coordinator.', 'locked', true); end if;
  if btrim(coalesce(p_code, '')) <> b.visit_code then
    update public.bookings x set code_attempts = x.code_attempts + 1,
      log = x.log || jsonb_build_array(private.log_item('code', 'serious', 'caregiver', 'Wrong visit code entered'))
    where x.id = b.id;
    left_tries := 4 - b.code_attempts;
    return jsonb_build_object('ok', false, 'attemptsLeft', left_tries, 'locked', left_tries <= 0,
      'error', case when left_tries <= 0 then 'Too many wrong codes. Please call your coordinator.'
                    else 'That code doesn''t match. Ask the parent for the 4-digit code in their app.' end);
  end if;
  update public.bookings x set status = 'checked_in', check_in_at = now(), en_route_at = coalesce(x.en_route_at, now()), eta = null
  where x.id = b.id;
  return jsonb_build_object('ok', true, 'lateMinutes', greatest(0, floor(extract(epoch from (now() - b.start_at)) / 60))::int);
end $$;

create or replace function public.cg_complete_visit(p_booking_id text, p_checklist jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.my_visit(p_booking_id); v_check jsonb; v_payout int;
begin
  if b.status <> 'checked_in' then raise exception 'Only a visit in progress can be finished.'; end if;
  v_check := jsonb_build_object(
    'fed', coalesce((p_checklist ->> 'fed')::boolean, false),
    'nap', coalesce((p_checklist ->> 'nap')::boolean, false),
    'diaper', coalesce((p_checklist ->> 'diaper')::boolean, false),
    'activities', coalesce((select jsonb_agg(left(a, 40)) from (select jsonb_array_elements_text(
                     case when jsonb_typeof(p_checklist -> 'activities') = 'array' then p_checklist -> 'activities' else '[]'::jsonb end) a limit 8) s), '[]'::jsonb),
    'note', left(btrim(coalesce(p_checklist ->> 'note', '')), 300));
  v_payout := (b.hours * private.setting_num('payoutPerHour', 0) + private.setting_num('travelAllowance', 0))::int;
  update public.bookings x set status = 'completed', completed_at = now(), checklist = v_check, payout = v_payout where x.id = b.id;
  return jsonb_build_object('ok', true, 'payout', v_payout);
end $$;

create or replace function public.cg_drop_visit(p_booking_id text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.my_visit(p_booking_id); v_reason text := left(coalesce(nullif(btrim(p_reason), ''), 'Unavailable'), 80);
begin
  if b.status not in ('assigned', 'en_route') then raise exception 'You can only give up a visit before it starts.'; end if;
  update public.bookings x set status = 'unassigned', cg_id = null, assigned_at = null, en_route_at = null, eta = null,
    prev_cg_ids = array_append(x.prev_cg_ids, b.cg_id), flags = x.flags || '{"needsBackup": true}'::jsonb,
    log = x.log || jsonb_build_array(private.log_item('drop', 'critical', 'caregiver',
      split_part((select c.name from public.caregivers c where c.id = b.cg_id), ' ', 1) || ' dropped · ' || v_reason))
  where x.id = b.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cg_set_urgent(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.caregivers c set urgent_opt_in = coalesce(p_on, false) where c.user_id = auth.uid();
  if not found then raise exception 'Caregiver profile not found.'; end if;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end $$;

create or replace function public.cg_send_message(p_ticket_id text, p_subject text, p_text text, p_booking_id text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cid text := private.my_caregiver_id();
  v_text text := left(btrim(coalesce(p_text, '')), 1000);
  tid text;
begin
  if cid is null then raise exception 'Caregiver profile not found.'; end if;
  if length(v_text) = 0 then raise exception 'Please type a message.'; end if;
  if private.over_limit('message', 30, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'You have sent a lot of messages. Please wait a little.');
  end if;
  if p_ticket_id is not null then
    update public.tickets t set
      messages = t.messages || jsonb_build_array(jsonb_build_object('from', 'caregiver', 'text', v_text, 'at', private.ms(now()))),
      status = case when t.status = 'resolved' then 'open' else t.status end,
      resolved_at = case when t.status = 'resolved' then null else t.resolved_at end
    where t.id = p_ticket_id and t.cg_id = cid and t.from_role = 'caregiver'
    returning t.id into tid;
    if tid is null then return jsonb_build_object('ok', false, 'error', 'Conversation not found.'); end if;
  else
    insert into public.tickets (channel, from_role, from_name, cg_id, booking_id, type, priority, status, subject, messages)
    values ('app', 'caregiver', (select private.short_name(c.name) from public.caregivers c where c.id = cid), cid,
            (select b.id from public.bookings b where b.id = p_booking_id and b.cg_id = cid),
            'request', 'normal', 'open', left(coalesce(nullif(btrim(p_subject), ''), left(v_text, 60)), 120),
            jsonb_build_array(jsonb_build_object('from', 'caregiver', 'text', v_text, 'at', private.ms(now()))))
    returning id into tid;
  end if;
  return jsonb_build_object('ok', true, 'id', tid);
end $$;

-- ---------- function permissions ----------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function private.is_staff() to authenticated;
grant execute on function private.random_code(int) to authenticated;
grant execute on function private.short_id(text) to authenticated;
grant execute on function private.visit_code() to authenticated;

grant execute on function public.get_public_config() to anon, authenticated;
grant execute on function public.get_my_access() to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
grant execute on function public.create_invite(text, text, text) to authenticated;
grant execute on function public.revoke_invite(text) to authenticated;
grant execute on function public.list_team() to authenticated;
grant execute on function public.remove_team_member(uuid) to authenticated;
grant execute on function public.unlink_app_account(text, text) to authenticated;
grant execute on function public.parent_get_state() to authenticated;
grant execute on function public.parent_save_profile(jsonb) to authenticated;
grant execute on function public.parent_save_child(jsonb) to authenticated;
grant execute on function public.parent_remove_child(text) to authenticated;
grant execute on function public.parent_request_booking(text[], timestamptz, numeric, text, text) to authenticated;
grant execute on function public.parent_cancel_booking(text, text) to authenticated;
grant execute on function public.parent_rate_visit(text, int, text) to authenticated;
grant execute on function public.parent_send_message(text, text, text, text) to authenticated;
grant execute on function public.cg_get_state() to authenticated;
grant execute on function public.cg_start_travel(text) to authenticated;
grant execute on function public.cg_report_delay(text, int) to authenticated;
grant execute on function public.cg_check_in(text, text) to authenticated;
grant execute on function public.cg_complete_visit(text, jsonb) to authenticated;
grant execute on function public.cg_drop_visit(text, text) to authenticated;
grant execute on function public.cg_set_urgent(boolean) to authenticated;
grant execute on function public.cg_send_message(text, text, text, text) to authenticated;

-- ---------- default settings (edit them later in Ops → Settings) ---------------------

insert into public.settings (id, data) values (1, '{
  "brandName": "CareOps", "timezone": "Asia/Kolkata", "currency": "INR", "supportPhone": "",
  "pricing": {"3": 899, "6": 1599, "9": 2199},
  "urgentFee": 149, "newbornFee": 199, "siblingFee": 249, "extraHourRate": 299,
  "payoutPerHour": 115, "travelAllowance": 60, "fiveStarBonus": 50,
  "maxHoursPerDay": 10, "bufferMin": 15, "maxTravelMin": 45, "lateThresholdMin": 10,
  "utilizationCap": 0.8, "cgWeeklyHours": 40,
  "weights": {"continuity": 1, "proximity": 1, "rating": 1, "fairness": 1}
}'::jsonb) on conflict (id) do nothing;
