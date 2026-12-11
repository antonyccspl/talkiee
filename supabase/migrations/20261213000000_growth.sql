-- Growth: where visitors come from, invite-a-friend rewards, and "Talkiee Hour" reminders.
--
-- 1. visits / user_sources: the first campaign link (utm_*, ?ref=) a browser arrived with, and
--    every Talkiee user (guest or signed in) that browser became. Lets the admin see which ads
--    bring people who actually chat and pay.
-- 2. ref_codes / referrals: each signed-in user gets an invite code. When a friend who arrived with
--    it has their first real chat (2+ minutes, with someone other than the inviter), the inviter
--    gets 1 day of Premium (max 10 a month) and the friend gets 1 day once they are signed in.
-- 3. push_subscriptions: browsers that asked to be reminded at 9 pm ("Talkiee Hour"). A daily
--    pg_cron job calls the send-reminders Edge Function, which needs the Vault secret
--    'reminder_cron_secret' (same value as the function's CRON_SECRET) to run.

-- ---------------------------------------------------------------------------
-- 1. Attribution
-- ---------------------------------------------------------------------------
create table public.visits (
  visitor_id    text primary key check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  source        text,
  medium        text,
  campaign      text,
  content       text,
  referrer      text,
  landing_path  text,
  ref_code      text,
  created_at    timestamptz not null default now()
);

create index visits_created_idx on public.visits (created_at);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;

create table public.user_sources (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  visitor_id  text not null references public.visits (visitor_id) on delete cascade,
  created_at  timestamptz not null default now()
);

create index user_sources_visitor_idx on public.user_sources (visitor_id);
alter table public.user_sources enable row level security;
revoke all on public.user_sources from anon, authenticated;

-- Cleans a short label from a URL parameter: lowercase, safe characters, max 60.
create function public.clean_tag(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(regexp_replace(lower(trim(coalesce(p, ''))), '[^a-z0-9._ -]', '', 'g'), 60), '');
$$;

-- Called once per browser on its first visit (no session needed). Keeps the first touch only.
create function public.record_visit(
  p_visitor   text,
  p_source    text default null,
  p_medium    text default null,
  p_campaign  text default null,
  p_content   text default null,
  p_referrer  text default null,
  p_path      text default null,
  p_ref       text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_visitor is null or p_visitor !~ '^[A-Za-z0-9_-]{8,64}$' then
    return;
  end if;
  -- Flood guard: the table only needs real first visits.
  if (select count(*) from public.visits v where v.created_at > now() - interval '1 minute') >= 600 then
    return;
  end if;
  insert into public.visits (visitor_id, source, medium, campaign, content, referrer, landing_path, ref_code)
  values (
    p_visitor,
    public.clean_tag(p_source),
    public.clean_tag(p_medium),
    public.clean_tag(p_campaign),
    public.clean_tag(p_content),
    nullif(left(lower(regexp_replace(coalesce(p_referrer, ''), '^https?://(www\.)?([^/?#]+).*$', '\2')), 100), ''),
    nullif(left(coalesce(p_path, ''), 200), ''),
    nullif(upper(left(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9]', '', 'g'), 12)), '')
  )
  on conflict (visitor_id) do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Referrals
-- ---------------------------------------------------------------------------
create table public.ref_codes (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  code        text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  created_at  timestamptz not null default now()
);

alter table public.ref_codes enable row level security;
revoke all on public.ref_codes from anon, authenticated;

-- One referral per browser that arrived with a valid invite link.
create table public.referrals (
  visitor_id          text primary key references public.visits (visitor_id) on delete cascade,
  referrer            uuid not null references auth.users (id) on delete cascade,
  code                text not null,
  referred_user       uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  qualified_at        timestamptz,          -- the friend's first real chat
  rewarded            boolean not null default false, -- inviter got the day (false = monthly cap hit)
  friend_rewarded_at  timestamptz
);

create index referrals_referrer_idx on public.referrals (referrer, qualified_at);
alter table public.referrals enable row level security;
revoke all on public.referrals from anon, authenticated;

-- Adds days of Premium after any Premium the user already has. Server-side only.
create function public.grant_bonus_premium(p_user uuid, p_days integer, p_method text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
begin
  select greatest(now(), coalesce(max(s.renews_at), now())) into v_start
  from public.subscriptions s
  where s.user_id = p_user and s.status in ('active', 'cancelled') and s.renews_at > now();

  insert into public.subscriptions (user_id, plan_id, status, started_at, renews_at, auto_renew, method)
  values (p_user, 'weekly', 'active', v_start, v_start + make_interval(days => p_days), false, p_method);
end;
$$;

revoke execute on function public.grant_bonus_premium(uuid, integer, text) from public, anon, authenticated;

-- Links the caller (guest or signed in) to their browser's first visit, and starts a referral when
-- that visit came from someone's invite link. Safe to call on every sign-in.
create function public.record_attribution(p_visitor text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_visit     public.visits%rowtype;
  v_referrer  uuid;
  v_ref       public.referrals%rowtype;
  v_anon      boolean;
begin
  if v_uid is null or p_visitor is null then
    return;
  end if;
  select * into v_visit from public.visits where visitor_id = p_visitor;
  if not found then
    return;
  end if;

  insert into public.user_sources (user_id, visitor_id) values (v_uid, p_visitor)
  on conflict (user_id) do nothing;

  select coalesce(u.is_anonymous, false) into v_anon from auth.users u where u.id = v_uid;

  if v_visit.ref_code is not null then
    select rc.user_id into v_referrer from public.ref_codes rc where rc.code = v_visit.ref_code;
    -- Not yourself, and only people who are new to Talkiee (account made after the visit).
    if v_referrer is not null and v_referrer <> v_uid
       and not exists (select 1 from public.user_sources us where us.visitor_id = p_visitor and us.user_id = v_referrer)
       and (select u.created_at from auth.users u where u.id = v_uid) >= v_visit.created_at - interval '5 minutes' then
      insert into public.referrals (visitor_id, referrer, code, referred_user)
      values (p_visitor, v_referrer, v_visit.ref_code, v_uid)
      on conflict (visitor_id) do update
        set referred_user = coalesce(public.referrals.referred_user, excluded.referred_user);
    end if;
  end if;

  -- The friend's own day: given once they are signed in (guests have nowhere to keep Premium).
  select * into v_ref from public.referrals r where r.visitor_id = p_visitor for update;
  if found and v_ref.qualified_at is not null and v_ref.friend_rewarded_at is null and not v_anon
     and v_ref.referrer <> v_uid then
    perform public.grant_bonus_premium(v_uid, 1, 'referral');
    update public.referrals set friend_rewarded_at = now(), referred_user = v_uid where visitor_id = p_visitor;
  end if;
end;
$$;

-- The caller's invite code (made on first use) and how many friends joined. Signed-in users only.
create function public.my_referral()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_code  text;
  i       integer := 0;
begin
  if v_uid is null or coalesce((select u.is_anonymous from auth.users u where u.id = v_uid), true) then
    raise exception 'sign in required' using hint = 'talkiee_sign_in';
  end if;
  select code into v_code from public.ref_codes where user_id = v_uid;
  while v_code is null and i < 8 loop
    i := i + 1;
    begin
      insert into public.ref_codes (user_id, code)
      values (v_uid, upper(substr(md5(gen_random_uuid()::text), 1, 7)))
      returning code into v_code;
    exception when unique_violation then
      select code into v_code from public.ref_codes where user_id = v_uid;
    end;
  end loop;

  return jsonb_build_object(
    'code', v_code,
    'joined', (select count(*) from public.referrals r where r.referrer = v_uid),
    'qualified', (select count(*) from public.referrals r where r.referrer = v_uid and r.qualified_at is not null),
    'days_earned', (select count(*) from public.referrals r where r.referrer = v_uid and r.rewarded),
    'this_month', (select count(*) from public.referrals r where r.referrer = v_uid and r.rewarded
                   and r.qualified_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
    'monthly_cap', 10
  );
end;
$$;

-- When a chat ends after 2+ minutes, a referred friend in it has had their first real chat.
create function public.reward_referral_on_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member  uuid;
  v_other   uuid;
  v_ref     public.referrals%rowtype;
  v_month   integer;
  v_anon    boolean;
begin
  if new.status <> 'ended' or old.status = 'ended' or new.ended_at is null
     or new.ended_at - new.created_at < interval '2 minutes' then
    return new;
  end if;

  foreach v_member in array array[new.user_a, new.user_b] loop
    v_other := case when v_member = new.user_a then new.user_b else new.user_a end;

    select r.* into v_ref
    from public.referrals r
    join public.user_sources us on us.visitor_id = r.visitor_id
    where us.user_id = v_member and r.qualified_at is null
    limit 1
    for update of r;
    continue when not found;
    -- Chatting with the inviter doesn't count.
    continue when v_other = v_ref.referrer
      or exists (select 1 from public.user_sources us where us.visitor_id = v_ref.visitor_id and us.user_id = v_other);

    select count(*) into v_month from public.referrals r
    where r.referrer = v_ref.referrer and r.rewarded
      and r.qualified_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';

    update public.referrals
    set qualified_at = now(), rewarded = v_month < 10
    where visitor_id = v_ref.visitor_id;

    if v_month < 10 then
      perform public.grant_bonus_premium(v_ref.referrer, 1, 'referral');
      insert into public.admin_actions (admin_id, action, target_user, target, details)
      values (null, 'referral_reward', v_ref.referrer, v_ref.visitor_id, jsonb_build_object('friend', v_member, 'days', 1));
    end if;

    select coalesce(u.is_anonymous, false) into v_anon from auth.users u where u.id = v_member;
    if not v_anon then
      perform public.grant_bonus_premium(v_member, 1, 'referral');
      update public.referrals set friend_rewarded_at = now() where visitor_id = v_ref.visitor_id;
    end if;
  end loop;
  return new;
end;
$$;

create trigger rooms_reward_referral
  after update of status on public.rooms
  for each row execute function public.reward_referral_on_chat();

-- ---------------------------------------------------------------------------
-- 3. Reminders (Web Push)
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  endpoint    text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh      text not null check (length(p256dh) <= 200),
  auth        text not null check (length(auth) <= 100),
  user_id     uuid references auth.users (id) on delete set null,
  topic       text not null default 'talkiee_hour' check (topic in ('talkiee_hour')),
  created_at  timestamptz not null default now(),
  last_sent_at timestamptz,
  failures    integer not null default 0
);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'session required';
  end if;
  if (select count(*) from public.push_subscriptions s where s.user_id = auth.uid()) >= 5
     and not exists (select 1 from public.push_subscriptions s where s.endpoint = p_endpoint) then
    raise exception 'too many devices';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, user_id)
  values (p_endpoint, p_p256dh, p_auth, auth.uid())
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id, failures = 0;
end;
$$;

-- Anyone holding the endpoint (only that browser knows it) can turn its reminders off.
create function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- Daily at 21:00 IST (15:30 UTC): ask the Edge Function to send the Talkiee Hour reminder.
create extension if not exists pg_net with schema extensions;

create function public.trigger_talkiee_hour()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'reminder_cron_secret';
  if v_secret is null then
    return; -- reminders not configured yet
  end if;
  perform net.http_post(
    url := 'https://xeneekyqxgmazzoxakqb.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('topic', 'talkiee_hour'),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke execute on function public.trigger_talkiee_hour() from public, anon, authenticated;

select cron.schedule('talkiee-hour', '30 15 * * *', 'select public.trigger_talkiee_hour()');

-- ---------------------------------------------------------------------------
-- Admin: where users come from
-- ---------------------------------------------------------------------------
create function public.admin_sources(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 365);
  v_from timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') - make_interval(days => v_days - 1);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'days', v_days,
    'sources', coalesce((
      select jsonb_agg(x order by x.visitors desc)
      from (
        select t.source, t.campaign, count(*) as visitors,
          count(*) filter (where t.chatted) as chatted,
          count(*) filter (where t.registered) as registered,
          count(*) filter (where t.revenue > 0) as paid,
          sum(t.revenue)::bigint as revenue
        from (
          select
            coalesce(v.source, case when v.ref_code is not null then 'invite' when v.referrer is not null then v.referrer else 'direct' end) as source,
            coalesce(v.campaign, '') as campaign,
            exists (select 1 from public.user_sources us join public.rooms r on us.user_id in (r.user_a, r.user_b)
                    where us.visitor_id = v.visitor_id) as chatted,
            exists (select 1 from public.user_sources us join auth.users u on u.id = us.user_id
                    where us.visitor_id = v.visitor_id and not coalesce(u.is_anonymous, false)) as registered,
            coalesce((select sum(p.amount_inr) from public.user_sources us join public.payments p on p.user_id = us.user_id
                      where us.visitor_id = v.visitor_id and p.status = 'success'), 0) as revenue
          from public.visits v
          where v.created_at >= v_from
        ) t
        group by t.source, t.campaign
        order by count(*) desc
        limit 50
      ) x), '[]'),
    'referrals', jsonb_build_object(
      'joined', (select count(*) from public.referrals r where r.created_at >= v_from),
      'qualified', (select count(*) from public.referrals r where r.qualified_at >= v_from),
      'rewarded_days', (select count(*) from public.referrals r where r.rewarded and r.qualified_at >= v_from)),
    'reminders', jsonb_build_object(
      'subscribed', (select count(*) from public.push_subscriptions),
      'last_sent', (select max(last_sent_at) from public.push_subscriptions))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.clean_tag(text) from public, anon, authenticated;
revoke execute on function public.record_visit(text, text, text, text, text, text, text, text) from public;
grant execute on function public.record_visit(text, text, text, text, text, text, text, text) to anon, authenticated;
revoke execute on function public.delete_push_subscription(text) from public;
grant execute on function public.delete_push_subscription(text) to anon, authenticated;

do $$
declare
  f text;
begin
  foreach f in array array['record_attribution(text)', 'my_referral()', 'save_push_subscription(text, text, text)', 'admin_sources(integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

revoke execute on function public.reward_referral_on_chat() from public, anon, authenticated;
