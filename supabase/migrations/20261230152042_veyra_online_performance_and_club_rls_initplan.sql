-- Targeted online-play/community query improvements.
-- These indexes cover the two foreign keys reported by Supabase's performance advisor.
create index if not exists tournament_match_adjudications_host_id_idx
  on public.tournament_match_adjudications (host_id);

create index if not exists veyra_clubs_created_by_idx
  on public.veyra_clubs (created_by);

-- Evaluate auth.uid() once per statement rather than once per candidate row.
drop policy if exists veyra_club_members_read on public.veyra_club_members;
create policy veyra_club_members_read
  on public.veyra_club_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.veyra_club_can_read_members(club_id, status)
  );
