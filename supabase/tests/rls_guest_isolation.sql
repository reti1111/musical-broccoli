-- Two independent Guest identities and one unrelated player.
-- Runs only inside the disposable CI database.
insert into public.games (id, white_player_id, black_player_id, time_control_seconds, increment_seconds, rated)
values
  ('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',180,2,false),
  ('10000000-0000-4000-8000-000000000002','cccccccc-cccc-4ccc-8ccc-cccccccccccc','dddddddd-dddd-4ddd-8ddd-dddddddddddd',180,2,false);

insert into public.game_moves (game_id, ply, player_id, san, uci, fen_after)
values
  ('10000000-0000-4000-8000-000000000001',1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','e4','e2e4','fixture-fen-a'),
  ('10000000-0000-4000-8000-000000000002',1,'cccccccc-cccc-4ccc-8ccc-cccccccccccc','d4','d2d4','fixture-fen-b');

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
begin
  if (select count(*) from public.games) <> 1 then
    raise exception 'Guest A must see exactly its own game';
  end if;
  if (select count(*) from public.game_moves) <> 1 then
    raise exception 'Guest A must see moves only from its own game';
  end if;
  if exists (select 1 from public.games where id='10000000-0000-4000-8000-000000000002') then
    raise exception 'Guest A read another Guest game';
  end if;
end $$;

select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$
begin
  if (select count(*) from public.games) <> 1 then
    raise exception 'Guest B must see exactly its own game';
  end if;
  if (select count(*) from public.game_moves) <> 1 then
    raise exception 'Guest B must see moves only from its own game';
  end if;
  if exists (select 1 from public.games where id='10000000-0000-4000-8000-000000000002') then
    raise exception 'Guest B read an unrelated game';
  end if;
end $$;
reset role;

-- An unauthenticated anon role has no table privilege at all.
do $$
begin
  if has_table_privilege('anon','public.games','SELECT') then
    raise exception 'anon must not have direct SELECT on games';
  end if;
  if has_table_privilege('anon','public.game_moves','SELECT') then
    raise exception 'anon must not have direct SELECT on game_moves';
  end if;
end $$;

select 'RLS guest isolation: PASS' as result;
