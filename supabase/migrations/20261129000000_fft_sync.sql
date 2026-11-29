-- Festival Friend Tracker, feature 004: one shared calendar per group, synced through three
-- database functions (fft_check, fft_pull, fft_push) callable with the publishable key.
-- Tables are private (RLS on, no policy, no grant); everything goes through the functions.
-- Contract: specs/004-multi-device-sync/contracts/supabase-api.md (decisions: research R3–R7, R16).
--
-- Owner: run this whole file once in the Supabase SQL editor (or `supabase db push`), then set
-- the group code there, as `postgres`:  select public.fft_set_code('<code of 8+ characters>');
-- Running fft_set_code again changes the code and signs every device out.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── Constants (tunable) ────────────────────────────────────────────────────────────────────
create or replace function public.fft_limits(
  out failures_before_lock int,   -- per-client failures before a lock
  out failure_window interval,    -- per-client failure window
  out first_lock interval,        -- first lock, doubled per lock_count
  out max_lock interval,          -- lock cap
  out client_reset interval,      -- a client is forgotten after this long without failure
  out brake_failures int,         -- global failures in one window that lock every check
  out brake_window interval,      -- fixed global window
  out brake_lock interval,        -- global lock
  out min_code_length int,
  out bcrypt_cost int,
  out future_cap interval,        -- an updatedAt is never stored later than now() + this
  out max_changes int,            -- per push
  out lock_key bigint             -- advisory lock that orders pushes against pulls (R6)
)
language sql immutable set search_path = '' as $$
  select 5, interval '15 minutes', interval '15 minutes', interval '24 hours', interval '24 hours',
         100, interval '1 hour', interval '15 minutes',
         8, 10, interval '5 minutes', 200, 4004004004::bigint
$$;

-- ── Tables ─────────────────────────────────────────────────────────────────────────────────
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,
  created_at timestamptz not null default now(),
  code_changed_at timestamptz not null default now()
);
-- One group per project.
create unique index if not exists groups_single_row on public.groups ((true));

create table if not exists public.festivals (
  group_id uuid not null references public.groups (id) on delete cascade,
  id uuid not null,
  data jsonb null,
  updated_at timestamptz not null,
  deleted_at timestamptz null,
  synced_at timestamptz not null,
  primary key (group_id, id),
  constraint festivals_tombstone check ((deleted_at is null) = (data is not null)),
  constraint festivals_data check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768))
);
create index if not exists festivals_synced on public.festivals (group_id, synced_at);

create table if not exists public.people (
  group_id uuid not null references public.groups (id) on delete cascade,
  id uuid not null,
  data jsonb null,
  updated_at timestamptz not null,
  deleted_at timestamptz null,
  synced_at timestamptz not null,
  primary key (group_id, id),
  constraint people_tombstone check ((deleted_at is null) = (data is not null)),
  constraint people_data check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 32768))
);
create index if not exists people_synced on public.people (group_id, synced_at);

-- No FK to festivals / people: a batch may carry an attendance before its parent (R5).
create table if not exists public.attendance (
  group_id uuid not null references public.groups (id) on delete cascade,
  festival_id uuid not null,
  person_id uuid not null,
  coming boolean not null,
  updated_at timestamptz not null,
  deleted_at timestamptz null,
  synced_at timestamptz not null,
  primary key (group_id, festival_id, person_id)
);
create index if not exists attendance_synced on public.attendance (group_id, synced_at);

create table if not exists public.device_tokens (
  token_hash bytea primary key,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_used_at timestamptz null
);

create table if not exists public.check_failures (
  client text primary key,
  failures int not null,
  window_started_at timestamptz not null,
  lock_count int not null default 0,
  locked_until timestamptz null,
  last_failure_at timestamptz not null
);

create table if not exists public.check_brake (
  id int primary key check (id = 1),
  window_started_at timestamptz not null,
  failures int not null,
  locked_until timestamptz null
);

-- Server time decides what a pull fetches: wall clock at the row write, not transaction start (R6).
create or replace function public.fft_touch_synced_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end
$$;

create or replace trigger fft_touch_synced_at before insert or update on public.festivals
  for each row execute function public.fft_touch_synced_at();
create or replace trigger fft_touch_synced_at before insert or update on public.people
  for each row execute function public.fft_touch_synced_at();
create or replace trigger fft_touch_synced_at before insert or update on public.attendance
  for each row execute function public.fft_touch_synced_at();

