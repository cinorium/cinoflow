-- Supabase only: call the reminders function every minute when something is due.
-- The key below is the public anon key, not a secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('followup-reminders', '* * * * *', $job$
  select net.http_post(
    url := 'https://kndkxmlbmxrbvwqwsmzb.supabase.co/functions/v1/reminders',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtuZGt4bWxibXhyYnZ3cXdzbXpiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1NDY1NzgsImV4cCI6MjExNDEyMjU3OH0.4St_9bY7v0XuzJYGvt6sCiIBi-i-tsN20cAAGcXG29c"}'::jsonb,
    body := '{}'::jsonb
  )
  where exists (
    select 1 from public.follow_ups f
     where f.sent_at is null and f.due_at > now() - interval '15 minutes' and f.due_at <= now() + interval '60 minutes'
       and (f.reminded_30_at is null and (f.reminded_60_at is null or f.due_at <= now() + interval '30 minutes'))
  );
$job$);
