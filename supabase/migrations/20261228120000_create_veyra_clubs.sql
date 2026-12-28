-- Veyra Clubs: membership and moderation are enforced by SECURITY DEFINER RPCs.
create table if not exists public.veyra_clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 3 and 32),
  description text not null default '' check (char_length(description) <= 240),
  join_mode text not null default 'open' check (join_mode in ('open','approval')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists veyra_clubs_name_ci_uidx on public.veyra_clubs (lower(name));
create index if not exists veyra_clubs_created_idx on public.veyra_clubs (created_at desc);

create table if not exists public.veyra_club_members (
  club_id uuid not null references public.veyra_clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  status text not null default 'active' check (status in ('active','pending','declined')),
  joined_at timestamptz not null default now(),
  primary key (club_id,user_id)
);
create index if not exists veyra_club_members_user_idx on public.veyra_club_members(user_id,status);
create index if not exists veyra_club_members_club_idx on public.veyra_club_members(club_id,status,joined_at);

alter table public.veyra_clubs enable row level security;
alter table public.veyra_club_members enable row level security;
revoke all on public.veyra_clubs from anon, authenticated;
revoke all on public.veyra_club_members from anon, authenticated;

create or replace function public.veyra_club_snapshot()
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_clubs jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'description',c.description,'join_mode',c.join_mode,
    'created_at',c.created_at,'member_count',coalesce(m.member_count,0),
    'my_status',mine.status,'my_role',mine.role
  ) order by (mine.status='active') desc,c.created_at desc),'[]'::jsonb)
  into v_clubs
  from public.veyra_clubs c
  left join lateral (select count(*)::integer member_count from public.veyra_club_members x where x.club_id=c.id and x.status='active') m on true
  left join public.veyra_club_members mine on mine.club_id=c.id and mine.user_id=v_user
  where mine.user_id is not null or c.created_at > now() - interval '365 days';
  return jsonb_build_object('clubs',v_clubs);
end $$;
revoke all on function public.veyra_club_snapshot() from public, anon;
grant execute on function public.veyra_club_snapshot() to authenticated;

create or replace function public.veyra_club_create(p_name text,p_description text default '',p_join_mode text default 'open')
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_club public.veyra_clubs%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 3 and 32 then raise exception 'Kulüp adı 3-32 karakter olmalı'; end if;
  if char_length(coalesce(p_description,'')) > 240 then raise exception 'Açıklama en fazla 240 karakter olabilir'; end if;
  if coalesce(p_join_mode,'open') not in ('open','approval') then raise exception 'Geçersiz katılım yöntemi'; end if;
  if (select count(*) from public.veyra_clubs where created_by=v_user) >= 5 then raise exception 'Bir hesap en fazla 5 kulüp kurabilir'; end if;
  insert into public.veyra_clubs(name,description,join_mode,created_by)
  values (btrim(p_name),btrim(coalesce(p_description,'')),coalesce(p_join_mode,'open'),v_user)
  returning * into v_club;
  insert into public.veyra_club_members(club_id,user_id,role,status) values(v_club.id,v_user,'owner','active');
  return jsonb_build_object('club_id',v_club.id,'created',true);
exception when unique_violation then raise exception 'Bu kulüp adı zaten kullanılıyor'; end $$;
revoke all on function public.veyra_club_create(text,text,text) from public, anon;
grant execute on function public.veyra_club_create(text,text,text) to authenticated;

create or replace function public.veyra_club_join(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_club public.veyra_clubs%rowtype; v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_club from public.veyra_clubs where id=p_club_id for update;
  if not found then raise exception 'Kulüp bulunamadı'; end if;
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='active') then
    return jsonb_build_object('status','active','already_member',true);
  end if;
  if (select count(*) from public.veyra_club_members where user_id=v_user and status='active') >= 20 then raise exception 'Bir hesap en fazla 20 kulübe katılabilir'; end if;
  if (select count(*) from public.veyra_club_members where club_id=p_club_id and status='active') >= 200 then raise exception 'Kulüp üye sınırına ulaştı'; end if;
  v_status := case when v_club.join_mode='open' then 'active' else 'pending' end;
  insert into public.veyra_club_members(club_id,user_id,role,status)
  values(p_club_id,v_user,'member',v_status)
  on conflict(club_id,user_id) do update set status=excluded.status,joined_at=now(),role='member';
  return jsonb_build_object('status',v_status);
