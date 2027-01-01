-- Scheduled WhatsApp/email follow-ups and push reminders.
create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  business_id uuid not null,
  channel text not null check (channel in ('whatsapp','email')),
  seq smallint not null check (seq between 1 and 3),
  due_at timestamptz,
  subject text,
  message text,
  sent_at timestamptz,
  reminded_60_at timestamptz,
  reminded_30_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, business_id)
    references public.businesses (workspace_id, id) on delete cascade
);
create index on public.follow_ups (due_at) where sent_at is null;

create function public.reset_reminders() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.due_at is distinct from old.due_at then
    new.reminded_60_at := null;
    new.reminded_30_at := null;
  end if;
  return new;
end $$;
create trigger reset_reminders before update on public.follow_ups
  for each row execute function public.reset_reminders();
create trigger touch before update on public.follow_ups
  for each row execute function public.touch_row();

alter table public.follow_ups enable row level security;
create policy member_all on public.follow_ups for all to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%'),
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy own_devices on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(workspace_id));

-- VAPID keys, created by the edge function. No policies: service role only.
create table public.push_config (
  id int primary key check (id = 1),
  public_key text not null,
  private_key text not null
);
alter table public.push_config enable row level security;

revoke all on public.follow_ups, public.push_subscriptions, public.push_config from anon;
revoke all on public.push_config from authenticated;
grant select, insert, update, delete on public.follow_ups, public.push_subscriptions to authenticated;
