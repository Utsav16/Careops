-- Test stand-in for Supabase Realtime. Every change to a public table sends a NOTIFY with the row's keys;
-- tests/helpers/fake-supabase.mjs turns it into a postgres_changes event for subscribers allowed to read the row.
create schema if not exists test_realtime;
create or replace function test_realtime.notify() returns trigger language plpgsql as $$
declare r jsonb := to_jsonb(coalesce(new, old));
begin
  perform pg_notify('careops_changes', json_build_object('schema', tg_table_schema, 'table', tg_table_name, 'type', tg_op,
    'id', r ->> 'id', 'user_id', r ->> 'user_id')::text);
  return null;
end $$;
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create trigger zz_test_realtime after insert or update or delete on public.%I for each row execute function test_realtime.notify()', t);
  end loop;
end $$;
