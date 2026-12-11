-- live-match (ROADMAP 1.8): the append-only event log of a match and the guests of a match, with RLS by team.
-- Additive only (D-27 expand): no existing table changes. RLS is enabled in this same file (D-25).
-- Rollback = a compensating forward migration that drops append_match_event, both tables and the trigger function
-- (forward-only, D-25); never edit this file.
--
-- match_events is append-only (D-11): only SELECT and INSERT are granted, no UPDATE or DELETE policy exists, and a
-- trigger rejects UPDATE and direct DELETE even for the table owner. The one allowed DELETE is the cascade of a team
-- being removed (trigger depth 2: the referential action runs one trigger level above the row trigger).
-- match_guests grants SELECT and INSERT only: guests are never edited or removed in 1.8.

create table public.match_events (
  match_id uuid not null,
  team_id uuid not null,
  -- The caller-generated event id (D-12); the jsonb copy must agree with it.
  event_id text not null check (char_length(event_id) between 1 and 64),
  -- Per-match append order, 1, 2, ... assigned by append_match_event.
  sequence integer not null check (sequence >= 1),
  -- Epoch milliseconds of the tap (D-04): the instant is data, never a database clock.
  at bigint not null,
  -- The domain event as a union evolves with the product, so it is stored whole.
  event jsonb not null check (jsonb_typeof(event) = 'object' and event ->> 'id' = event_id),
  recorded_at timestamptz not null default now(),
  primary key (match_id, event_id),
  unique (match_id, sequence),
  -- Composite FK keeps every event in the team of its match; matches are archived, never hard-deleted.
  foreign key (team_id, match_id) references public.matches (team_id, id) on delete cascade
);

create table public.match_guests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null,
  match_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  shirt_number smallint check (shirt_number between 1 and 99),
  created_at timestamptz not null default now(),
  foreign key (team_id, match_id) references public.matches (team_id, id) on delete cascade
);

create index match_guests_match_idx on public.match_guests (match_id);

-- Defence in depth for the grants below: nobody edits or removes an event, whatever role runs the statement.
create function app_private.reject_event_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A team removal cascades through its matches to the events: that referential delete runs one level deeper.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'match events are append-only' using errcode = '42501';
end;
$$;

create trigger match_events_append_only
  before update or delete on public.match_events
  for each row execute function app_private.reject_event_change();

alter table public.match_events enable row level security;
alter table public.match_guests enable row level security;

-- Least privilege: nothing for anon; select and insert for members below. No UPDATE or DELETE grant exists.
revoke all on table public.match_events, public.match_guests from public, anon, authenticated;
grant select, insert on table public.match_events to authenticated;
grant select, insert on table public.match_guests to authenticated;

-- A club admin reaches every team; a coach only the teams they belong to (deactivated accounts fail the helper).
create policy match_events_select on public.match_events
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy match_events_insert on public.match_events
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));

create policy match_guests_select on public.match_guests
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy match_guests_insert on public.match_guests
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));

-- append_match_event ---------------------------------------------------------------------------
-- Security invoker with an empty search_path: RLS and grants still apply to every statement. The match row is
-- locked first (FOR UPDATE through the caller's own RLS), so concurrent appends to one match are serialized and the
-- next sequence is race-free. An id that is already stored is returned as stored (idempotent replay, D-12): the
-- caller compares the content. Errors: P0002 match not visible or unknown, 22023 malformed event.
-- Returns {"sequence": n, "event": {...}}.
create function public.append_match_event(p_match_id uuid, p_event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_team_id uuid;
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

  select m.team_id into v_team_id from public.matches m where m.id = p_match_id for update;
  if not found then
    raise exception 'match not found' using errcode = 'P0002';
  end if;

  select e.sequence, e.event into v_sequence, v_event
    from public.match_events e where e.match_id = p_match_id and e.event_id = v_event_id;
  if found then
    return jsonb_build_object('sequence', v_sequence, 'event', v_event);
  end if;

  select coalesce(max(e.sequence), 0) + 1 into v_sequence from public.match_events e where e.match_id = p_match_id;
  insert into public.match_events (match_id, team_id, event_id, sequence, at, event)
    values (p_match_id, v_team_id, v_event_id, v_sequence, v_at, p_event);
  return jsonb_build_object('sequence', v_sequence, 'event', p_event);
end;
$$;

revoke all on function public.append_match_event(uuid, jsonb) from public, anon;
grant execute on function public.append_match_event(uuid, jsonb) to authenticated;
