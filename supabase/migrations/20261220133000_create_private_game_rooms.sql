create table if not exists public.private_game_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete set null,
  invite_code_hash text not null unique,
  invite_token_hash text not null unique,
  status text not null default 'waiting' check (status in ('waiting','active','cancelled','expired')),
  time_control_seconds integer not null check (time_control_seconds between 10 and 86400),
  increment_seconds integer not null default 0 check (increment_seconds between 0 and 120),
  rated boolean not null default false,
  game_id uuid references public.games(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  joined_at timestamptz
);
create index if not exists private_game_rooms_host_created_idx on public.private_game_rooms(host_id, created_at desc);
create index if not exists private_game_rooms_expiry_idx on public.private_game_rooms(expires_at) where status = 'waiting';
alter table public.private_game_rooms enable row level security;
revoke all on public.private_game_rooms from anon, authenticated;
grant all on public.private_game_rooms to service_role;

create or replace function public.veyra_join_private_room(p_room_id uuid, p_guest_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.private_game_rooms%rowtype;
  created_game_id uuid;
  white_id uuid;
  black_id uuid;
begin
  if p_guest_id is null then raise exception 'Authentication required'; end if;
  select * into room from public.private_game_rooms where id = p_room_id for update;
  if not found then raise exception 'Room not found'; end if;
  if room.host_id = p_guest_id then raise exception 'You cannot join your own room'; end if;
  if room.status <> 'waiting' or room.guest_id is not null then raise exception 'Room is no longer available'; end if;
  if room.expires_at <= now() then
    update public.private_game_rooms set status = 'expired' where id = room.id;
    raise exception 'Room invitation has expired';
  end if;
  if exists (
    select 1 from public.games
    where status = 'in_progress'
      and (white_player_id in (room.host_id, p_guest_id) or black_player_id in (room.host_id, p_guest_id))
  ) then raise exception 'One of the players already has an active game'; end if;

  if random() < 0.5 then white_id := room.host_id; black_id := p_guest_id;
  else white_id := p_guest_id; black_id := room.host_id; end if;

  insert into public.games (
    white_player_id, black_player_id, status, time_control_seconds,
    increment_seconds, rated, white_clock_ms, black_clock_ms,
    started_at, last_move_at
  ) values (
    white_id, black_id, 'in_progress', room.time_control_seconds,
    room.increment_seconds, false, room.time_control_seconds * 1000,
    room.time_control_seconds * 1000, now(), now()
  ) returning id into created_game_id;

  update public.private_game_rooms
    set guest_id = p_guest_id, status = 'active', game_id = created_game_id, joined_at = now()
    where id = room.id;

  return jsonb_build_object('joined', true, 'game_id', created_game_id, 'room_id', room.id);
end;
$$;
revoke all on function public.veyra_join_private_room(uuid, uuid) from public, anon, authenticated;
grant execute on function public.veyra_join_private_room(uuid, uuid) to service_role;