end $$;
revoke all on function public.veyra_club_join(uuid) from public, anon;
grant execute on function public.veyra_club_join(uuid) to authenticated;

create or replace function public.veyra_club_members(p_club_id uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='active') then
    raise exception 'Üye listesi yalnızca kulüp üyelerine açıktır';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'role',m.role,'status',m.status,'joined_at',m.joined_at,'is_me',m.user_id=v_user)
    order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end,m.joined_at),'[]'::jsonb)
  into v_result from public.veyra_club_members m
  where m.club_id=p_club_id and (m.status='active' or exists(
    select 1 from public.veyra_club_members mine where mine.club_id=p_club_id and mine.user_id=v_user and mine.status='active' and mine.role in ('owner','admin')
  ));
  return v_result;
end $$;
revoke all on function public.veyra_club_members(uuid) from public, anon;
grant execute on function public.veyra_club_members(uuid) to authenticated;

create or replace function public.veyra_club_decide_member(p_club_id uuid,p_user_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select role into v_role from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='active';
  if coalesce(v_role,'') not in ('owner','admin') then raise exception 'Bu işlem için kulüp yöneticisi olmalısın'; end if;
  if p_accept and (select count(*) from public.veyra_club_members where club_id=p_club_id and status='active') >= 200 then raise exception 'Kulüp üye sınırına ulaştı'; end if;
  update public.veyra_club_members set status=case when p_accept then 'active' else 'declined' end,joined_at=case when p_accept then now() else joined_at end
  where club_id=p_club_id and user_id=p_user_id and status='pending' and role='member';
  if not found then raise exception 'Bekleyen üyelik isteği bulunamadı'; end if;
  return jsonb_build_object('accepted',p_accept);
end $$;
revoke all on function public.veyra_club_decide_member(uuid,uuid,boolean) from public, anon;
grant execute on function public.veyra_club_decide_member(uuid,uuid,boolean) to authenticated;

create or replace function public.veyra_club_leave(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and role='owner' and status='active') then
    raise exception 'Kulüp kurucusu ayrılmadan önce başka bir yönetici atamalı veya kulübü kapatmalı';
  end if;
  delete from public.veyra_club_members where club_id=p_club_id and user_id=v_user;
  if not found then raise exception 'Bu kulübün üyesi değilsin'; end if;
  return jsonb_build_object('left',true);
end $$;
revoke all on function public.veyra_club_leave(uuid) from public, anon;
grant execute on function public.veyra_club_leave(uuid) to authenticated;


create or replace function public.veyra_club_set_admin(p_club_id uuid,p_user_id uuid,p_make_admin boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and role='owner' and status='active') then
    raise exception 'Yalnızca kulüp kurucusu yönetici atayabilir';
  end if;
  if p_user_id=v_user then raise exception 'Kurucu rolü değiştirilemez'; end if;
  update public.veyra_club_members set role=case when p_make_admin then 'admin' else 'member' end
  where club_id=p_club_id and user_id=p_user_id and status='active' and role in ('member','admin');
  if not found then raise exception 'Aktif kulüp üyesi bulunamadı'; end if;
  return jsonb_build_object('admin',p_make_admin);
end $$;
revoke all on function public.veyra_club_set_admin(uuid,uuid,boolean) from public, anon;
grant execute on function public.veyra_club_set_admin(uuid,uuid,boolean) to authenticated;

create or replace function public.veyra_club_close(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  delete from public.veyra_clubs c where c.id=p_club_id and c.created_by=v_user
    and exists(select 1 from public.veyra_club_members m where m.club_id=c.id and m.user_id=v_user and m.role='owner' and m.status='active');
  if not found then raise exception 'Kulübü yalnızca kurucusu kapatabilir'; end if;
  return jsonb_build_object('closed',true);
end $$;
revoke all on function public.veyra_club_close(uuid) from public, anon;
grant execute on function public.veyra_club_close(uuid) to authenticated;
