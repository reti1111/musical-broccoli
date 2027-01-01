-- Route all club mutations through narrow RPCs. The public functions stay
-- SECURITY INVOKER; private SECURITY DEFINER helpers enforce auth.uid() and
-- serialize quota-sensitive writes so direct PostgREST table writes cannot bypass limits.
create or replace function private.veyra_club_lock_user()
returns void language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('veyra-club-user:'||auth.uid()::text,0));
end $$;

create or replace function private.veyra_club_lock_club(p_club_id uuid)
returns void language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('veyra-club:'||p_club_id::text,0));
end $$;

create or replace function private.veyra_club_create(p_name text,p_description text,p_join_mode text)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_club public.veyra_clubs%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_user();
  if char_length(btrim(coalesce(p_name,''))) not between 3 and 32 then raise exception 'Kulüp adı 3-32 karakter olmalı'; end if;
  if char_length(coalesce(p_description,'')) > 240 then raise exception 'Açıklama en fazla 240 karakter olabilir'; end if;
  if coalesce(p_join_mode,'open') not in ('open','approval') then raise exception 'Geçersiz katılım yöntemi'; end if;
  if (select count(*) from public.veyra_clubs where created_by=v_user) >= 5 then raise exception 'Bir hesap en fazla 5 kulüp kurabilir'; end if;
  insert into public.veyra_clubs(name,description,join_mode,created_by)
  values(btrim(p_name),btrim(coalesce(p_description,'')),coalesce(p_join_mode,'open'),v_user)
  returning * into v_club;
  insert into public.veyra_club_members(club_id,user_id,role,status)
  values(v_club.id,v_user,'owner','active');
  return jsonb_build_object('club_id',v_club.id,'created',true);
exception when unique_violation then raise exception 'Bu kulüp adı zaten kullanılıyor'; end $$;

create or replace function private.veyra_club_join(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_club public.veyra_clubs%rowtype; v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_user();
  perform private.veyra_club_lock_club(p_club_id);
  select * into v_club from public.veyra_clubs where id=p_club_id;
  if not found then raise exception 'Kulüp bulunamadı'; end if;
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='active') then return jsonb_build_object('status','active','already_member',true); end if;
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='pending') then return jsonb_build_object('status','pending','already_pending',true); end if;
  if private.veyra_user_active_club_count() >= 20 then raise exception 'Bir hesap en fazla 20 kulübe katılabilir'; end if;
  if private.veyra_club_member_count(p_club_id) >= 200 then raise exception 'Kulüp üye sınırına ulaştı'; end if;
  delete from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='declined';
  v_status := case when v_club.join_mode='open' then 'active' else 'pending' end;
  insert into public.veyra_club_members(club_id,user_id,role,status) values(p_club_id,v_user,'member',v_status);
  return jsonb_build_object('status',v_status);
end $$;