-- Private tables: RLS with no policy, and no privilege for the API roles (Supabase grants them by default).
alter table public.groups enable row level security;
alter table public.festivals enable row level security;
alter table public.people enable row level security;
alter table public.attendance enable row level security;
alter table public.device_tokens enable row level security;
alter table public.check_failures enable row level security;
alter table public.check_brake enable row level security;
revoke all on table public.groups, public.festivals, public.people, public.attendance,
  public.device_tokens, public.check_failures, public.check_brake from public, anon, authenticated;

-- ── Helpers (owner only; run inside the security definer functions) ────────────────────────
create or replace function public.fft_iso(p_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

-- Microseconds kept: the cursor must compare exactly with synced_at (R6).
create or replace function public.fft_cursor(p_at timestamptz) returns text
language sql stable set search_path = '' as $$
  select to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
$$;

create or replace function public.fft_item_json(p_id uuid, p_updated_at timestamptz, p_deleted_at timestamptz, p_data jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_id, 'updatedAt', public.fft_iso(p_updated_at),
                            'deleted', p_deleted_at is not null, 'data', p_data)
$$;

create or replace function public.fft_attendance_json(
  p_festival_id uuid, p_person_id uuid, p_updated_at timestamptz, p_coming boolean, p_deleted_at timestamptz
) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('festivalId', p_festival_id, 'personId', p_person_id,
                            'updatedAt', public.fft_iso(p_updated_at), 'coming', p_coming,
                            'deleted', p_deleted_at is not null)
$$;

-- An earlier version of this file had fft_locked(timestamptz): drop it so a re-run leaves no
-- overload outside the revoke list below (it would stay executable by anon).
drop function if exists public.fft_locked(timestamptz);
create or replace function public.fft_locked(p_until timestamptz, p_now timestamptz) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('status', 'locked', 'retryAfterS', ceil(extract(epoch from p_until - p_now))::int)
$$;

-- Client id for the lockout. Cloudflare sets cf-connecting-ip on Supabase; x-forwarded-for can
-- carry a client-chosen first entry, so it only comes second (research R4).
create or replace function public.fft_client() returns text
language plpgsql stable set search_path = '' as $$
declare
  v_headers json := nullif(current_setting('request.headers', true), '')::json;
  v_client text;
begin
  v_client := nullif(btrim(v_headers ->> 'cf-connecting-ip'), '');
  v_client := coalesce(v_client, nullif(btrim(split_part(v_headers ->> 'x-forwarded-for', ',', 1)), ''));
  v_client := coalesce(v_client, nullif(btrim(v_headers ->> 'x-real-ip'), ''));
  return coalesce(v_client, 'unknown');
end
$$;

-- The token's group, or null when unknown or revoked; marks the token as used.
create or replace function public.fft_token_group(p_token text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_group uuid;
begin
  update public.device_tokens set last_used_at = now()
    where token_hash = extensions.digest(p_token, 'sha256')
    returning group_id into v_group;
  return v_group;
end
$$;

-- ISO 8601 with a date and a time only ('now', 'infinity' and friends are malformed); null when invalid.
create or replace function public.fft_parse_time(p_text text) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if p_text is null or p_text !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' then
    return null;
  end if;
  return p_text::timestamptz;
exception when others then
  return null;
end
$$;

-- One festival or person change (p_table is 'festivals' or 'people', p_parent the attendance column).
create or replace function public.fft_apply_item(
  p_table text, p_parent text, p_group uuid, p_id uuid, p_key text, p_at timestamptz, p_deleted boolean, p_data jsonb
) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_found int;
  v_updated_at timestamptz;
  v_deleted_at timestamptz;
  v_data jsonb;
begin
  execute format('select updated_at, deleted_at, data from public.%I where group_id = $1 and id = $2 for update', p_table)
    into v_updated_at, v_deleted_at, v_data using p_group, p_id;
  get diagnostics v_found = row_count;

  if p_deleted then
    -- Deletion is final and always accepted, even over a later edit (spec clarification).
    if v_found = 0 then
      execute format('insert into public.%I (group_id, id, data, updated_at, deleted_at) values ($1, $2, null, $3, now())', p_table)
        using p_group, p_id, p_at;
    else
      execute format('update public.%I set deleted_at = coalesce(deleted_at, now()), data = null,
                        updated_at = greatest(updated_at, $3) where group_id = $1 and id = $2', p_table)
        using p_group, p_id, p_at;
    end if;
    execute format('update public.attendance set coming = false, deleted_at = coalesce(deleted_at, now())
                    where group_id = $1 and %I = $2 and (coming or deleted_at is null)', p_parent)
      using p_group, p_id;
    return jsonb_build_object('key', p_key, 'accepted', true);
  end if;

  if v_found = 0 then
    execute format('insert into public.%I (group_id, id, data, updated_at) values ($1, $2, $3, $4)', p_table)
      using p_group, p_id, p_data, p_at;
  elsif v_deleted_at is not null or v_updated_at >= p_at then
    -- Strictly newer wins; a tombstone never comes back.
    return jsonb_build_object('key', p_key, 'accepted', false,
                              'current', public.fft_item_json(p_id, v_updated_at, v_deleted_at, v_data));
  else
    execute format('update public.%I set data = $3, updated_at = $4 where group_id = $1 and id = $2', p_table)
      using p_group, p_id, p_data, p_at;
  end if;
  return jsonb_build_object('key', p_key, 'accepted', true);
end
$$;

create or replace function public.fft_apply_attendance(
  p_group uuid, p_festival_id uuid, p_person_id uuid, p_key text, p_at timestamptz, p_coming boolean
) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_row public.attendance;
begin
  select * into v_row from public.attendance
    where group_id = p_group and festival_id = p_festival_id and person_id = p_person_id for update;
  if exists (select 1 from public.festivals where group_id = p_group and id = p_festival_id and deleted_at is not null)
     or exists (select 1 from public.people where group_id = p_group and id = p_person_id and deleted_at is not null)
     or v_row.updated_at >= p_at then
    if v_row.group_id is null then
      return jsonb_build_object('key', p_key, 'accepted', false);
    end if;
    return jsonb_build_object('key', p_key, 'accepted', false, 'current',
      public.fft_attendance_json(v_row.festival_id, v_row.person_id, v_row.updated_at, v_row.coming, v_row.deleted_at));
  end if;
  insert into public.attendance (group_id, festival_id, person_id, coming, updated_at, deleted_at)
    values (p_group, p_festival_id, p_person_id, p_coming, p_at, null)
    on conflict (group_id, festival_id, person_id)
    do update set coming = excluded.coming, updated_at = excluded.updated_at, deleted_at = null;
  return jsonb_build_object('key', p_key, 'accepted', true);
end
$$;

-- One change of a push: validated, clock-capped, then applied. Malformed → refused without current.
create or replace function public.fft_apply(p_group uuid, p_change jsonb, p_cap timestamptz) returns jsonb
language plpgsql set search_path = '' as $$
declare
  c_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_kind text;
  v_key text;
  v_at timestamptz;
  v_id text;
  v_festival text;
  v_person text;
begin
  if jsonb_typeof(p_change) is distinct from 'object' then
    return jsonb_build_object('key', '', 'accepted', false);
  end if;
  v_kind := p_change ->> 'kind';
  -- Not least(parse, cap) directly: least ignores a null, which would accept a malformed time.
  v_at := public.fft_parse_time(p_change ->> 'updatedAt');
  if v_at > p_cap then
    v_at := p_cap;
  end if;

  if v_kind in ('festival', 'person') then
    v_id := coalesce(p_change ->> 'id', '');
    v_key := v_kind || ':' || v_id;
    -- Nested ifs: SQL does not promise short-circuit, and the casts must not run on bad input.
    if v_id !~ c_uuid or v_at is null or jsonb_typeof(p_change -> 'deleted') is distinct from 'boolean' then
      return jsonb_build_object('key', v_key, 'accepted', false);
    end if;
    if not (p_change -> 'deleted')::boolean then
      if jsonb_typeof(p_change -> 'data') is distinct from 'object' or octet_length((p_change -> 'data')::text) > 32768 then
        return jsonb_build_object('key', v_key, 'accepted', false);
      end if;
    end if;
    return public.fft_apply_item(
      case v_kind when 'festival' then 'festivals' else 'people' end,
      case v_kind when 'festival' then 'festival_id' else 'person_id' end,
      p_group, v_id::uuid, v_key, v_at, (p_change -> 'deleted')::boolean, p_change -> 'data');
  end if;

  if v_kind = 'attendance' then
    v_festival := coalesce(p_change ->> 'festivalId', '');
    v_person := coalesce(p_change ->> 'personId', '');
    v_key := 'attendance:' || v_festival || ':' || v_person;
    if v_festival !~ c_uuid or v_person !~ c_uuid or v_at is null
       or jsonb_typeof(p_change -> 'coming') is distinct from 'boolean' then
      return jsonb_build_object('key', v_key, 'accepted', false);
    end if;
    return public.fft_apply_attendance(p_group, v_festival::uuid, v_person::uuid, v_key, v_at, (p_change -> 'coming')::boolean);
  end if;

  return jsonb_build_object('key', coalesce(p_change ->> 'key', ''), 'accepted', false);
end
$$;

-- ── API ────────────────────────────────────────────────────────────────────────────────────
-- Owner only: sets or changes the group code and signs every device out (FR-024).
create or replace function public.fft_set_code(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_limits record;
  v_code text := btrim(coalesce(p_code, ''));
  v_hash text;
begin
  select * into v_limits from public.fft_limits();
  if length(v_code) < v_limits.min_code_length then
    raise exception 'fft: code must be at least % characters', v_limits.min_code_length;
  end if;
  v_hash := extensions.crypt(v_code, extensions.gen_salt('bf', v_limits.bcrypt_cost));
  -- `where true`: Supabase's safeupdate refuses update / delete without a where clause.
  update public.groups set code_hash = v_hash, code_changed_at = now() where true;
  if not found then
    insert into public.groups (code_hash) values (v_hash);
  end if;
  delete from public.device_tokens where true;
end
$$;

-- Code check with per-client lockout and a global brake (FR-022, FR-023, R4).
create or replace function public.fft_check(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_limits record;
  v_now timestamptz;
  v_client text := public.fft_client();
  v_brake public.check_brake;
  v_failure public.check_failures;
  v_group public.groups;
  v_until timestamptz;
  v_token text;
begin
  select * into v_limits from public.fft_limits();
  -- One client's guesses are evaluated one at a time, so a guess sent before the locking failure
  -- commits still sees the lock (two-int key: apart from the bigint push/pull lock).
  perform pg_advisory_xact_lock(hashtext('fft_check'), hashtext(v_client));
  -- Read after the wait, so a queued guess never stamps a failure earlier than the one before it.
  v_now := clock_timestamp();
  select * into v_brake from public.check_brake where id = 1;
  select * into v_failure from public.check_failures where client = v_client;
  -- During a lock: no bcrypt, nothing counted, so a flood cannot extend the lock.
  v_until := greatest(v_brake.locked_until, v_failure.locked_until);
  if v_until > v_now then
    return public.fft_locked(v_until, v_now);
  end if;

  select * into v_group from public.groups limit 1;
  if v_group.id is not null and v_group.code_hash = extensions.crypt(btrim(coalesce(p_code, '')), v_group.code_hash) then
    delete from public.check_failures where client = v_client;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into public.device_tokens (token_hash, group_id) values (extensions.digest(v_token, 'sha256'), v_group.id);
    return jsonb_build_object('status', 'ok', 'token', v_token);
  end if;

  -- Forgotten clients (no failure for client_reset, not locked) go, so the table holds a day at most;
  -- skip locked: never wait on, nor deadlock with, another client's check.
  delete from public.check_failures where client in (
    select client from public.check_failures
      where last_failure_at < v_now - v_limits.client_reset and (locked_until is null or locked_until <= v_now)
      for update skip locked);
  insert into public.check_failures (client, failures, window_started_at, last_failure_at)
    values (v_client, 0, v_now, v_now) on conflict (client) do nothing;
  update public.check_failures set
      lock_count = case when last_failure_at < v_now - v_limits.client_reset then 0 else lock_count end,
      failures = case when window_started_at < v_now - v_limits.failure_window
                        or last_failure_at < v_now - v_limits.client_reset then 1 else failures + 1 end,
      window_started_at = case when window_started_at < v_now - v_limits.failure_window
                                 or last_failure_at < v_now - v_limits.client_reset then v_now else window_started_at end,
      last_failure_at = v_now
    where client = v_client
    returning * into v_failure;
  if v_failure.failures >= v_limits.failures_before_lock then
    update public.check_failures set
        lock_count = lock_count + 1,
        locked_until = v_now + least(v_limits.first_lock * power(2, least(lock_count, 20)), v_limits.max_lock),
        failures = 0,
        window_started_at = v_now
      where client = v_client
      returning * into v_failure;
  end if;

  insert into public.check_brake (id, window_started_at, failures) values (1, v_now, 0) on conflict (id) do nothing;
  update public.check_brake set
      failures = case when window_started_at < v_now - v_limits.brake_window then 1 else failures + 1 end,
      window_started_at = case when window_started_at < v_now - v_limits.brake_window then v_now else window_started_at end
    where id = 1
    returning * into v_brake;
  if v_brake.failures >= v_limits.brake_failures then
    update public.check_brake set locked_until = v_now + v_limits.brake_lock, failures = 0, window_started_at = v_now
      where id = 1
      returning * into v_brake;
  end if;

  v_until := greatest(v_brake.locked_until, v_failure.locked_until);
  if v_until > v_now then
    return public.fft_locked(v_until, v_now);
  end if;
  return jsonb_build_object('status', 'wrong');
end
$$;

-- Rows changed since the cursor, tombstones included (FR-025, FR-026).
create or replace function public.fft_pull(p_token text, p_since text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid;
  v_since timestamptz;
  v_festivals jsonb;
  v_people jsonb;
  v_attendance jsonb;
  v_last_festival timestamptz;
  v_last_person timestamptz;
  v_last_attendance timestamptz;
  v_last timestamptz;
begin
  -- Shared: pulls run together, but never while a push is open, so no committed row lands behind the cursor.
  perform pg_advisory_xact_lock_shared((select lock_key from public.fft_limits()));
  v_group := public.fft_token_group(p_token);
  if v_group is null then
    return jsonb_build_object('status', 'rejected');
  end if;
  v_since := coalesce(p_since::timestamptz, '-infinity');

  select coalesce(jsonb_agg(public.fft_item_json(id, updated_at, deleted_at, data) order by synced_at), '[]'), max(synced_at)
    into v_festivals, v_last_festival
    from public.festivals where group_id = v_group and synced_at > v_since;
  select coalesce(jsonb_agg(public.fft_item_json(id, updated_at, deleted_at, data) order by synced_at), '[]'), max(synced_at)
    into v_people, v_last_person
    from public.people where group_id = v_group and synced_at > v_since;
  select coalesce(jsonb_agg(public.fft_attendance_json(festival_id, person_id, updated_at, coming, deleted_at) order by synced_at), '[]'),
         max(synced_at)
    into v_attendance, v_last_attendance
    from public.attendance where group_id = v_group and synced_at > v_since;

  v_last := greatest(v_last_festival, v_last_person, v_last_attendance);
  return jsonb_build_object(
    'status', 'ok',
    'cursor', case when v_last is null then p_since else public.fft_cursor(v_last) end,
    'festivals', v_festivals,
    'people', v_people,
    'attendance', v_attendance);
end
$$;

-- Applies changes in order with per-item LWW, final tombstones and cascade (FR-011, FR-016, FR-027, R7).
create or replace function public.fft_push(p_token text, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_limits record;
  v_group uuid;
  v_cap timestamptz;
  v_change jsonb;
  v_results jsonb := '[]';
begin
  select * into v_limits from public.fft_limits();
  -- Exclusive: pushes are serialised, so synced_at order is commit order (R6).
  perform pg_advisory_xact_lock(v_limits.lock_key);
  v_group := public.fft_token_group(p_token);
  if v_group is null then
    return jsonb_build_object('status', 'rejected');
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'fft: changes must be a json array';
  end if;
  if jsonb_array_length(p_changes) > v_limits.max_changes then
    raise exception 'fft: at most % changes per push', v_limits.max_changes;
  end if;

  v_cap := now() + v_limits.future_cap;
  for v_change in select value from jsonb_array_elements(p_changes) loop
    v_results := v_results || jsonb_build_array(public.fft_apply(v_group, v_change, v_cap));
  end loop;
  return jsonb_build_object('status', 'ok', 'results', v_results);
end
$$;

-- ── Grants ─────────────────────────────────────────────────────────────────────────────────
-- New functions are executable by PUBLIC, and Supabase also grants anon / authenticated:
-- revoke everything, then grant only the three API functions to anon.
revoke execute on function
  public.fft_limits(), public.fft_touch_synced_at(), public.fft_iso(timestamptz), public.fft_cursor(timestamptz),
  public.fft_item_json(uuid, timestamptz, timestamptz, jsonb),
  public.fft_attendance_json(uuid, uuid, timestamptz, boolean, timestamptz),
  public.fft_locked(timestamptz, timestamptz), public.fft_client(), public.fft_token_group(text), public.fft_parse_time(text),
  public.fft_apply_item(text, text, uuid, uuid, text, timestamptz, boolean, jsonb),
  public.fft_apply_attendance(uuid, uuid, uuid, text, timestamptz, boolean),
  public.fft_apply(uuid, jsonb, timestamptz),
  public.fft_set_code(text), public.fft_check(text), public.fft_pull(text, text), public.fft_push(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.fft_check(text), public.fft_pull(text, text), public.fft_push(text, jsonb) to anon;
