-- Run after auth_stub.sql and the migration, on a throwaway database.
\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
set role authenticated;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into businesses (id, workspace_id, name, phone, website_url)
  select '11111111-1111-1111-1111-111111111111', workspace_id, '  Test   Shop ', '+92 300-1234567', 'https://www.Example.com/'
  from workspace_members;
do $$ begin
  assert (select count(*) from services) = 15, 'seeded services';
  assert (select phone_key = '3001234567' and website_key = 'example.com' and name_key = 'test shop' from businesses), 'duplicate keys';
end $$;
select convert_to_client('11111111-1111-1111-1111-111111111111');
select convert_to_client('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from clients) = 1, 'one client';
  assert (select count(*) from businesses) = 1, 'no duplicate business';
  assert (select count(*) from activities where type = 'status_change') = 1, 'status logged once';
  assert (select version from businesses) = 3, 'version bumps';
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ declare ws uuid; begin
  assert (select count(*) from businesses) = 0, 'B cannot read A';
  assert (select count(*) from activities) = 0, 'B cannot read A timeline';
  update businesses set name = 'hacked'; assert not found, 'B cannot update A';
  select workspace_id into ws from workspace_members;
  begin
    insert into activities (workspace_id, business_id, type, description)
      values (ws, '11111111-1111-1111-1111-111111111111', 'note', 'x');
    raise exception 'cross-workspace link allowed';
  exception when foreign_key_violation then null; end;
  begin
    perform convert_to_client('11111111-1111-1111-1111-111111111111');
    raise exception 'B converted A business';
  exception when raise_exception then
    if sqlerrm <> 'business not found' then raise; end if; end;
end $$;

reset role; set role anon;
do $$ begin
  begin perform count(*) from public.businesses; raise exception 'anon can read';
  exception when insufficient_privilege then null; end;
end $$;
\echo ALL TESTS PASSED
