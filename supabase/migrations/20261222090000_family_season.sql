-- family-season (ROADMAP 5.2, D-52): the anon family_calendar RPC also carries score-only season data, so the family
-- page can show results and season goals without ever receiving anything that allows deriving playing time.
--
-- `public.family_calendar(text)` keeps its signature, so it stays the single function anon may execute (S-FL-12).
-- Same hash check and the same null contract: a malformed, unknown, rotated or deleted hash yields null. The document
-- is now:
--   team_name, matches, players, archived_scorers
--   match (non-archived only, 5.1 order): match_date, kickoff_at, opponent, is_home, round, competition,
--     format, events, guests
--   events: { sequence, event } by sequence. `event` is rebuilt KEY BY KEY, never the stored jsonb, so extra stored
--     keys cannot leak. Only these types are returned: period-started, clock-paused, clock-resumed, period-ended,
--     goal-scored, opponent-goal-scored, and `void` events whose chain of targets ends in one of those (a void of a
--     void of a goal is in; a void of a substitution, or of a void of a substitution, is out). Lineup, bench,
--     substitutions, manual minutes, tactical events and unknown types are never returned, so playing time cannot be
--     reconstructed. Events of unfinished matches are returned on purpose: the finished filter is TypeScript
--     (decision 18); at worst a direct caller sees goals of a match in progress, never minutes.
--   guests: { id, name } of the match, by creation time (no shirt number).
--   players: the active squad { id, name, numbers } in manual order; numbers come from active kits only, in kit
--     creation order.
--   archived_scorers: archived players that are the scorer of a returned goal event { id, name, numbers }, by name.
--     Names of any other archived player are never returned.
-- Ids are uuids as stored (decision 25).
--
-- Expand migration (D-27): `create or replace`, no table changes. Grants are re-issued below (D-25).
-- Rollback = a compensating forward migration (forward-only, D-25); never edit this file. It must restore the 5.1
-- body of public.family_calendar(text) from 20261221120000_family_links.sql and re-issue the same revoke and grant.

create or replace function public.family_calendar(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recursive link as (
    select l.team_id, t.name
    from public.team_family_links l
    join public.teams t on t.id = l.team_id
    where p_token_hash ~ '^[0-9a-f]{64}$'
      and l.token_hash = p_token_hash
  ),
  open_matches as (
    select m.*
    from public.matches m
    join link on link.team_id = m.team_id
    where m.archived_at is null
  ),
  -- The base of the whitelist: clock events and goals. Voids join through the recursive step below.
  seed as (
    select e.match_id, e.event_id
    from public.match_events e
    join open_matches m on m.id = e.match_id
    where e.event ->> 'type' in (
      'period-started', 'clock-paused', 'clock-resumed', 'period-ended', 'goal-scored', 'opponent-goal-scored'
    )
  ),
  -- A void is returned only when its target is returned (directly or as another returned void). `union` removes
  -- duplicates, so a self-referencing void cannot loop.
  chain (match_id, event_id) as (
    select s.match_id, s.event_id from seed s
    union
    select e.match_id, e.event_id
    from public.match_events e
    join chain c on c.match_id = e.match_id and e.event ->> 'targetId' = c.event_id
    where e.event ->> 'type' = 'void'
  ),
  shown as (
    select
      e.match_id,
      e.sequence,
      jsonb_strip_nulls(
        case e.event ->> 'type'
          when 'goal-scored' then jsonb_build_object(
            'id', e.event -> 'id', 'at', e.event -> 'at', 'type', e.event -> 'type',
            'scorer', e.event -> 'scorer',
            'opponentOwnGoal', e.event -> 'opponentOwnGoal',
            'minute', case when jsonb_typeof(e.event -> 'minute') = 'object'
              then jsonb_build_object('period', e.event #> '{minute,period}', 'minute', e.event #> '{minute,minute}') end
          )
          when 'opponent-goal-scored' then jsonb_build_object(
            'id', e.event -> 'id', 'at', e.event -> 'at', 'type', e.event -> 'type',
            'minute', case when jsonb_typeof(e.event -> 'minute') = 'object'
              then jsonb_build_object('period', e.event #> '{minute,period}', 'minute', e.event #> '{minute,minute}') end
          )
          when 'void' then jsonb_build_object(
            'id', e.event -> 'id', 'at', e.event -> 'at', 'type', e.event -> 'type', 'targetId', e.event -> 'targetId'
          )
          else jsonb_build_object('id', e.event -> 'id', 'at', e.event -> 'at', 'type', e.event -> 'type')
        end
      ) as event
    from chain c
    join public.match_events e on e.match_id = c.match_id and e.event_id = c.event_id
  )
  select jsonb_build_object(
    'team_name', l.name,
    'matches', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'match_date', m.match_date,
            'kickoff_at', m.kickoff_at,
            'opponent', m.opponent,
            'is_home', m.is_home,
            'round', m.round,
            'competition', m.competition,
            'format', m.format,
            'events', coalesce(
              (
                select jsonb_agg(jsonb_build_object('sequence', s.sequence, 'event', s.event) order by s.sequence)
                from shown s
                where s.match_id = m.id
              ),
              '[]'::jsonb
            ),
            'guests', coalesce(
              (
                select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.created_at, g.id)
                from public.match_guests g
                where g.match_id = m.id
              ),
              '[]'::jsonb
            )
          )
          order by m.match_date, m.kickoff_at nulls last, m.id
        )
        from open_matches m
      ),
      '[]'::jsonb
    ),
    'players', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'name', p.name,
            'numbers', coalesce(
              (
                select jsonb_agg(n.number order by k.created_at, k.id)
                from public.player_kit_numbers n
                join public.kits k on k.id = n.kit_id and k.archived_at is null
                where n.player_id = p.id
              ),
              '[]'::jsonb
            )
          )
          order by p.sort_order, p.id
        )
        from public.players p
        where p.team_id = l.team_id and p.archived_at is null
      ),
      '[]'::jsonb
    ),
    'archived_scorers', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'name', p.name,
            'numbers', coalesce(
              (
                select jsonb_agg(n.number order by k.created_at, k.id)
                from public.player_kit_numbers n
                join public.kits k on k.id = n.kit_id and k.archived_at is null
                where n.player_id = p.id
              ),
              '[]'::jsonb
            )
          )
          order by p.name, p.id
        )
        from public.players p
        where p.team_id = l.team_id
          and p.archived_at is not null
          and exists (
            select 1
            from shown s
            where s.event ->> 'type' = 'goal-scored' and s.event ->> 'scorer' = p.id::text
          )
      ),
      '[]'::jsonb
    )
  )
  from link l;
$$;

-- create or replace keeps the existing privileges; they are re-issued so this file states the whole contract:
-- anon is the only role that may execute it (S-FL-12), PUBLIC and authenticated may not.
revoke all on function public.family_calendar(text) from public, anon, authenticated;
grant execute on function public.family_calendar(text) to anon;
