create table if not exists public.anti_cheat_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id uuid references public.games(id) on delete set null,
  event_type text not null check (event_type in ('malformed_move_request','foreign_game_move','turn_violation','illegal_move','move_request_flood','player_report')),
  severity smallint not null default 0 check (severity between 0 and 100),
  evidence jsonb not null default '{}'::jsonb,
  review_status text not null default 'pending' check (review_status in ('pending','reviewed','dismissed','confirmed')),
  created_at timestamptz not null default now()
);
create index if not exists anti_cheat_events_user_recent_idx on public.anti_cheat_events(user_id,created_at desc);
create index if not exists anti_cheat_events_game_idx on public.anti_cheat_events(game_id,created_at desc);

create table if not exists public.anti_cheat_reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_player_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('engine_assistance','outside_assistance','account_sharing','suspicious_behavior','other')),
  details text not null default '' check (char_length(details) <= 500),
  status text not null default 'pending' check (status in ('pending','reviewing','dismissed','confirmed')),
  created_at timestamptz not null default now(),
  unique(game_id,reporter_id),
  check (reporter_id <> reported_player_id)
);
create index if not exists anti_cheat_reports_target_recent_idx on public.anti_cheat_reports(reported_player_id,created_at desc);

create table if not exists public.anti_cheat_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sanction_type text not null check (sanction_type in ('temporary_match_lock','temporary_account_lock','permanent_ban')),
  reason text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  status text not null default 'active' check (status in ('active','revoked','expired')),
  evidence_event_ids uuid[] not null default '{}',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (sanction_type <> 'permanent_ban' or ends_at is null)
);
create index if not exists anti_cheat_sanctions_user_active_idx on public.anti_cheat_sanctions(user_id,starts_at desc) where status='active';

create table if not exists public.anti_cheat_move_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  game_id uuid references public.games(id) on delete set null,
  bucket_start timestamptz not null,
  request_count integer not null default 0,
  blocked_until timestamptz
);

alter table public.anti_cheat_events enable row level security;
alter table public.anti_cheat_reports enable row level security;
alter table public.anti_cheat_sanctions enable row level security;
alter table public.anti_cheat_move_rate_limits enable row level security;
revoke all on public.anti_cheat_events,public.anti_cheat_reports,public.anti_cheat_sanctions,public.anti_cheat_move_rate_limits from public,anon,authenticated;
grant all on public.anti_cheat_events,public.anti_cheat_reports,public.anti_cheat_sanctions,public.anti_cheat_move_rate_limits to service_role;

create or replace function public.veyra_anticheat_consume_move_request(p_user_id uuid,p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_bucket timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp())/10)*10);
  v_row public.anti_cheat_move_rate_limits%rowtype;
begin
  insert into public.anti_cheat_move_rate_limits(user_id,game_id,bucket_start,request_count,blocked_until)
  values(p_user_id,p_game_id,v_bucket,1,null)
  on conflict(user_id) do update
  set game_id=excluded.game_id,
      request_count=case when anti_cheat_move_rate_limits.blocked_until>clock_timestamp() then anti_cheat_move_rate_limits.request_count
        when anti_cheat_move_rate_limits.bucket_start=excluded.bucket_start then anti_cheat_move_rate_limits.request_count+1 else 1 end,
      bucket_start=case when anti_cheat_move_rate_limits.blocked_until>clock_timestamp() then anti_cheat_move_rate_limits.bucket_start else excluded.bucket_start end,
      blocked_until=case
        when anti_cheat_move_rate_limits.blocked_until>clock_timestamp() then anti_cheat_move_rate_limits.blocked_until
        when anti_cheat_move_rate_limits.bucket_start=excluded.bucket_start and anti_cheat_move_rate_limits.request_count>=24 then clock_timestamp()+interval '30 seconds'
        else null end
  returning * into v_row;
  return jsonb_build_object('allowed',coalesce(v_row.blocked_until<=clock_timestamp(),true),'request_count',v_row.request_count,'blocked_until',v_row.blocked_until);
end;
$$;
revoke all on function public.veyra_anticheat_consume_move_request(uuid,uuid) from public,anon,authenticated;
grant execute on function public.veyra_anticheat_consume_move_request(uuid,uuid) to service_role;
