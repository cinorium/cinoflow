-- Client projects, proposals and payments; saved filter views; scoring settings.
create table public.client_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_id uuid not null,
  kind text not null check (kind in ('project','proposal','payment')),
  title text not null check (btrim(title) <> ''),
  status text,
  amount numeric(12,2) check (amount >= 0),
  record_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade
);

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (btrim(name) <> ''),
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workspaces add column settings jsonb not null default '{}'::jsonb;

do $$
declare t text;
begin
  foreach t in array array['client_records','saved_views'] loop
    execute format('create trigger touch before update on public.%I
      for each row execute function public.touch_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy member_all on public.%I for all to authenticated
      using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