create or replace function private.veyra_club_decide_member(p_club_id uuid,p_user_id uuid,p_accept boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid(); v_role text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_club(p_club_id);
  select role into v_role from public.veyra_club_members where club_id=p_club_id and user_id=v_user and status='active';
  if coalesce(v_role,'') not in ('owner','admin') then raise exception 'Bu işlem için kulüp yöneticisi olmalısın'; end if;
  if p_accept and private.veyra_club_member_count(p_club_id) >= 200 then raise exception 'Kulüp üye sınırına ulaştı'; end if;
  update public.veyra_club_members
  set status=case when p_accept then 'active' else 'declined' end,
      joined_at=case when p_accept then now() else joined_at end
  where club_id=p_club_id and user_id=p_user_id and status='pending' and role='member';
  if not found then raise exception 'Bekleyen üyelik isteği bulunamadı'; end if;
  return jsonb_build_object('accepted',p_accept);
end $$;

create or replace function private.veyra_club_set_admin(p_club_id uuid,p_user_id uuid,p_make_admin boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.veyra_club_is_owner(p_club_id) then raise exception 'Yalnızca kulüp kurucusu yönetici atayabilir'; end if;
  if p_user_id=v_user then raise exception 'Kurucu kendi rolünü değiştiremez'; end if;
  update public.veyra_club_members
  set role=case when p_make_admin then 'admin' else 'member' end
  where club_id=p_club_id and user_id=p_user_id and status='active' and role in ('member','admin');
  if not found then raise exception 'Aktif kulüp üyesi bulunamadı'; end if;
  return jsonb_build_object('admin',p_make_admin);
end $$;

create or replace function private.veyra_club_leave(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and role='owner' and status='active') then
    raise exception 'Kulüp kurucusu ayrılamaz; önce kulübü kapatmalı';
  end if;
  delete from public.veyra_club_members where club_id=p_club_id and user_id=v_user;
  if not found then raise exception 'Bu kulüpte üyeliğin bulunamadı'; end if;
  return jsonb_build_object('left',true);
end $$;

create or replace function private.veyra_club_close(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.veyra_club_is_owner(p_club_id) then raise exception 'Kulübü yalnızca kurucusu kapatabilir'; end if;
  delete from public.veyra_clubs where id=p_club_id;
  if not found then raise exception 'Kulüp bulunamadı'; end if;
  return jsonb_build_object('closed',true);
end $$;

revoke all on function private.veyra_club_lock_user() from public, anon;
revoke all on function private.veyra_club_lock_club(uuid) from public, anon;
revoke all on function private.veyra_club_create(text,text,text) from public, anon;
revoke all on function private.veyra_club_join(uuid) from public, anon;
revoke all on function private.veyra_club_decide_member(uuid,uuid,boolean) from public, anon;
revoke all on function private.veyra_club_set_admin(uuid,uuid,boolean) from public, anon;
revoke all on function private.veyra_club_leave(uuid) from public, anon;
revoke all on function private.veyra_club_close(uuid) from public, anon;
grant execute on function private.veyra_club_lock_user() to authenticated;
grant execute on function private.veyra_club_lock_club(uuid) to authenticated;
grant execute on function private.veyra_club_create(text,text,text) to authenticated;
grant execute on function private.veyra_club_join(uuid) to authenticated;
grant execute on function private.veyra_club_decide_member(uuid,uuid,boolean) to authenticated;
grant execute on function private.veyra_club_set_admin(uuid,uuid,boolean) to authenticated;
grant execute on function private.veyra_club_leave(uuid) to authenticated;
grant execute on function private.veyra_club_close(uuid) to authenticated;

-- Reads are available to authenticated sessions; all writes go through the RPC layer.
revoke insert,update,delete on public.veyra_clubs from anon, authenticated;
revoke insert,update,delete on public.veyra_club_members from anon, authenticated;
grant select on public.veyra_clubs to authenticated;
grant select on public.veyra_club_members to authenticated;

drop policy if exists veyra_clubs_owner_insert on public.veyra_clubs;
drop policy if exists veyra_clubs_owner_delete on public.veyra_clubs;
drop policy if exists veyra_club_members_join on public.veyra_club_members;
drop policy if exists veyra_club_members_moderate on public.veyra_club_members;
drop policy if exists veyra_club_members_leave on public.veyra_club_members;

create or replace function public.veyra_club_create(p_name text,p_description text default '',p_join_mode text default 'open')
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_create(p_name,p_description,p_join_mode); end $$;
create or replace function public.veyra_club_join(p_club_id uuid)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_join(p_club_id); end $$;
create or replace function public.veyra_club_decide_member(p_club_id uuid,p_user_id uuid,p_accept boolean)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_decide_member(p_club_id,p_user_id,p_accept); end $$;
create or replace function public.veyra_club_set_admin(p_club_id uuid,p_user_id uuid,p_make_admin boolean)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_set_admin(p_club_id,p_user_id,p_make_admin); end $$;
create or replace function public.veyra_club_leave(p_club_id uuid)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_leave(p_club_id); end $$;
create or replace function public.veyra_club_close(p_club_id uuid)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$ begin return private.veyra_club_close(p_club_id); end $$;

revoke all on function public.veyra_club_create(text,text,text) from public, anon;
revoke all on function public.veyra_club_join(uuid) from public, anon;
revoke all on function public.veyra_club_decide_member(uuid,uuid,boolean) from public, anon;
revoke all on function public.veyra_club_set_admin(uuid,uuid,boolean) from public, anon;
revoke all on function public.veyra_club_leave(uuid) from public, anon;
revoke all on function public.veyra_club_close(uuid) from public, anon;
grant execute on function public.veyra_club_create(text,text,text) to authenticated;
grant execute on function public.veyra_club_join(uuid) to authenticated;
grant execute on function public.veyra_club_decide_member(uuid,uuid,boolean) to authenticated;
grant execute on function public.veyra_club_set_admin(uuid,uuid,boolean) to authenticated;
grant execute on function public.veyra_club_leave(uuid) to authenticated;
grant execute on function public.veyra_club_close(uuid) to authenticated;
