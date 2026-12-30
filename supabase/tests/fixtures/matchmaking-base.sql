-- Isolated CI-only schema fixture. Never run against a hosted database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;


create schema auth;
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create table public.games (
  id uuid primary key default gen_random_uuid(),
  white_player_id uuid not null,
  black_player_id uuid not null,
  status text not null default 'in_progress',
  time_control_seconds integer not null,
  increment_seconds integer not null default 0,
  rated boolean not null default true,
  initial_fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  current_fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text,
  result text,
  termination text,
  white_clock_ms bigint,
  black_clock_ms bigint,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  last_move_at timestamptz,
  created_at timestamptz not null default now(),
  draw_offer_by uuid
);

create table public.matchmaking_queue (
  user_id uuid primary key,
  time_control_seconds integer not null,
  increment_seconds integer not null default 0,
  rated boolean not null default true,
  rating_snapshot integer not null,
  queued_at timestamptz not null default now(),
  rating_range integer not null default 500
);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null,
  addressee_id uuid not null,
  status text not null
);

create table public.game_moves (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  ply integer not null,
  player_id uuid not null,
  san text not null,
  uci text not null,
  fen_after text not null,
  clock_ms bigint,
  created_at timestamptz not null default now()
);

alter table public.games enable row level security;
alter table public.game_moves enable row level security;
grant select on public.games, public.game_moves, public.friendships to authenticated;
grant all on public.games, public.matchmaking_queue to service_role;

create policy "Players and accepted friends can read games"
on public.games for select to authenticated
using (
  (select auth.uid()) = white_player_id
  or (select auth.uid()) = black_player_id
  or (
    status = 'in_progress'
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = (select auth.uid()) and f.addressee_id = any(array[games.white_player_id,games.black_player_id]))
          or
          (f.addressee_id = (select auth.uid()) and f.requester_id = any(array[games.white_player_id,games.black_player_id]))
        )
    )
  )
);

create policy "Players can read moves from their own games"
on public.game_moves for select to authenticated
using (
  exists (
    select 1 from public.games g
    where g.id = game_moves.game_id
      and (
        (select auth.uid()) = g.white_player_id
        or (select auth.uid()) = g.black_player_id
      )
  )
);

grant usage on schema public to authenticated, service_role;

-- Reproduce the current project's broad default grants before the migration.
alter default privileges for role postgres in schema public
  grant all on tables to anon, authenticated;

create table public.profiles (
  id uuid primary key,
  username text not null,
  display_name text not null,
  bio text not null default ''
);
alter table public.profiles enable row level security;
grant all on public.profiles to anon, authenticated;
create policy "CI public profiles are readable"
on public.profiles for select to anon, authenticated using (true);
create policy "CI owners can update profiles"
on public.profiles for update to authenticated
using ((select auth.uid())=id)
with check ((select auth.uid())=id);

-- Minimal social/support fixtures for least-privilege grant regression tests.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null,
  recipient_id uuid not null,
  body text not null,
  created_at timestamptz not null default now()
);
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  category text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
alter table public.support_tickets enable row level security;
grant all on public.messages, public.support_tickets to anon, authenticated;
create policy "CI friends can read their direct messages"
on public.messages for select to authenticated
using (
  ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)
  and exists (
    select 1 from public.friendships f
    where f.status='accepted'
      and ((f.requester_id=messages.sender_id and f.addressee_id=messages.recipient_id)
        or (f.requester_id=messages.recipient_id and f.addressee_id=messages.sender_id))
  )
);
create policy "CI friends can send direct messages"
on public.messages for insert to authenticated
with check (
  (select auth.uid()) = sender_id
  and exists (
    select 1 from public.friendships f
    where f.status='accepted'
      and ((f.requester_id=messages.sender_id and f.addressee_id=messages.recipient_id)
        or (f.requester_id=messages.recipient_id and f.addressee_id=messages.sender_id))
  )
);
create policy "CI users can submit their own support tickets"
on public.support_tickets for insert to authenticated
with check ((select auth.uid())=user_id);
