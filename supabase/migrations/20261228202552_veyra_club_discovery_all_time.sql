-- Public clubs remain discoverable regardless of age.
create or replace function public.veyra_club_snapshot()
returns jsonb language plpgsql stable security invoker
set search_path = public, private, pg_temp
as $$
declare v_user uuid := auth.uid(); v_clubs jsonb;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'description',c.description,'join_mode',c.join_mode,
    'created_at',c.created_at,'member_count',private.veyra_club_member_count(c.id),
    'my_status',mine.status,'my_role',mine.role
  ) order by (mine.status='active') desc,c.created_at desc),'[]'::jsonb)
  into v_clubs
  from public.veyra_clubs c
  left join public.veyra_club_members mine on mine.club_id=c.id and mine.user_id=v_user;
  return jsonb_build_object('clubs',v_clubs);
end $$;
