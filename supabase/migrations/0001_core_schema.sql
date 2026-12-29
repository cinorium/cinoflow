-- CinoFlow core schema.
-- Rules used throughout:
--   * every record belongs to a workspace, and RLS checks membership
--   * child rows use composite foreign keys, so they cannot point across workspaces
--   * ids may be generated on the device (offline create); "version" detects edit conflicts

create type public.lead_status as enum (
  'new','not_contacted','contacted','interested','follow_up_required',
  'proposal_sent','negotiation','converted','not_interested','lost');
create type public.gbp_status as enum ('unknown','missing','existing','needs_improvement');
create type public.priority_level as enum ('low','medium','high');
create type public.activity_type as enum (
  'phone_call','whatsapp','visit','meeting','email','proposal_sent','follow_up','note','status_change');
create type public.task_status as enum ('open','done','cancelled');

-- Workspaces ---------------------------------------------------------------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'owner' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members m
                 where m.workspace_id = ws and m.user_id = auth.uid());
$$;

-- Lookups ------------------------------------------------------------------

create table public.markets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  city text,
  country text default 'Pakistan',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);

create table public.business_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, name)
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, name)
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  category_id uuid not null,
  name text not null check (btrim(name) <> ''),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, name),
  foreign key (workspace_id, category_id)
    references public.service_categories (workspace_id, id)
);

-- Businesses: ONE row per real business, whether lead or client -------------

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  category_id uuid,
  market_id uuid,
  description text,
  contact_person text,
  phone text,
  whatsapp text,
  email text,
  website_url text,
  gbp_url text,
  google_place_id text,
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  address text,
  city text,
  area text,
  postal_code text,
  business_type text,
  lead_source text,
  priority public.priority_level not null default 'medium',
  status public.lead_status not null default 'new',
  gbp_status public.gbp_status not null default 'unknown',
  gbp_issues text[] not null default '{}',
  -- null means "not checked yet", which is different from "no website"
  has_website boolean,
  online_presence text,
  notes text,
  next_follow_up_at timestamptz,
  archived_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- normalised values, used only to WARN about possible duplicates
  phone_key text generated always as
    (nullif(right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10), '')) stored,
  website_key text generated always as
    (nullif(regexp_replace(lower(btrim(coalesce(website_url,''))),
      '^(https?://)?(www\.)?|/+$', '', 'g'), '')) stored,
  name_key text generated always as
    (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) stored,
  unique (workspace_id, id),
  foreign key (workspace_id, category_id)
    references public.business_categories (workspace_id, id),
  foreign key (workspace_id, market_id)
    references public.markets (workspace_id, id)
);

create index on public.businesses (workspace_id, status) where archived_at is null;
create index on public.businesses (workspace_id, gbp_status) where archived_at is null;
create index on public.businesses (workspace_id, market_id);
create index on public.businesses (workspace_id, next_follow_up_at);
create index on public.businesses (workspace_id, phone_key);
create index on public.businesses (workspace_id, website_key);
create index on public.businesses (workspace_id, name_key);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, name)
);

create table public.business_tags (
  workspace_id uuid not null,
  business_id uuid not null,
  tag_id uuid not null,
  primary key (business_id, tag_id),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade,
  foreign key (workspace_id, tag_id)
    references public.tags (workspace_id, id) on delete cascade
);

create table public.business_services (
  workspace_id uuid not null,
  business_id uuid not null,
  service_id uuid not null,
  state text not null default 'interested'
    check (state in ('interested','active','completed')),
  renewal_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, service_id),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade,
  foreign key (workspace_id, service_id)
    references public.services (workspace_id, id)
);

-- Campaigns ----------------------------------------------------------------

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  market_id uuid not null,
  service_id uuid,
  name text not null check (btrim(name) <> ''),
  state text not null default 'active' check (state in ('planned','active','paused','completed')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, market_id) references public.markets (workspace_id, id),
  foreign key (workspace_id, service_id) references public.services (workspace_id, id)
);

create table public.campaign_businesses (
  workspace_id uuid not null,
  campaign_id uuid not null,
  business_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (campaign_id, business_id),
  foreign key (workspace_id, campaign_id)
    references public.campaigns (workspace_id, id) on delete cascade,
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade
);

