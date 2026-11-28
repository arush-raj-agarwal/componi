-- Componi MVP analytics · Supabase setup
-- Run once in Supabase → SQL Editor → New query → Run.
-- Creates one append-only `events` table, locks it down with Row Level
-- Security (the public anon key can INSERT only, never read/update/delete),
-- and adds analysis views. Safe to re-run.

create table if not exists public.events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),   -- server receive time
  client_ts    timestamptz,                          -- time on the phone
  device_id    uuid not null,                        -- random, anonymous, per browser
  session_id   uuid not null,                        -- random, per app visit
  name         text not null,                        -- e.g. brew_completed
  screen       text,                                 -- home | create | recipes | supplies
  app_version  text,
  props        jsonb not null default '{}'::jsonb,
  constraint events_name_format check (name ~ '^[a-z_]{2,40}$'),
  constraint events_props_size  check (pg_column_size(props) < 8000)
);

create index if not exists events_name_time_idx on public.events (name, created_at desc);
create index if not exists events_device_idx    on public.events (device_id, created_at);
create index if not exists events_session_idx   on public.events (session_id);

alter table public.events enable row level security;

drop policy if exists "anon can insert events" on public.events;
create policy "anon can insert events"
  on public.events for insert
  to anon, authenticated
  with check (true);
-- No SELECT/UPDATE/DELETE policy: only you (dashboard / service role) can read.

revoke all on public.events from anon, authenticated;
grant insert on public.events to anon, authenticated;

-- ------------------------------------------------------------------ views
-- Views run with the owner's rights, so keep them away from the public API.

create or replace view public.v_brews with (security_invoker = true) as
select
  e.created_at,
  e.device_id,
  e.session_id,
  e.name                                  as stage,     -- brew_requested / started / completed / stopped / undone / blocked
  e.props->>'source'                      as source,    -- preset_onetap, brew_again, create, voice, ...
  e.props->>'drink'                       as drink,
  e.props->>'size'                        as size,
  (e.props->>'strength')::int             as strength,
  e.props->>'pod'                         as pod,
  (e.props->>'total_ml')::int             as total_ml,
  (e.props->>'syrup_ml')::int             as syrup_ml,
  (e.props->>'flavour_count')::int        as flavour_count,
  e.props->'flavours'                     as flavours,
  e.props->>'recipe_name'                 as recipe_name,
  e.props->'reasons'                      as blocked_reasons
from public.events e
where e.name in ('brew_requested','brew_blocked','brew_undone','brew_started','brew_completed','brew_stopped');

create or replace view public.v_feedback with (security_invoker = true) as
select created_at, device_id,
       props->>'value'  as feedback,     -- right | sweet | notsweet | strong | weak
       props->>'via'    as via,          -- brew screen or voice
       props->>'drink'  as drink,
       (props->>'syrup_ml')::int  as syrup_ml,
       (props->>'strength')::int  as strength
from public.events where name = 'feedback_given';

create or replace view public.v_ai_decisions with (security_invoker = true) as
select created_at, device_id,
       props->>'decision' as decision,   -- accept | edit | discard
       props->>'feedback' as feedback,
       props->>'via'      as via,
       props->'changes'   as changes
from public.events where name = 'ai_adjust_decision';

create or replace view public.v_commerce with (security_invoker = true) as
select created_at, device_id, name as event,
       props->>'pod'                    as pod,
       (props->>'packs')::int           as packs,
       (props->>'price')::numeric       as price,
       (props->>'cadence_weeks')::int   as cadence_weeks,
       props->>'via'                    as via,
       (props->>'days_active')::int     as days_active
from public.events
where name in ('order_review_opened','order_placed','subscription_review_opened',
               'subscription_started','subscription_changed','subscription_cancel_opened','subscription_cancelled');

revoke all on public.v_brews, public.v_feedback, public.v_ai_decisions, public.v_commerce from anon, authenticated;
