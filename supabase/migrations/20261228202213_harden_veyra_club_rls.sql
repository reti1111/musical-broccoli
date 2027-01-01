-- Move elevated lookup logic into a non-exposed schema and keep public RPCs invoker-safe.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.veyra_club_member_count(p_club_id uuid)
returns integer language sql stable security definer
set search_path = public, pg_temp
as $$ select count(*)::integer from public.veyra_club_members where club_id=p_club_id and status='active' $$;
create or replace function private.veyra_user_active_club_count()
returns integer language sql stable security definer
set search_path = public, pg_temp
as $$ select count(*)::integer from public.veyra_club_members where user_id=auth.uid() and status='active' $$;
create or replace function private.veyra_club_is_owner(p_club_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$ select exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=auth.uid() and role='owner' and status='active') $$;
create or replace function private.veyra_club_is_admin(p_club_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$ select exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=auth.uid() and role in ('owner','admin') and status='active') $$;
create or replace function private.veyra_club_can_read_members(p_club_id uuid,p_status text)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$ select exists(select 1 from public.veyra_club_members where club_id=p_club_id and user_id=auth.uid() and status='active' and (p_status='active' or role in ('owner','admin'))) $$;

revoke all on function private.veyra_club_member_count(uuid) from public, anon;
revoke all on function private.veyra_user_active_club_count() from public, anon;
revoke all on function private.veyra_club_is_owner(uuid) from public, anon;
revoke all on function private.veyra_club_is_admin(uuid) from public, anon;
revoke all on function private.veyra_club_can_read_members(uuid,text) from public, anon;
grant execute on function private.veyra_club_member_count(uuid) to authenticated;
grant execute on function private.veyra_user_active_club_count() to authenticated;
grant execute on function private.veyra_club_is_owner(uuid) to authenticated;
grant execute on function private.veyra_club_is_admin(uuid) to authenticated;
grant execute on function private.veyra_club_can_read_members(uuid,text) to authenticated;

grant select,insert,update,delete on public.veyra_clubs to authenticated;
grant select,insert,update,delete on public.veyra_club_members to authenticated;

drop policy if exists veyra_clubs_authenticated_read on public.veyra_clubs;
create policy veyra_clubs_authenticated_read on public.veyra_clubs for select to authenticated using (true);
drop policy if exists veyra_clubs_owner_insert on public.veyra_clubs;
create policy veyra_clubs_owner_insert on public.veyra_clubs for insert to authenticated with check (created_by=auth.uid());
drop policy if exists veyra_clubs_owner_delete on public.veyra_clubs;
create policy veyra_clubs_owner_delete on public.veyra_clubs for delete to authenticated using (created_by=auth.uid());

drop policy if exists veyra_club_members_read on public.veyra_club_members;
create policy veyra_club_members_read on public.veyra_club_members for select to authenticated
using (user_id=auth.uid() or private.veyra_club_can_read_members(club_id,status));
drop policy if exists veyra_club_members_join on public.veyra_club_members;
create policy veyra_club_members_join on public.veyra_club_members for insert to authenticated
with check (
  user_id=auth.uid() and (
    (role='owner' and status='active' and exists(select 1 from public.veyra_clubs c where c.id=club_id and c.created_by=auth.uid()))
    or (role='member' and exists(select 1 from public.veyra_clubs c where c.id=club_id and ((c.join_mode='open' and status='active') or (c.join_mode='approval' and status='pending'))))
  )
);
drop policy if exists veyra_club_members_moderate on public.veyra_club_members;
create policy veyra_club_members_moderate on public.veyra_club_members for update to authenticated
using (
  user_id<>auth.uid() and (
    private.veyra_club_is_owner(club_id)
    or (private.veyra_club_is_admin(club_id) and role='member')
  )
)
with check (
  user_id<>auth.uid() and (
    private.veyra_club_is_owner(club_id) and role in ('admin','member')
    or (private.veyra_club_is_admin(club_id) and role='member')
  )
);
drop policy if exists veyra_club_members_leave on public.veyra_club_members;
create policy veyra_club_members_leave on public.veyra_club_members for delete to authenticated
using (
  (user_id=auth.uid() and role<>'owner')
  or (private.veyra_club_is_owner(club_id) and user_id<>auth.uid())
);

alter function public.veyra_club_snapshot() security invoker;
alter function public.veyra_club_create(text,text,text) security invoker;
alter function public.veyra_club_join(uuid) security invoker;
alter function public.veyra_club_members(uuid) security invoker;
alter function public.veyra_club_decide_member(uuid,uuid,boolean) security invoker;
alter function public.veyra_club_leave(uuid) security invoker;
alter function public.veyra_club_set_admin(uuid,uuid,boolean) security invoker;
alter function public.veyra_club_close(uuid) security invoker;

create or replace function public.veyra_club_snapshot()
returns jsonb language plpgsql stable security invoker
set search_path = public, private, pg_temp
as $$
declare v_user uuid := auth.uid(); v_clubs jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'description',c.description,'join_mode',c.join_mode,'created_at',c.created_at,'member_count',private.veyra_club_member_count(c.id),'my_status',mine.status,'my_role',mine.role) order by (mine.status='active') desc,c.created_at desc),'[]'::jsonb)
  into v_clubs from public.veyra_clubs c
  left join public.veyra_club_members mine on mine.club_id=c.id and mine.user_id=v_user
  where mine.user_id is not null or c.created_at > now() - interval '365 days';
  return jsonb_build_object('clubs',v_clubs);
end $$;

create or replace function public.veyra_club_join(p_club_id uuid)
returns jsonb language plpgsql security invoker
set search_path = public, private, pg_temp
as $$
declare v_user uuid := auth.uid(); v_club public.veyra_clubs%rowtype; v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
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
