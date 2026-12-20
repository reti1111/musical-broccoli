drop policy if exists "Accepted friends can spectate live games" on public.games;
create policy "Accepted friends can spectate live games"
  on public.games for select to authenticated
  using (
    status = 'in_progress'
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id in (white_player_id, black_player_id))
          or (f.addressee_id = (select auth.uid()) and f.requester_id in (white_player_id, black_player_id))
        )
    )
  );

create or replace function public.veyra_can_access_game_social(p_game_id uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.games g
    where g.id = p_game_id
      and (
        (select auth.uid()) in (g.white_player_id, g.black_player_id)
        or exists (
          select 1 from public.friendships f
          where f.status = 'accepted'
            and (
              (f.requester_id = (select auth.uid()) and f.addressee_id in (g.white_player_id, g.black_player_id))
              or (f.addressee_id = (select auth.uid()) and f.requester_id in (g.white_player_id, g.black_player_id))
            )
        )
      )
  );
$$;
revoke all on function public.veyra_can_access_game_social(uuid) from public, anon;
grant execute on function public.veyra_can_access_game_social(uuid) to authenticated;
create index if not exists game_chat_messages_sender_created_idx on public.game_chat_messages(sender_id, created_at desc);
create index if not exists game_live_reactions_sender_created_idx on public.game_live_reactions(sender_id, created_at desc);
create index if not exists game_spectator_presence_user_idx on public.game_spectator_presence(user_id);
