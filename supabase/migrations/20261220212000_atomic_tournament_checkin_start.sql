create or replace function public.veyra_finalize_and_start_tournament_round(p_tournament_id uuid,p_host_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_checkin jsonb;
  v_started jsonb;
begin
  v_checkin:=public.veyra_finalize_tournament_checkin(p_tournament_id,p_host_id);
  v_started:=public.veyra_start_tournament_round(p_tournament_id,p_host_id);
  return v_started || jsonb_build_object('checkin',v_checkin);
end;
$$;
revoke all on function public.veyra_finalize_and_start_tournament_round(uuid,uuid) from public,anon,authenticated;
grant execute on function public.veyra_finalize_and_start_tournament_round(uuid,uuid) to service_role;