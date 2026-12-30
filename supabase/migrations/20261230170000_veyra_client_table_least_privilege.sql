-- Restrict client roles to the operations used by the Veyra UI.
-- Messages are read and sent by authenticated (including Supabase Guest) users.
-- Support tickets are submitted but not directly listed/edited by the client.
revoke all privileges on table public.messages from anon, authenticated;
grant select, insert on table public.messages to authenticated;

revoke all privileges on table public.support_tickets from anon, authenticated;
grant insert on table public.support_tickets to authenticated;
