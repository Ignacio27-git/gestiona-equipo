-- family-link (ROADMAP 5.1, D-07): the shareable family calendar link of a team and the narrow RPC that serves it.
--
-- A team has at most one link. The table stores only the SHA-256 hash (lowercase hex) of the token: the server issues
-- and hashes the token, and the plaintext is shown once to the coach and never persisted. Coaches of the team and the
-- club admin manage the row under their own session (RLS, no service role). No client can read the hash back: the
-- hash is the bearer key of the RPC, so the column grants leave `token_hash` writable but not selectable.
--
-- Anonymous readers reach the data through one SECURITY DEFINER function only: `public.family_calendar(text)`. It
-- takes the hash of the presented token and returns a jsonb document with a fixed whitelist of fields, or null when
-- the hash is malformed, unknown, rotated or deleted (one null keeps the public 404 uniform). Anon keeps no grant on
-- any table. Names that appear in the result are the team name and, per non-archived match, the day, the kickoff
-- instant (null while to be confirmed), the opponent, home/away, the round and the competition.
--
-- Expand migration (D-27): additive only. RLS is enabled in this same file (D-25).
-- Rollback = a compensating forward migration (forward-only, D-25); never edit this file. It must drop
-- public.family_calendar(text) and then the table public.team_family_links.

create table public.team_family_links (
  team_id uuid primary key references public.teams (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  rotated_at timestamptz
);

alter table public.team_family_links enable row level security;

-- Least privilege: nothing for anon. The hash is never selectable (the RPC is its only reader); the team id is
-- immutable, so a link cannot be moved to another team.
revoke all on table public.team_family_links from public, anon, authenticated;
grant select (team_id, created_at, rotated_at), insert, delete on table public.team_family_links to authenticated;
grant update (token_hash, rotated_at) on table public.team_family_links to authenticated;

-- A club admin reaches every team; a coach only the teams they belong to (deactivated accounts fail the helper).
create policy team_family_links_select on public.team_family_links
  for select to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy team_family_links_insert on public.team_family_links
  for insert to authenticated
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy team_family_links_update on public.team_family_links
  for update to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id))
  with check ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));
create policy team_family_links_delete on public.team_family_links
  for delete to authenticated
  using ((select app_rls.is_club_admin()) or app_rls.is_team_member(team_id));

-- family_calendar ---------------------------------------------------------------------------------------------
-- Security definer with an empty search_path and fully qualified references: it reads the link, the team and its
-- matches on behalf of anon, and returns only the whitelist below. Matches run by day, timed ones before those still
-- to be confirmed, then by id so the order is stable. A malformed hash never touches the table.
create function public.family_calendar(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'team_name', t.name,
    'matches', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'match_date', m.match_date,
            'kickoff_at', m.kickoff_at,
            'opponent', m.opponent,
            'is_home', m.is_home,
            'round', m.round,
            'competition', m.competition
          )
          order by m.match_date, m.kickoff_at nulls last, m.id
        )
        from public.matches m
        where m.team_id = l.team_id and m.archived_at is null
      ),
      '[]'::jsonb
    )
  )
  from public.team_family_links l
  join public.teams t on t.id = l.team_id
  where p_token_hash ~ '^[0-9a-f]{64}$'
    and l.token_hash = p_token_hash;
$$;

-- The one function anon may execute (S-FL-12); authenticated has no use for it (the family client is always anon).
revoke all on function public.family_calendar(text) from public, anon, authenticated;
grant execute on function public.family_calendar(text) to anon;
