-- Reduce unrelated matchmaking contention without weakening player exclusivity.
-- Each caller is serialized by identity; each compatible pool is serialized independently.
-- A player can therefore never race their own queue row across different pools.
create or replace function public.veyra_join_matchmaking(
  p_user_id uuid,
  p_time_control_seconds integer,
  p_increment_seconds integer,
  p_rated boolean,
  p_rating_snapshot integer,
  p_rating_range integer default 500
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_opponent_id uuid;
  v_game_id uuid;
  v_white_id uuid;
  v_black_id uuid;
  v_existing_game_id uuid;
  v_pool_key text;
begin
  if p_user_id is null
     or p_time_control_seconds not between 10 and 86400
     or p_increment_seconds not between 0 and 120
     or p_rating_snapshot not between 100 and 4000
     or p_rating_range not between 100 and 2000 then
    raise exception 'Invalid matchmaking parameters';
  end if;

  -- Lock order is always caller identity, then compatible pool.
  -- Hash collisions only cause extra waiting; they cannot weaken exclusivity.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('veyra:mm:user:' || p_user_id::text, 0)
  );

  v_pool_key := p_time_control_seconds::text || ':' ||
                p_increment_seconds::text || ':' || p_rated::text;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('veyra:mm:pool:' || v_pool_key, 0)
  );

  select g.id into v_existing_game_id
  from public.games g
  where g.status = 'in_progress'
    and (g.white_player_id = p_user_id or g.black_player_id = p_user_id)
  order by g.started_at desc
  limit 1;

  if v_existing_game_id is not null then
    delete from public.matchmaking_queue q where q.user_id = p_user_id;
    return pg_catalog.jsonb_build_object('status', 'already_playing', 'game_id', v_existing_game_id);
  end if;

  -- Remove expired leases and entries belonging to players already in games.
  delete from public.matchmaking_queue q
  where q.last_seen_at < pg_catalog.now() - interval '90 seconds'
     or q.queued_at < pg_catalog.now() - interval '15 minutes'
     or exists (
       select 1 from public.games g
       where g.status = 'in_progress'
         and (g.white_player_id = q.user_id or g.black_player_id = q.user_id)
     );

  select q.user_id into v_opponent_id
  from public.matchmaking_queue q
  where q.user_id <> p_user_id
    and q.last_seen_at >= pg_catalog.now() - interval '90 seconds'
    and q.time_control_seconds = p_time_control_seconds
    and q.increment_seconds = p_increment_seconds
    and q.rated = p_rated
    and (
      not p_rated
      or pg_catalog.abs(q.rating_snapshot - p_rating_snapshot) <=
        least(
          2000,
          greatest(
            p_rating_range,
            q.rating_range,
            200 + floor(extract(epoch from (pg_catalog.now() - q.queued_at)) / 15) * 100
          )
        )
    )
    and not exists (
      select 1 from public.games g
      where g.status = 'in_progress'
        and (g.white_player_id = q.user_id or g.black_player_id = q.user_id)
    )
  order by q.queued_at asc, pg_catalog.abs(q.rating_snapshot - p_rating_snapshot) asc
  for update skip locked
  limit 1;

  if v_opponent_id is null then
    insert into public.matchmaking_queue (
      user_id,time_control_seconds,increment_seconds,rated,rating_snapshot,rating_range
    ) values (
      p_user_id,p_time_control_seconds,p_increment_seconds,p_rated,p_rating_snapshot,p_rating_range
    )
    on conflict (user_id) do update set
      time_control_seconds = excluded.time_control_seconds,
      increment_seconds = excluded.increment_seconds,
      rated = excluded.rated,
      rating_snapshot = excluded.rating_snapshot,
      rating_range = excluded.rating_range,
      last_seen_at = pg_catalog.now(),
      queued_at = case
        when public.matchmaking_queue.time_control_seconds is distinct from excluded.time_control_seconds
          or public.matchmaking_queue.increment_seconds is distinct from excluded.increment_seconds
          or public.matchmaking_queue.rated is distinct from excluded.rated
        then pg_catalog.now()
        else public.matchmaking_queue.queued_at
      end;

    -- A different pool may have matched this player while this call waited
    -- on the queue row. Recheck after INSERT/UPDATE has acquired its row lock.
    select g.id into v_existing_game_id
    from public.games g
    where g.status = 'in_progress'
      and (g.white_player_id = p_user_id or g.black_player_id = p_user_id)
    order by g.started_at desc
    limit 1;

    if v_existing_game_id is not null then
      delete from public.matchmaking_queue q where q.user_id = p_user_id;
      return pg_catalog.jsonb_build_object('status', 'already_playing', 'game_id', v_existing_game_id);
    end if;

    return pg_catalog.jsonb_build_object('status','waiting');
  end if;

  delete from public.matchmaking_queue q where q.user_id in (p_user_id,v_opponent_id);

  if pg_catalog.random() < 0.5 then
    v_white_id := p_user_id;
    v_black_id := v_opponent_id;
  else
    v_white_id := v_opponent_id;
    v_black_id := p_user_id;
  end if;

  insert into public.games (
    white_player_id,black_player_id,time_control_seconds,increment_seconds,rated,
    white_clock_ms,black_clock_ms
  ) values (
    v_white_id,v_black_id,p_time_control_seconds,p_increment_seconds,p_rated,
    p_time_control_seconds * 1000,p_time_control_seconds * 1000
  ) returning id into v_game_id;

  return pg_catalog.jsonb_build_object(
    'status','matched','game_id',v_game_id,'opponent_id',v_opponent_id,
    'color',case when v_white_id = p_user_id then 'white' else 'black' end
  );
end;
$function$;

revoke all on function public.veyra_join_matchmaking(uuid,integer,integer,boolean,integer,integer) from public, anon, authenticated;
grant execute on function public.veyra_join_matchmaking(uuid,integer,integer,boolean,integer,integer) to service_role;
