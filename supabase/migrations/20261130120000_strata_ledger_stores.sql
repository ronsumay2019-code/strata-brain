-- Strata Brain Backend Activity Ledger: one append-only store per environment.
-- Applied to the Supabase project "strata-brain-ledger" on 2026-11-30.
-- Environment tokens are inserted separately (only their sha256 is stored) and are never committed.
create schema if not exists strata_private;
create table strata_private.tokens (
  token_sha256 text primary key,
  environment_id text not null check (environment_id in ('dev-test','production-live')),
  created_at timestamptz not null default now()
);

create or replace function strata_private.block_mutation() returns trigger language plpgsql as $$
begin
  raise exception 'Strata ledger is append-only: % is not allowed on %', tg_op, tg_table_schema || '.' || tg_table_name;
end $$;

do $$
declare s text; env text;
begin
  foreach s in array array['ledger_dev_test','ledger_production_live'] loop
    env := case s when 'ledger_dev_test' then 'dev-test' else 'production-live' end;
    execute format('create schema if not exists %I', s);
    execute format($f$create table %I.events (
      store text not null check (store in ('main','repro')),
      seq integer not null check (seq > 0),
      environment_id text not null check (environment_id = %L),
      event_id text not null unique,
      integrity_ref text not null,
      prev_hash text not null,
      event jsonb not null,
      recorded_at timestamptz not null default now(),
      primary key (store, seq))$f$, s, env);
    execute format($f$create table %I.files (
      path text primary key,
      sha256 text not null,
      content text not null,
      recorded_at timestamptz not null default now())$f$, s);
    execute format('create trigger no_update_delete before update or delete on %I.events for each row execute function strata_private.block_mutation()', s);
    execute format('create trigger no_truncate before truncate on %I.events for each statement execute function strata_private.block_mutation()', s);
    execute format('create trigger no_update_delete before update or delete on %I.files for each row execute function strata_private.block_mutation()', s);
    execute format('create trigger no_truncate before truncate on %I.files for each statement execute function strata_private.block_mutation()', s);
    execute format('revoke all on all tables in schema %I from anon, authenticated, public', s);
    execute format('revoke all on schema %I from anon, authenticated, public', s);
  end loop;
end $$;
revoke all on schema strata_private from anon, authenticated, public;
revoke all on all tables in schema strata_private from anon, authenticated, public;

create or replace function strata_private.env_for(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare env text;
begin
  select environment_id into env from strata_private.tokens
   where token_sha256 = encode(extensions.digest(convert_to(p_token,'UTF8'),'sha256'),'hex');
  if env is null then raise exception 'Strata ledger: unknown token'; end if;
  return env;
end $$;

create or replace function strata_private.schema_for(env text) returns text language sql immutable as $$
  select case env when 'dev-test' then 'ledger_dev_test' when 'production-live' then 'ledger_production_live' end
$$;

create or replace function public.strata_whoami(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
begin return strata_private.env_for(p_token); end $$;

create or replace function public.strata_append(p_token text, p_store text, p_event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare env text; sch text; head_seq int; head_hash text;
begin
  env := strata_private.env_for(p_token);
  sch := strata_private.schema_for(env);
  if p_event->>'environmentId' is distinct from env then
    raise exception 'Strata ledger: event for % sent to the % store', p_event->>'environmentId', env;
  end if;
  perform pg_advisory_xact_lock(hashtext(sch || ':' || p_store));
  execute format('select seq, integrity_ref from %I.events where store = $1 order by seq desc limit 1', sch)
    into head_seq, head_hash using p_store;
  if (p_event->>'seq')::int is distinct from coalesce(head_seq, 0) + 1 then
    raise exception 'Strata ledger: seq % does not follow head %', p_event->>'seq', coalesce(head_seq, 0);
  end if;
  if p_event->>'prevHash' is distinct from coalesce(head_hash, 'GENESIS') then
    raise exception 'Strata ledger: prevHash does not match the chain head';
  end if;
  execute format('insert into %I.events (store, seq, environment_id, event_id, integrity_ref, prev_hash, event) values ($1,$2,$3,$4,$5,$6,$7)', sch)
    using p_store, (p_event->>'seq')::int, env, p_event->>'eventId', p_event->>'integrityRef', p_event->>'prevHash', p_event;
  return jsonb_build_object('environmentId', env, 'store', p_store, 'seq', (p_event->>'seq')::int);
end $$;

create or replace function public.strata_read(p_token text, p_store text) returns setof jsonb
language plpgsql security definer set search_path = '' as $$
declare sch text;
begin
  sch := strata_private.schema_for(strata_private.env_for(p_token));
  return query execute format('select event || jsonb_build_object(''_recordedAt'', recorded_at) from %I.events where store = $1 order by seq', sch) using p_store;
end $$;

create or replace function public.strata_put_file(p_token text, p_path text, p_sha256 text, p_content text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sch text;
begin
  sch := strata_private.schema_for(strata_private.env_for(p_token));
  if encode(extensions.digest(convert_to(p_content,'UTF8'),'sha256'),'hex') <> p_sha256 then
    raise exception 'Strata ledger: file content does not match its sha256';
  end if;
  execute format('insert into %I.files (path, sha256, content) values ($1,$2,$3)', sch) using p_path, p_sha256, p_content;
  return jsonb_build_object('path', p_path, 'sha256', p_sha256);
end $$;

create or replace function public.strata_get_file(p_token text, p_path text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sch text; r jsonb;
begin
  sch := strata_private.schema_for(strata_private.env_for(p_token));
  execute format('select jsonb_build_object(''path'', path, ''sha256'', sha256, ''content'', content, ''recordedAt'', recorded_at) from %I.files where path = $1', sch) into r using p_path;
  return r;
end $$;

create or replace function public.strata_list_files(p_token text) returns setof jsonb
language plpgsql security definer set search_path = '' as $$
declare sch text;
begin
  sch := strata_private.schema_for(strata_private.env_for(p_token));
  return query execute format('select jsonb_build_object(''path'', path, ''sha256'', sha256, ''recordedAt'', recorded_at) from %I.files order by recorded_at, path', sch);
end $$;

revoke all on function public.strata_whoami(text), public.strata_append(text,text,jsonb), public.strata_read(text,text),
  public.strata_put_file(text,text,text,text), public.strata_get_file(text,text), public.strata_list_files(text) from public;
grant execute on function public.strata_whoami(text), public.strata_append(text,text,jsonb), public.strata_read(text,text),
  public.strata_put_file(text,text,text,text), public.strata_get_file(text,text), public.strata_list_files(text) to anon, authenticated;
revoke all on function strata_private.env_for(text), strata_private.block_mutation(), strata_private.schema_for(text) from public, anon, authenticated;