-- Clients: extends a business, never copies it ------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_id uuid not null unique,
  is_active boolean not null default true,
  converted_at timestamptz not null default now(),
  opportunities text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade
);

-- Activities and tasks ------------------------------------------------------

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_id uuid not null,
  type public.activity_type not null,
  occurred_at timestamptz not null default now(),
  description text not null check (btrim(description) <> ''),
  notes text,
  next_follow_up_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade
);
create index on public.activities (business_id, occurred_at desc);
create index on public.activities (workspace_id, occurred_at desc);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  business_id uuid,   -- both null = internal task
  campaign_id uuid,
  title text not null check (btrim(title) <> ''),
  description text,
  notes text,
  due_at timestamptz,
  priority public.priority_level not null default 'medium',
  status public.task_status not null default 'open',
  completed_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (business_id is null or campaign_id is null),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade,
  foreign key (workspace_id, campaign_id)
    references public.campaigns (workspace_id, id) on delete cascade
);
create index on public.tasks (workspace_id, status, due_at);

-- Triggers ------------------------------------------------------------------

create function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create function public.bump_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['workspaces','markets','business_categories','service_categories',
    'services','businesses','business_services','campaigns','clients','activities','tasks']
  loop
    execute format('create trigger touch before update on public.%I
      for each row execute function public.touch_row()', t);
  end loop;
  foreach t in array array['businesses','activities','tasks']
  loop
    execute format('create trigger bump before update on public.%I
      for each row execute function public.bump_version()', t);
  end loop;
end $$;

-- every status change is written to the timeline
create function public.log_status_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.activities (workspace_id, business_id, type, description)
  values (new.workspace_id, new.id, 'status_change',
          'Status: ' || old.status || ' -> ' || new.status);
  return new;
end $$;

create trigger log_status after update of status on public.businesses
  for each row when (old.status is distinct from new.status)
  execute function public.log_status_change();

-- "Convert to Client": safe to call twice, runs under the caller's RLS
create function public.convert_to_client(p_business_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare ws uuid; cid uuid;
begin
  update public.businesses set status = 'converted'
   where id = p_business_id returning workspace_id into ws;
  if ws is null then raise exception 'business not found'; end if;
  insert into public.clients (workspace_id, business_id) values (ws, p_business_id)
    on conflict (business_id) do update set is_active = true
    returning id into cid;
  return cid;
end $$;

-- New user: own workspace plus the starting service list (editable later)
create function public.create_workspace_for(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ws uuid; dm uuid; wd uuid;
begin
  insert into public.workspaces (name) values ('Cinorium') returning id into ws;
  insert into public.workspace_members (workspace_id, user_id) values (ws, p_user);
  insert into public.service_categories (workspace_id, name)
    values (ws, 'Digital Marketing') returning id into dm;
  insert into public.service_categories (workspace_id, name)
    values (ws, 'Web Development') returning id into wd;
  insert into public.services (workspace_id, category_id, name)
    select ws, dm, unnest(array['Google Business Profile','SEO','Local SEO','Technical SEO',
      'AEO','Social Media Marketing','Google Ads','Meta Ads','Content Marketing','Website Audit']);
  insert into public.services (workspace_id, category_id, name)
    select ws, wd, unnest(array['Business Websites','E-commerce Websites','Landing Pages',
      'Web Applications','Website Maintenance']);
end $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.create_workspace_for(new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.create_workspace_for(uuid) from public, anon, authenticated;

-- users who already existed before this migration
select public.create_workspace_for(u.id) from auth.users u
 where not exists (select 1 from public.workspace_members m where m.user_id = u.id);

-- Row Level Security --------------------------------------------------------

alter table public.workspaces enable row level security;
create policy read_own on public.workspaces for select to authenticated
  using (public.is_member(id));
create policy rename_own on public.workspaces for update to authenticated
  using (public.is_member(id)) with check (public.is_member(id));

alter table public.workspace_members enable row level security;
create policy read_self on public.workspace_members for select to authenticated
  using (user_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['markets','business_categories','service_categories','services',
    'businesses','tags','business_tags','business_services','campaigns','campaign_businesses',
    'clients','activities','tasks']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy member_all on public.%I for all to authenticated
      using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, delete on public.workspaces from authenticated;
revoke insert, update, delete on public.workspace_members from authenticated;
