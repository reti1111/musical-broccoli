-- Runs only in the disposable PostgreSQL CI database.
-- Fixture starts with broad client grants to reproduce the current hosted defaults.
do $grant_check$
begin
  if exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid=d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) a
    where d.defaclrole='postgres'::regrole
      and d.defaclobjtype='r'
      and n.nspname='public'
      and a.grantee in ('anon'::regrole,'authenticated'::regrole)
  ) then
    raise exception 'future public tables still inherit broad client grants';
  end if;
  if has_table_privilege('anon','public.messages','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'anon still has privileges on messages';
  end if;
  if not has_table_privilege('authenticated','public.messages','SELECT') then
    raise exception 'authenticated must retain SELECT on messages';
  end if;
  if not has_table_privilege('authenticated','public.messages','INSERT') then
    raise exception 'authenticated must retain INSERT on messages';
  end if;
  if has_table_privilege('authenticated','public.messages','UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'authenticated has unnecessary write privileges on messages';
  end if;
  if has_table_privilege('anon','public.support_tickets','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'anon still has privileges on support_tickets';
  end if;
  if not has_table_privilege('authenticated','public.support_tickets','INSERT') then
    raise exception 'authenticated must retain INSERT on support_tickets';
  end if;
  if has_table_privilege('authenticated','public.support_tickets','SELECT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
    raise exception 'authenticated has unnecessary privileges on support_tickets';
  end if;
end $grant_check$;

insert into public.friendships(requester_id,addressee_id,status)
values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','accepted');

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
insert into public.messages(sender_id,recipient_id,body)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','CI private message');
do $$
begin
  if (select count(*) from public.messages) <> 1 then
    raise exception 'message sender must read the accepted-friend conversation';
  end if;
end $$;

select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);
do $$
begin
  if (select count(*) from public.messages) <> 0 then
    raise exception 'unrelated Guest must not read private messages';
  end if;
end $$;

select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
insert into public.support_tickets(user_id,category,subject,body)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bug','CI ticket','Permission regression test');
reset role;

-- Verify the ticket exists, using the database owner rather than a client role.
do $$
begin
  if (select count(*) from public.support_tickets where subject='CI ticket') <> 1 then
    raise exception 'authenticated user should be able to submit a support ticket';
  end if;
end $$;

set role anon;
do $$
begin
  begin
    perform 1 from public.messages;
    raise exception 'anon unexpectedly selected messages';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.support_tickets(user_id,category,subject,body)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bug','anon ticket','must fail');
    raise exception 'anon unexpectedly inserted a support ticket';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;

select 'Messages/support least-privilege grants: PASS' as result;
