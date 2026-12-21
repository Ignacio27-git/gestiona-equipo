-- event-sync (ROADMAP 4.3): the recording claim of a match and the fenced append_match_event.
--
-- One device at a time records a match (D-12, D-49). The match row carries the claim: the holder device and user, a
-- fencing epoch, when it was claimed and when the holder's last event was accepted. The epoch goes up by one on every
-- claim and takeover and never changes on release, so an event pushed with an old epoch is refused atomically with the
-- insert (stale pushes after a takeover, or after a release and a new claim).
--
-- Expand migration (D-27): five additive columns, three RPCs and a new signature of append_match_event. Legacy rows are
-- unclaimed (epoch 0, no holder) and keep accepting token-less appends. RLS needs no change: `matches_update` already
-- limits UPDATE to team members and club admins, and the new columns get their own column grant below.
--
-- Rollback = a compensating forward migration (forward-only, D-25); never edit this file. It must: recreate
-- public.append_match_event(uuid, jsonb) as in 20261213090000_live_match.sql with `revoke all ... from public, anon`
-- and `grant execute ... to authenticated`; drop the 4-argument append_match_event, claim_match_recording,
-- take_over_match_recording and release_match_recording; drop the trigger matches_guard_recording_claim and the
-- function app_private.guard_recording_claim; revoke the column grant and drop the five recording_* columns.
--
-- Error codes: P0002 match not visible or unknown, 22023 malformed input, 42501 a write the guard refuses, and GE409
-- (a custom SQLSTATE) when the caller's claim token is no longer the current one.

alter table public.matches
  add column recording_device_id uuid,
  -- A removed account releases nothing by itself: the reference just forgets the user (the guard lets that through).
  add column recording_user_id uuid references auth.users (id) on delete set null,
  add column recording_epoch bigint not null default 0 check (recording_epoch >= 0),
  add column recording_claimed_at timestamptz,
  add column recording_synced_at timestamptz;

-- The RPCs run as the caller (security invoker), so the caller needs the column grant; row access stays with
-- `matches_update` (team member or club admin) and the guard trigger decides which values are legal.
grant update (recording_device_id, recording_user_id, recording_epoch, recording_claimed_at, recording_synced_at)
  on table public.matches to authenticated;

-- guard_recording_claim --------------------------------------------------------------------------------------
-- Defence in depth for the column grant: a direct UPDATE of the claim columns can only do what the RPCs do.
--   1. the epoch never goes down;
--   2. a holder device that is new (or set on an unclaimed row) needs exactly epoch + 1;
--   3. clearing the holder keeps the epoch (release);
--   4. device and user are both set or both null;
--   5. a holder user is the caller whenever the device, user or epoch change;
--   6. the same holder at the same epoch may only move the last sync time.
-- A referential action (an account removal nulling the user) runs one trigger level deeper and passes untouched.
create function app_private.guard_recording_claim()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;

  if new.recording_epoch < old.recording_epoch then
    raise exception 'the recording epoch cannot go down' using errcode = '42501';
  end if;

  if (new.recording_device_id is null) <> (new.recording_user_id is null) then
    raise exception 'the recording device and user are set together' using errcode = '42501';
  end if;

  if new.recording_device_id is null then
    if new.recording_epoch <> old.recording_epoch then
      raise exception 'releasing a recording claim keeps the epoch' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.recording_device_id is null or new.recording_device_id <> old.recording_device_id then
    if new.recording_epoch <> old.recording_epoch + 1 then
      raise exception 'a new recording holder needs the next epoch' using errcode = '42501';
    end if;
  end if;

  if old.recording_device_id is not distinct from new.recording_device_id
     and old.recording_user_id is not distinct from new.recording_user_id
     and old.recording_epoch = new.recording_epoch then
    if new.recording_claimed_at is distinct from old.recording_claimed_at then
      raise exception 'the same holder may only move the last sync time' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.recording_user_id is distinct from (select auth.uid()) then
    raise exception 'the recording holder must be the caller' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function app_private.guard_recording_claim() from public, anon, authenticated;

create trigger matches_guard_recording_claim
  before update of recording_device_id, recording_user_id, recording_epoch, recording_claimed_at, recording_synced_at
  on public.matches
  for each row execute function app_private.guard_recording_claim();

