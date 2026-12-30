-- Restrict client roles to the operations used by the Veyra UI.
-- Messages are read and sent by authenticated (including Supabase Guest) users.
-- Prevent future public tables created by the app migration owner from
-- inheriting broad client grants. Existing objects still need explicit grants.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

-- Support tickets are submitted but not directly listed/edited by the client.
revoke all privileges on table public.messages from anon, authenticated;
grant select, insert on table public.messages to authenticated;

revoke all privileges on table public.support_tickets from anon, authenticated;
grant insert on table public.support_tickets to authenticated;

-- Public profiles are readable, but only their owner can update them.
revoke all privileges on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated;
grant update on table public.profiles to authenticated;
