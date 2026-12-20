create table if not exists public.game_chat_messages (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists game_chat_messages_game_created_idx on public.game_chat_messages(game_id, created_at desc);
create table if not exists public.game_spectator_presence (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
create index if not exists game_spectator_presence_seen_idx on public.game_spectator_presence(game_id, last_seen_at desc);
create table if not exists public.game_live_reactions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  reaction text not null check (reaction in ('👏','🔥','✨','💚','♟️')),
  created_at timestamptz not null default now()
);
create index if not exists game_live_reactions_game_created_idx on public.game_live_reactions(game_id, created_at desc);
alter table public.game_chat_messages enable row level security;
alter table public.game_spectator_presence enable row level security;
alter table public.game_live_reactions enable row level security;
create or replace function public.veyra_can_access_game_social(p_game_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null and exists (
    select 1 from public.games g where g.id = p_game_id and (
      auth.uid() in (g.white_player_id, g.black_player_id)
      or exists (
        select 1 from public.friendships f where f.status = 'accepted'
        and ((f.requester_id = auth.uid() and f.addressee_id in (g.white_player_id, g.black_player_id))
          or (f.addressee_id = auth.uid() and f.requester_id in (g.white_player_id, g.black_player_id)))
      )
    )
  );
$$;
revoke all on function public.veyra_can_access_game_social(uuid) from public, anon;
grant execute on function public.veyra_can_access_game_social(uuid) to authenticated;
drop policy if exists "Game participants and accepted friend spectators can read chat" on public.game_chat_messages;
create policy "Game participants and accepted friend spectators can read chat" on public.game_chat_messages for select to authenticated using (public.veyra_can_access_game_social(game_id));
drop policy if exists "Game participants and accepted friend spectators can read reactions" on public.game_live_reactions;
create policy "Game participants and accepted friend spectators can read reactions" on public.game_live_reactions for select to authenticated using (public.veyra_can_access_game_social(game_id));
revoke all on public.game_chat_messages from anon, authenticated;
revoke all on public.game_spectator_presence from anon, authenticated;
revoke all on public.game_live_reactions from anon, authenticated;
grant select on public.game_chat_messages to authenticated;
grant select on public.game_live_reactions to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_chat_messages') then
    alter publication supabase_realtime add table public.game_chat_messages;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_live_reactions') then
    alter publication supabase_realtime add table public.game_live_reactions;
  end if;
end $$;
