# CinoFlow — Your Business Growth Workspace

Lead, client and follow-up workspace for Cinorium. Next.js + Supabase, installable PWA with offline support.
Independent from the cinorium.com website.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the Supabase URL and publishable key.
3. Run the files in `supabase/migrations/` in order on a new Supabase project.
4. Supabase → Authentication: add your user, then turn off public sign-ups.
5. `npm run dev`. The service worker (offline) only runs in a production build: `npm run build && npm start`.

## Follow-up reminders
Migrations 0004 and 0005 plus `supabase/functions/reminders` (web push, every minute via pg_cron).
0005 contains this project's URL and public anon key; edit both for another project.
Each device turns reminders on under Settings.

## How data works
Screens read and write IndexedDB. `lib/sync.ts` pushes queued changes and pulls the server copy.
Leads, activities and tasks carry a `version`; conflicting edits are shown in Settings and never discarded silently.
Each sync downloads all rows, which suits a small internal dataset. Change to incremental sync as data grows.

## Not built yet
File attachments, Google Places lookup, team accounts, billing.

`supabase/tests/` is for a throwaway local Postgres only.