-- claim_match_recording ----------------------------------------------------------------------------------------
-- Opening /directo online. An unclaimed (or released) match is claimed with epoch + 1; the same device keeps its
-- claim unchanged; another device's claim is reported without touching it. Returns
-- {"status": "granted", "epoch": n} or {"status": "held_by_other", "epoch": n, "claimed_at": ..., "synced_at": ...}.
create function public.claim_match_recording(p_match_id uuid, p_device_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
begin
  if p_device_id is null then
    raise exception 'device id is required' using errcode = '22023';
  end if;

  select * into v_match from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'match not found' using errcode = 'P0002';
  end if;

  if v_match.recording_device_id is null then
    update public.matches
      set recording_device_id = p_device_id,
          recording_user_id = (select auth.uid()),
          recording_epoch = v_match.recording_epoch + 1,
          recording_claimed_at = now(),
          recording_synced_at = null
      where id = p_match_id;
    return jsonb_build_object('status', 'granted', 'epoch', v_match.recording_epoch + 1);
  end if;

  if v_match.recording_device_id = p_device_id then
    return jsonb_build_object('status', 'granted', 'epoch', v_match.recording_epoch);
  end if;

  return jsonb_build_object(
    'status', 'held_by_other',
    'epoch', v_match.recording_epoch,
    'claimed_at', v_match.recording_claimed_at,
    'synced_at', v_match.recording_synced_at
  );
end;
$$;

-- take_over_match_recording ------------------------------------------------------------------------------------
-- The coach confirmed a takeover while seeing `p_expected_epoch`; if the epoch moved meanwhile nothing happens
-- (GE409) and the client re-reads the claim. Returns {"status": "granted", "epoch": n}.
create function public.take_over_match_recording(p_match_id uuid, p_device_id uuid, p_expected_epoch bigint)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_epoch bigint;
begin
  if p_device_id is null or p_expected_epoch is null then
    raise exception 'device id and expected epoch are required' using errcode = '22023';
  end if;

  select m.recording_epoch into v_epoch from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'match not found' using errcode = 'P0002';
  end if;
  if v_epoch <> p_expected_epoch then
    raise exception 'the recording claim moved' using errcode = 'GE409';
  end if;

  update public.matches
    set recording_device_id = p_device_id,
        recording_user_id = (select auth.uid()),
        recording_epoch = v_epoch + 1,
        recording_claimed_at = now(),
        recording_synced_at = null
    where id = p_match_id;
  return jsonb_build_object('status', 'granted', 'epoch', v_epoch + 1);
end;
$$;

-- release_match_recording --------------------------------------------------------------------------------------
-- Only the current holder (device and epoch) releases; the epoch stays, so the next claim is epoch + 1. That the match
-- is over is checked by the application before it calls this (the SQL only checks the fence).
-- Returns {"status": "released", "epoch": n}.
create function public.release_match_recording(p_match_id uuid, p_device_id uuid, p_epoch bigint)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
begin
  if p_device_id is null or p_epoch is null then
    raise exception 'device id and epoch are required' using errcode = '22023';
  end if;

  select * into v_match from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'match not found' using errcode = 'P0002';
  end if;
  if v_match.recording_device_id is distinct from p_device_id or v_match.recording_epoch <> p_epoch then
    raise exception 'the recording claim is not held by this device' using errcode = 'GE409';
  end if;

  update public.matches
    set recording_device_id = null, recording_user_id = null
    where id = p_match_id;
  return jsonb_build_object('status', 'released', 'epoch', v_match.recording_epoch);
end;
$$;

-- append_match_event -------------------------------------------------------------------------------------------
-- Replaces the two-argument function of 20261213090000_live_match.sql. Same contract (match row locked first, an
-- already stored id is returned as stored, 22023 malformed event) plus the claim token, checked under the same lock
-- and after the replay lookup, so a stored event is recognized even when the holder changed since it was stored:
--   * p_epoch given: this device must hold the claim at exactly that epoch, otherwise GE409;
--   * p_epoch null: allowed only while the match is unclaimed (PD-4), otherwise GE409.
-- A fenced insert also stamps recording_synced_at, the last sync time shown when someone takes over.
drop function public.append_match_event(uuid, jsonb);

create function public.append_match_event(
  p_match_id uuid,
  p_event jsonb,
  p_device_id uuid default null,
  p_epoch bigint default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_team_id uuid;
  v_holder uuid;
  v_current_epoch bigint;
  v_event_id text;
  v_at bigint;
  v_sequence integer;
  v_event jsonb;
begin
  if p_event is null or jsonb_typeof(p_event) <> 'object' then
    raise exception 'event must be a json object' using errcode = '22023';
  end if;
  v_event_id := p_event ->> 'id';
  if v_event_id is null or char_length(v_event_id) not between 1 and 64 then
    raise exception 'event id is required' using errcode = '22023';
  end if;
  if jsonb_typeof(p_event -> 'at') is distinct from 'number' or (p_event ->> 'at') !~ '^-?[0-9]{1,18}$' then
    raise exception 'event instant must be an integer' using errcode = '22023';
  end if;
  v_at := (p_event ->> 'at')::bigint;

  select m.team_id, m.recording_device_id, m.recording_epoch into v_team_id, v_holder, v_current_epoch
    from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'match not found' using errcode = 'P0002';
  end if;

  select e.sequence, e.event into v_sequence, v_event
    from public.match_events e where e.match_id = p_match_id and e.event_id = v_event_id;
  if found then
    return jsonb_build_object('sequence', v_sequence, 'event', v_event);
  end if;

  if p_epoch is not null then
    if v_holder is null or p_device_id is null or v_holder <> p_device_id or v_current_epoch <> p_epoch then
      raise exception 'the recording claim is not held by this device' using errcode = 'GE409';
    end if;
  elsif v_holder is not null then
    raise exception 'the match is claimed: a claim token is required' using errcode = 'GE409';
  end if;

  select coalesce(max(e.sequence), 0) + 1 into v_sequence from public.match_events e where e.match_id = p_match_id;
  insert into public.match_events (match_id, team_id, event_id, sequence, at, event)
    values (p_match_id, v_team_id, v_event_id, v_sequence, v_at, p_event);

  if p_epoch is not null then
    update public.matches set recording_synced_at = now() where id = p_match_id;
  end if;
  return jsonb_build_object('sequence', v_sequence, 'event', p_event);
end;
$$;

revoke all on function public.claim_match_recording(uuid, uuid) from public, anon;
revoke all on function public.take_over_match_recording(uuid, uuid, bigint) from public, anon;
revoke all on function public.release_match_recording(uuid, uuid, bigint) from public, anon;
revoke all on function public.append_match_event(uuid, jsonb, uuid, bigint) from public, anon;
grant execute on function public.claim_match_recording(uuid, uuid) to authenticated;
grant execute on function public.take_over_match_recording(uuid, uuid, bigint) to authenticated;
grant execute on function public.release_match_recording(uuid, uuid, bigint) to authenticated;
grant execute on function public.append_match_event(uuid, jsonb, uuid, bigint) to authenticated;
