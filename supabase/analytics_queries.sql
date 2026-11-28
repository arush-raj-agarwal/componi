-- Componi MVP analytics · queries
-- Paste any block into Supabase → SQL Editor. Each answers one MVP question.
-- All data is simulated-product usage from demo/test sessions: treat results
-- as usability signals, not market evidence.

-- 1. Reach: devices, sessions and events per day ---------------------------
select date_trunc('day', created_at)::date as day,
       count(distinct device_id)  as devices,
       count(distinct session_id) as sessions,
       count(*)                   as events
from events group by 1 order by 1 desc;

-- 2. Brew funnel: requested → started → completed (+ where people drop) -----
select count(*) filter (where stage = 'brew_requested') as requested,
       count(*) filter (where stage = 'brew_blocked')   as blocked,
       count(*) filter (where stage = 'brew_undone')    as undone_in_3s,
       count(*) filter (where stage = 'brew_started')   as started,
       count(*) filter (where stage = 'brew_stopped')   as stopped_midway,
       count(*) filter (where stage = 'brew_completed') as completed,
       round(100.0 * count(*) filter (where stage = 'brew_completed')
             / nullif(count(*) filter (where stage = 'brew_requested'), 0), 1) as completion_pct
from v_brews;

-- 3. How people start a brew (one-tap preset vs quick sheet vs AI vs voice) --
select source,
       count(*) filter (where stage = 'brew_requested') as requested,
       count(*) filter (where stage = 'brew_completed') as completed,
       count(*) filter (where stage = 'brew_undone')    as undone
from v_brews group by source order by completed desc;

-- 4. One-tap undo rate (is the 3-second undo a safety net or a nuisance?) ---
select count(*) filter (where stage = 'brew_undone')::numeric
       / nullif(count(*) filter (where stage = 'brew_requested' and source = 'preset_onetap'), 0) as undo_rate
from v_brews;

-- 5. Most brewed drinks, sizes and strengths -------------------------------
select drink, size, strength, count(*) as cups, round(avg(syrup_ml), 1) as avg_syrup_ml
from v_brews where stage = 'brew_completed'
group by 1, 2, 3 order by cups desc limit 20;

-- 6. Flavour usage (mL per flavour across completed brews) -----------------
select f.key as flavour, count(*) as cups, sum(f.value::int) as total_ml, round(avg(f.value::int), 1) as avg_ml
from v_brews b, jsonb_each_text(b.flavours) f
where b.stage = 'brew_completed'
group by 1 order by total_ml desc;

-- 7. Why brews get blocked (missing flavour, low syrup, offline, no pods...) -
select r.reason, count(*) as times
from v_brews b, jsonb_array_elements_text(b.blocked_reasons) r(reason)
where b.stage = 'brew_blocked'
group by 1 order by times desc;

-- 8. Taste feedback distribution, by drink ---------------------------------
select drink, feedback, count(*) as n,
       round(100.0 * count(*) / sum(count(*)) over (partition by drink), 1) as pct_of_drink
from v_feedback group by 1, 2 order by 1, n desc;

-- 9. AI next-cup adjustment: do people trust it? ---------------------------
select feedback, decision, count(*) as n,
       round(100.0 * count(*) / sum(count(*)) over (partition by feedback), 1) as pct
from v_ai_decisions group by 1, 2 order by 1, n desc;

-- 10. Did the accepted change fix it? (feedback on the next cup of the same device)
with fb as (
  select device_id, created_at, feedback,
         lead(feedback) over (partition by device_id order by created_at) as next_feedback
  from v_feedback
)
select d.feedback as first_complaint, fb.next_feedback, count(*) as n
from v_ai_decisions d
join fb on fb.device_id = d.device_id and fb.feedback = d.feedback
       and fb.created_at between d.created_at - interval '5 minutes' and d.created_at
where d.decision = 'accept'
group by 1, 2 order by 1, n desc;

-- 11. AI recipe prompts: what people ask for and whether they use the result -
select props->>'prompt' as prompt, props->>'via' as via, props->'results' as suggestions,
       (props->>'blocked')::int as blocked_suggestions, created_at
from events where name = 'ai_recipe_prompt' order by created_at desc limit 50;

select count(*) filter (where name = 'ai_recipe_prompt') as prompts,
       count(*) filter (where name = 'ai_recipe_used')   as used,
       round(100.0 * count(*) filter (where name = 'ai_recipe_used')
             / nullif(count(*) filter (where name = 'ai_recipe_prompt'), 0), 1) as use_pct
from events;

-- 12. Voice: method and how often it is understood -------------------------
select props->>'method' as method, props->>'intent' as intent, count(*) as n
from events where name = 'voice_command' group by 1, 2 order by n desc;

select props->>'text' as unrecognised_command, count(*) as n
from events where name = 'voice_command' and props->>'intent' = 'unrecognised'
group by 1 order by n desc limit 30;

-- 13. Direct-to-consumer funnel: review → order, review → subscribe --------
select count(*) filter (where event = 'order_review_opened')        as order_reviews,
       count(*) filter (where event = 'order_placed')               as orders,
       count(*) filter (where event = 'subscription_review_opened') as sub_reviews,
       count(*) filter (where event = 'subscription_started')       as subscriptions,
       count(*) filter (where event = 'subscription_cancelled')     as cancellations,
       sum(price) filter (where event = 'order_placed')             as simulated_order_value
from v_commerce;

-- 14. Preferred subscription cadence and reorders by entry point -----------
select cadence_weeks, count(*) as starts from v_commerce
where event = 'subscription_started' group by 1 order by 1;

select coalesce(via, 'supplies') as via, count(*) as reviews from v_commerce
where event = 'order_review_opened' group by 1;

-- 15. Pod stock when people reorder (how low do they let it get?) ----------
select props->>'pod' as pod, round(avg((props->>'pods_before')::int), 1) as avg_pods_left_at_order, count(*) as orders
from events where name = 'order_placed' group by 1;

-- 16. Repeat use: completed brews per device and share of brew-again ------
select device_id,
       count(*) filter (where stage = 'brew_completed') as cups,
       count(*) filter (where stage = 'brew_completed' and source = 'brew_again') as brew_again_cups,
       min(created_at) as first_seen, max(created_at) as last_seen
from v_brews group by 1 order by cups desc;

-- 17. Returning devices (came back on a later day) -------------------------
select count(*) filter (where days > 1) as returning_devices, count(*) as all_devices
from (select device_id, count(distinct created_at::date) as days from events group by 1) d;

-- 18. Screen navigation and feature discovery ------------------------------
select props->>'screen' as screen, count(*) as views, count(distinct device_id) as devices
from events where name = 'screen_view' group by 1 order by views desc;

select name, count(*) as n, count(distinct device_id) as devices
from events
where name in ('onetap_toggled','quick_sheet_opened','quick_fine_tune','recipe_saved','recipes_tab_viewed',
               'cassette_changed','cassette_refitted','voice_opened','connect_started','connect_completed','water_refilled')
group by 1 order by n desc;

-- 19. Raw event stream for debugging ---------------------------------------
select created_at, name, screen, props from events order by created_at desc limit 100;
