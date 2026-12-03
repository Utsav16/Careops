-- =====================================================================================
-- CareOps — live updates (Supabase Realtime). Run after 20261202000000_careops.sql.
--   Dashboard → SQL Editor → paste this file → Run. Safe to run more than once.
--
-- • The ops console listens to changes on the operations tables. Team members can read
--   them, and Realtime applies the same row-level security as the API.
-- • Parents and caregivers cannot read those tables directly, so each of them gets one
--   tiny "signal" row: a timestamp that changes whenever something about their family
--   or visits changes. Their app listens to that row only, then fetches fresh data
--   through its usual functions. No booking data travels over the signal.
-- =====================================================================================

create table if not exists public.app_signals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  changed_at timestamptz not null default now()
);
alter table public.app_signals enable row level security;
drop policy if exists "people see their own signal" on public.app_signals;
create policy "people see their own signal" on public.app_signals for select to authenticated using (user_id = auth.uid());
revoke all on public.app_signals from anon, authenticated;
grant select on public.app_signals to authenticated;

create or replace function private.signal(p_users uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.app_signals (user_id, changed_at)
  select distinct u, clock_timestamp() from unnest(p_users) as u where u is not null
  on conflict (user_id) do update set changed_at = excluded.changed_at
$$;

-- Who should hear about a change to a booking or a message: the family and the caregiver(s) involved.
create or replace function private.signal_family_and_caregiver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare fams text[] := '{}'; cgs text[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then fams := fams || new.family_id; cgs := cgs || new.cg_id; end if;
  if tg_op in ('UPDATE', 'DELETE') then fams := fams || old.family_id; cgs := cgs || old.cg_id; end if;
  perform private.signal(array(
    select f.user_id from public.families f where f.id = any (fams)
    union
    select c.user_id from public.caregivers c where c.id = any (cgs)));
  return null;
end $$;

create or replace function private.signal_caregiver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cgs text[] := '{}';
begin
  if tg_op in ('INSERT', 'UPDATE') then cgs := cgs || new.cg_id; end if;
  if tg_op in ('UPDATE', 'DELETE') then cgs := cgs || old.cg_id; end if;
  perform private.signal(array(select c.user_id from public.caregivers c where c.id = any (cgs)));
  return null;
end $$;

create or replace function private.signal_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then perform private.signal(array[new.user_id]); end if;
  if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then perform private.signal(array[old.user_id]); end if;
  return null;
end $$;

drop trigger if exists signal_bookings on public.bookings;
create trigger signal_bookings after insert or update or delete on public.bookings
  for each row execute function private.signal_family_and_caregiver();
drop trigger if exists signal_tickets on public.tickets;
create trigger signal_tickets after insert or update or delete on public.tickets
  for each row execute function private.signal_family_and_caregiver();
drop trigger if exists signal_payouts on public.payouts;
create trigger signal_payouts after insert or update or delete on public.payouts
  for each row execute function private.signal_caregiver();
drop trigger if exists signal_leaves on public.leaves;
create trigger signal_leaves after insert or update or delete on public.leaves
  for each row execute function private.signal_caregiver();
drop trigger if exists signal_families on public.families;
create trigger signal_families after insert or update on public.families
  for each row execute function private.signal_account();
drop trigger if exists signal_caregivers on public.caregivers;
create trigger signal_caregivers after insert or update on public.caregivers
  for each row execute function private.signal_account();

revoke execute on function private.signal(uuid[]) from public, anon, authenticated;
revoke execute on function private.signal_family_and_caregiver() from public, anon, authenticated;
revoke execute on function private.signal_caregiver() from public, anon, authenticated;
revoke execute on function private.signal_account() from public, anon, authenticated;

-- Publish the tables to Supabase Realtime (skipped where Realtime is not installed, e.g. in the tests).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['app_signals', 'bookings', 'tickets', 'families', 'caregivers', 'applicants', 'payouts', 'leaves', 'areas', 'settings', 'events'] loop
      if not exists (select 1 from pg_publication_tables p where p.pubname = 'supabase_realtime' and p.schemaname = 'public' and p.tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
