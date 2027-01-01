-- Tighten privileged helper search paths and serialize all membership-changing paths.
alter function private.veyra_club_member_count(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_user_active_club_count() set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_is_owner(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_is_admin(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_can_read_members(uuid,text) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_lock_user() set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_lock_club(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_create(text,text,text) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_join(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_decide_member(uuid,uuid,boolean) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_set_admin(uuid,uuid,boolean) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_leave(uuid) set search_path = pg_catalog, public, pg_temp;
alter function private.veyra_club_close(uuid) set search_path = pg_catalog, public, pg_temp;

-- Advisory lock helpers are implementation details, not callable endpoints.
revoke all on function private.veyra_club_lock_user() from public, anon, authenticated;
revoke all on function private.veyra_club_lock_club(uuid) from public, anon, authenticated;
revoke all on function private.veyra_user_active_club_count() from public, anon, authenticated;
revoke all on function private.veyra_club_is_owner(uuid) from public, anon, authenticated;
revoke all on function private.veyra_club_is_admin(uuid) from public, anon, authenticated;
grant execute on function private.veyra_club_member_count(uuid) to authenticated;
grant execute on function private.veyra_club_can_read_members(uuid,text) to authenticated;

create or replace function private.veyra_club_set_admin(p_club_id uuid,p_user_id uuid,p_make_admin boolean)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_club(p_club_id);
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
set search_path = pg_catalog, public, pg_temp
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_user();
  perform private.veyra_club_lock_club(p_club_id);
  if exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=v_user and role='owner' and status='active') then
    raise exception 'Kulüp kurucusu ayrılamaz; önce kulübü kapatmalı';
  end if;
  delete from public.veyra_club_members where club_id=p_club_id and user_id=v_user;
  if not found then raise exception 'Bu kulüpte üyeliğin bulunamadı'; end if;
  return jsonb_build_object('left',true);
end $$;

create or replace function private.veyra_club_close(p_club_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform private.veyra_club_lock_club(p_club_id);
  if not private.veyra_club_is_owner(p_club_id) then raise exception 'Kulübü yalnızca kurucusu kapatabilir'; end if;
  delete from public.veyra_clubs where id=p_club_id;
  if not found then raise exception 'Kulüp bulunamadı'; end if;
  return jsonb_build_object('closed',true);
end $$;

alter function public.veyra_club_snapshot() set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_create(text,text,text) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_join(uuid) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_decide_member(uuid,uuid,boolean) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_members(uuid) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_leave(uuid) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_set_admin(uuid,uuid,boolean) set search_path = pg_catalog, public, private, pg_temp;
alter function public.veyra_club_close(uuid) set search_path = pg_catalog, public, private, pg_temp;
