-- Talkiee: safety & operations.
--   * admin_actions: audit log of everything an admin does (and of automatic suspensions)
--   * auto-suspend: people reported by several different users in 24h are suspended until reviewed
--   * skip cooldown: find_match refuses people starting dozens of chats a minute (bots / spam)
--   * cleanup_stale(): closes abandoned rooms & queue rows, prunes old logs (pg_cron, every 10 min)
--   * client_errors: crash / failed-call reports from the app, readable by admins
--   * admin_saved_replies: canned support replies
--   * admin_live(), admin_insights(), admin_end_room(), admin_audit(): admin portal data
-- Run AFTER 20261211010000_public_activity.sql.

-- ---------------------------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------------------------
create table public.admin_actions (
  id           bigint generated always as identity primary key,
  admin_id     uuid references auth.users (id) on delete set null, -- null = done automatically by the system
  action       text not null,
  target_user  uuid references auth.users (id) on delete set null,
  target       text,
  details      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);

create index admin_actions_created_idx on public.admin_actions (created_at desc);
create index admin_actions_target_idx on public.admin_actions (target_user, created_at desc);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;
grant select on public.admin_actions to authenticated;
create policy "Admins read the audit log" on public.admin_actions for select to authenticated using ((select public.is_admin()));

create function public.log_admin(p_action text, p_target_user uuid default null, p_target text default null, p_details jsonb default '{}')
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_actions (admin_id, action, target_user, target, details)
  values (case when public.is_admin() then auth.uid() end, p_action, p_target_user, p_target, coalesce(p_details, '{}'));
$$;

revoke execute on function public.log_admin(text, uuid, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Bans: remember whether a ban was automatic (needs review) or by an admin.
-- ---------------------------------------------------------------------------------------------
alter table public.bans add column source text not null default 'admin' check (source in ('admin', 'auto'));

-- ---------------------------------------------------------------------------------------------
-- Admin functions, now with audit logging (same signatures and behaviour as before).
-- ---------------------------------------------------------------------------------------------
create or replace function public.admin_reply_ticket(p_ticket uuid, p_body text, p_status text default 'answered')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket text;
begin
  perform public.assert_admin();
  if p_status not in ('open', 'answered', 'resolved', 'closed') then
    raise exception 'invalid status';
  end if;
  select ticket into v_ticket from public.support_tickets where id = p_ticket;
  if v_ticket is null then
    raise exception 'ticket not found';
  end if;
  insert into public.support_messages (ticket_id, sender, author_id, body)
  values (p_ticket, 'admin', auth.uid(), trim(p_body));
  update public.support_tickets
  set status = p_status, updated_at = now(), last_admin_at = now()
  where id = p_ticket;
  perform public.log_admin('ticket_reply', (select user_id from public.support_tickets where id = p_ticket), v_ticket, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.admin_set_ticket(p_ticket uuid, p_status text, p_priority text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.support_tickets%rowtype;
begin
  perform public.assert_admin();
  if p_status not in ('open', 'answered', 'resolved', 'closed') or coalesce(p_priority, 'normal') not in ('normal', 'high') then
    raise exception 'invalid value';
  end if;
  update public.support_tickets
  set status = p_status, priority = coalesce(p_priority, priority), updated_at = now()
  where id = p_ticket
  returning * into t;
  if found then
    perform public.log_admin('ticket_update', t.user_id, t.ticket, jsonb_build_object('status', t.status, 'priority', t.priority));
  end if;
end;
$$;

create or replace function public.admin_set_report_status(p_report uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reports%rowtype;
begin
  perform public.assert_admin();
  if p_status not in ('open', 'reviewing', 'actioned', 'dismissed') then
    raise exception 'invalid status';
  end if;
  update public.reports set status = p_status where id = p_report returning * into r;
  if found then
    perform public.log_admin('report_status', r.reported_user_id, r.ticket, jsonb_build_object('status', p_status));
  end if;
end;
$$;

create or replace function public.admin_ban_user(p_user uuid, p_reason text, p_days integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_user = auth.uid() or exists (select 1 from public.admins where user_id = p_user) then
    raise exception 'cannot ban an admin';
  end if;
  insert into public.bans (user_id, reason, banned_until, source)
  values (p_user, nullif(trim(p_reason), ''), case when p_days is null then null else now() + make_interval(days => p_days) end, 'admin')
  on conflict (user_id) do update set reason = excluded.reason, banned_until = excluded.banned_until, source = 'admin', created_at = now();
  delete from public.match_queue where user_id = p_user;
  update public.rooms set status = 'ended', ended_at = now(), ended_by = auth.uid()
  where status = 'active' and p_user in (user_a, user_b);
  perform public.log_admin('ban', p_user, null, jsonb_build_object('reason', nullif(trim(p_reason), ''), 'days', p_days));
end;
$$;

create or replace function public.admin_unban_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  delete from public.bans where user_id = p_user;
  if found then
    perform public.log_admin('unban', p_user);
  end if;
end;
$$;

create or replace function public.admin_grant_premium(p_user uuid, p_plan text, p_days integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
begin
  perform public.assert_admin();
  if p_plan not in ('weekly', 'monthly', 'yearly') or p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'invalid value';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'user not found';
  end if;
  select greatest(now(), coalesce(max(s.renews_at), now())) into v_start
  from public.subscriptions s
  where s.user_id = p_user and s.status in ('active', 'cancelled') and s.renews_at > now();

  insert into public.subscriptions (user_id, plan_id, status, started_at, renews_at, auto_renew, method)
  values (p_user, p_plan, 'active', v_start, v_start + make_interval(days => p_days), false, 'admin');
  perform public.log_admin('premium_grant', p_user, null, jsonb_build_object('plan', p_plan, 'days', p_days));
end;
$$;

create or replace function public.admin_revoke_premium(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.subscriptions set status = 'expired'
  where user_id = p_user and status in ('active', 'cancelled') and renews_at > now();
  perform public.log_admin('premium_revoke', p_user);
end;
$$;

create or replace function public.admin_update_plan(p_plan text, p_price integer, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old public.plans%rowtype;
begin
  perform public.assert_admin();
  if p_price is null or p_price < 1 or p_price > 100000 then
    raise exception 'invalid price';
  end if;
  select * into old from public.plans where id = p_plan;
  update public.plans set price_inr = p_price, active = coalesce(p_active, active) where id = p_plan;
  if old.id is not null then
    perform public.log_admin('plan_update', null, p_plan, jsonb_build_object(
      'price_from', old.price_inr, 'price_to', p_price, 'active_from', old.active, 'active_to', coalesce(p_active, old.active)));
  end if;
end;
$$;

-- End a live chat (e.g. something bad seen in the live view).
create function public.admin_end_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.rooms set status = 'ended', ended_at = now(), ended_by = auth.uid()
  where id = p_room and status = 'active';
  if found then
    perform public.log_admin('room_end', null, p_room::text);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Auto-suspend: 3 different people report the same user within 24h (2 for nudity / underage).
-- A 7-day suspension marked source = 'auto' so admins can review it (confirm or lift).
-- ---------------------------------------------------------------------------------------------
create function public.auto_suspend_on_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reporters integer;
  v_severe    integer;
begin
  if new.reported_user_id is null or new.reporter_id is null then
    return new;
  end if;
  if exists (select 1 from public.admins where user_id = new.reported_user_id) or public.is_banned(new.reported_user_id) then
    return new;
  end if;

  select count(distinct reporter_id),
         count(distinct reporter_id) filter (where reason in ('nudity', 'underage'))
  into v_reporters, v_severe
  from public.reports
  where reported_user_id = new.reported_user_id
    and reporter_id is not null
    and created_at > now() - interval '24 hours';

  if v_reporters >= 3 or v_severe >= 2 then
    insert into public.bans (user_id, reason, banned_until, source)
    values (new.reported_user_id,
            format('Automatic suspension: reported by %s people in 24 hours. Waiting for review.', v_reporters),
            now() + interval '7 days', 'auto')
    on conflict (user_id) do update
      set reason = excluded.reason, banned_until = excluded.banned_until, source = 'auto', created_at = now();
    delete from public.match_queue where user_id = new.reported_user_id;
    update public.rooms set status = 'ended', ended_at = now()
    where status = 'active' and new.reported_user_id in (user_a, user_b);
    insert into public.admin_actions (admin_id, action, target_user, details)
    values (null, 'auto_suspend', new.reported_user_id, jsonb_build_object('reporters', v_reporters, 'severe', v_severe, 'days', 7));
  end if;
  return new;
end;
$$;

create trigger reports_auto_suspend
  after insert on public.reports
  for each row execute function public.auto_suspend_on_report();

-- ---------------------------------------------------------------------------------------------
-- find_match v3: v2 + skip cooldown (more than 12 new chats in a minute = slow down).
-- ---------------------------------------------------------------------------------------------
create or replace function public.find_match(
  p_ticket          text,
  p_mode            text,
  p_handle          text,
  p_interests       text[] default '{}',
  p_want_gender     text default 'everyone',
  p_want_nearby     boolean default false,
  p_want_languages  text[] default '{}',
  p_blocked         text[] default '{}'
)
returns table (
  room_id       uuid,
  is_initiator  boolean,
  handle        text,
  gender        text,
  state         text,
  city          text,
  languages     text[],
  interests     text[]
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  me          uuid := auth.uid();
  my_premium  boolean;
  my_profile  public.profiles%rowtype;
  v_handle    text := left(regexp_replace(coalesce(p_handle, ''), '[^A-Za-z0-9_]', '', 'g'), 24);
  v_interests text[] := coalesce(p_interests[1:10], '{}');
  v_blocked   text[] := coalesce(p_blocked[1:500], '{}');
  v_room      uuid;
  q           public.match_queue%rowtype;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  if public.is_banned(me) then
    delete from public.match_queue where user_id = me;
    raise exception 'banned' using errcode = 'P0001', hint = 'talkiee_banned';
  end if;
  if p_mode not in ('text', 'voice', 'video') then
    raise exception 'invalid mode';
  end if;
  if p_ticket is null or char_length(p_ticket) > 64 then
    raise exception 'invalid ticket';
  end if;
  if v_handle = '' then
    v_handle := 'stranger';
  end if;

  perform pg_advisory_xact_lock(hashtext('talkiee_match_' || p_mode));

  select r.id into v_room
  from public.rooms r
  where r.ticket_a = p_ticket and r.user_a = me and r.status = 'active'
  limit 1;

  if v_room is null then
    -- Skip cooldown: people (or bots) starting chats non-stop wait a minute.
    if (select count(*) from public.rooms r
        where r.created_at > now() - interval '1 minute' and (r.user_a = me or r.user_b = me)) >= 12 then
      delete from public.match_queue where user_id = me;
      raise exception 'slow down' using errcode = 'P0001', hint = 'talkiee_slow_down';
    end if;

    my_premium := public.is_premium(me);
    select * into my_profile from public.profiles where id = me;

    delete from public.match_queue where heartbeat_at < now() - interval '2 minutes';

    select * into q
    from public.match_queue m
    where m.mode = p_mode
      and m.user_id <> me
      and m.heartbeat_at > now() - interval '20 seconds'
      and not (m.handle = any (v_blocked))
      and not (v_handle = any (m.blocked))
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = me and b.blocked_id = m.user_id)
           or (b.blocker_id = m.user_id and b.blocked_id = me)
      )
      and (not my_premium or coalesce(p_want_gender, 'everyone') = 'everyone' or m.gender = p_want_gender)
      and (not my_premium or not coalesce(p_want_nearby, false) or m.state = my_profile.state)
      and (not m.premium or coalesce(m.want_gender, 'everyone') = 'everyone' or m.gender = my_profile.gender)
      and (not m.premium or not m.want_nearby or m.state = my_profile.state)
    order by
      m.premium desc,
      (my_premium and m.languages && coalesce(p_want_languages, '{}')) desc,
      (my_premium and m.interests && v_interests) desc,
      m.created_at
    limit 1;

    if q.user_id is null then
      insert into public.match_queue as mq (
        user_id, ticket, mode, handle, premium, gender, state, languages, interests,
        want_gender, want_nearby, want_languages, blocked
      )
      values (
        me, p_ticket, p_mode, v_handle, my_premium, my_profile.gender, my_profile.state,
        coalesce(my_profile.languages, '{}'), v_interests,
        case when my_premium then p_want_gender end,
        my_premium and coalesce(p_want_nearby, false),
        case when my_premium then coalesce(p_want_languages[1:12], '{}') else '{}' end,
        v_blocked
      )
      on conflict (user_id) do update set
        ticket = excluded.ticket, mode = excluded.mode, handle = excluded.handle,
        premium = excluded.premium, gender = excluded.gender, state = excluded.state,
        languages = excluded.languages, interests = excluded.interests,
        want_gender = excluded.want_gender, want_nearby = excluded.want_nearby,
        want_languages = excluded.want_languages, blocked = excluded.blocked,
        heartbeat_at = now(),
        created_at = case when mq.ticket = excluded.ticket then mq.created_at else now() end;
      return;
    end if;

    delete from public.match_queue where user_id in (q.user_id, me);
    insert into public.rooms (mode, user_a, ticket_a, handle_a, interests_a, user_b, ticket_b, handle_b, interests_b)
    values (p_mode, q.user_id, q.ticket, q.handle, q.interests, me, p_ticket, v_handle, v_interests)
    returning id into v_room;
  end if;

  my_premium := coalesce(my_premium, public.is_premium(me));
  return query
    select
      r.id,
      r.user_b = me,
      case when r.user_a = me then r.handle_b else r.handle_a end,
      case when my_premium then p.gender end,
      case when my_premium then p.state end,
      case when my_premium then p.city end,
      case when my_premium then coalesce(p.languages, '{}') else '{}'::text[] end,
      case when r.user_a = me then r.interests_b else r.interests_a end
    from public.rooms r
    left join public.profiles p on p.id = case when r.user_a = me then r.user_b else r.user_a end
    where r.id = v_room;
end;
$$;

create index if not exists rooms_created_idx on public.rooms (created_at desc);

-- ---------------------------------------------------------------------------------------------
-- App error reports (instead of a third-party crash tool). Anyone can send, capped per user.
-- ---------------------------------------------------------------------------------------------
create table public.client_errors (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users (id) on delete set null,
  kind        text not null check (char_length(kind) <= 40),
  message     text not null check (char_length(message) <= 500),
  detail      jsonb not null default '{}',
  url         text check (char_length(url) <= 300),
  user_agent  text check (char_length(user_agent) <= 300),
  created_at  timestamptz not null default now()
);

create index client_errors_created_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
grant select on public.client_errors to authenticated;
create policy "Admins read app errors" on public.client_errors for select to authenticated using ((select public.is_admin()));

create function public.log_client_error(p_kind text, p_message text, p_detail jsonb default '{}', p_url text default null, p_user_agent text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  -- 30 an hour per user; 300 a minute in total for visitors without a session.
  if me is not null then
    if (select count(*) from public.client_errors where user_id = me and created_at > now() - interval '1 hour') >= 30 then
      return;
    end if;
  elsif (select count(*) from public.client_errors where user_id is null and created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  insert into public.client_errors (user_id, kind, message, detail, url, user_agent)
  values (
    me,
    left(coalesce(nullif(trim(p_kind), ''), 'error'), 40),
    left(coalesce(nullif(trim(p_message), ''), '(no message)'), 500),
    case when octet_length(coalesce(p_detail, '{}')::text) <= 4000 then coalesce(p_detail, '{}') else jsonb_build_object('truncated', true) end,
    left(p_url, 300),
    left(p_user_agent, 300)
  );
end;
$$;

revoke execute on function public.log_client_error(text, text, jsonb, text, text) from public;
grant execute on function public.log_client_error(text, text, jsonb, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Saved replies for support.
-- ---------------------------------------------------------------------------------------------
create table public.admin_saved_replies (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null check (char_length(body) between 1 and 4000),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.admin_saved_replies enable row level security;
revoke all on public.admin_saved_replies from anon, authenticated;
grant select, insert, update, delete on public.admin_saved_replies to authenticated;
create policy "Admins manage saved replies" on public.admin_saved_replies for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

insert into public.admin_saved_replies (title, body, created_by) values
  ('Thanks, looking into it', 'Thanks for writing to us. We are looking into this and will get back to you here soon.', null),
  ('Payment: Premium activated', 'We checked your payment and Premium is now active on your account. Please refresh the app. Thanks for supporting Talkiee!', null),
  ('Payment: refund started', 'We have started a refund for this payment. It usually reaches your account in 5–7 working days, depending on your bank.', null),
  ('Ban appeal: lifted', 'We reviewed your account and lifted the restriction. Please follow the community guidelines so it doesn’t happen again.', null),
  ('Ban appeal: upheld', 'We reviewed your account. The restriction stays in place because the reports were confirmed. Thank you for understanding.', null),
  ('Report: action taken', 'Thanks for reporting. We reviewed it and took action against that account. Reports like yours keep Talkiee safe.', null),
  ('Camera / mic help', 'Please allow camera and microphone for talkiee in your browser: tap the lock icon next to the address, choose Site settings, set Camera and Microphone to Allow, then reload the page.', null);

-- ---------------------------------------------------------------------------------------------
-- Housekeeping (pg_cron, every 10 minutes).
-- ---------------------------------------------------------------------------------------------
create function public.cleanup_stale()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Rooms left open (closed tab, lost network): nobody chats for 3 hours straight.
  update public.rooms set status = 'ended', ended_at = now()
  where status = 'active' and created_at < now() - interval '3 hours';
  delete from public.match_queue where heartbeat_at < now() - interval '2 minutes';
  delete from public.client_errors where created_at < now() - interval '60 days';
end;
$$;

revoke execute on function public.cleanup_stale() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('talkiee-cleanup', '*/10 * * * *', 'select public.cleanup_stale()');

-- ---------------------------------------------------------------------------------------------
-- Admin portal data
-- ---------------------------------------------------------------------------------------------

-- What is happening right now: people per mode, the queue, live rooms.
create function public.admin_live()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'modes', (
      select jsonb_object_agg(m, jsonb_build_object(
        'chatting', (select count(*) * 2 from public.rooms r where r.status = 'active' and r.mode = m and r.created_at > now() - interval '30 minutes'),
        'waiting', (select count(*) from public.match_queue q where q.mode = m and q.heartbeat_at > now() - interval '20 seconds')))
      from unnest(array['text', 'voice', 'video']) m),
    'rooms', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.mode, r.handle_a, r.handle_b, r.user_a, r.user_b, r.created_at,
               (select count(*) from public.reports rp where rp.room_id = r.id) as reports
        from public.rooms r
        where r.status = 'active' and r.created_at > now() - interval '30 minutes'
        order by r.created_at desc
        limit 100) x), '[]'),
    'queue', coalesce((
      select jsonb_agg(x order by x.created_at) from (
        select q.user_id, q.mode, q.handle, q.premium, q.created_at
        from public.match_queue q
        where q.heartbeat_at > now() - interval '20 seconds'
        order by q.created_at
        limit 100) x), '[]'),
    'auto_suspended', (select count(*) from public.bans b where b.source = 'auto' and (b.banned_until is null or b.banned_until > now())),
    'errors_1h', (select count(*) from public.client_errors e where e.created_at > now() - interval '1 hour')
  );
end;
$$;

-- Funnel, revenue by plan, chats by mode and by hour (IST), over the last p_days days.
create function public.admin_insights(p_days integer default 30)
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
    'funnel', jsonb_build_object(
      'visitors', (select count(*) from auth.users u where u.created_at >= v_from),
      'chatted', (select count(distinct x.u) from (
          select r.user_a as u from public.rooms r where r.created_at >= v_from
          union all select r.user_b from public.rooms r where r.created_at >= v_from) x),
      'registered', (select count(*) from auth.users u where u.created_at >= v_from and not coalesce(u.is_anonymous, false)),
      'checkout', (select count(distinct o.user_id) from public.orders o where o.created_at >= v_from),
      'paid', (select count(distinct p.user_id) from public.payments p where p.status = 'success' and p.created_at >= v_from)),
    'revenue_by_plan', coalesce((
      select jsonb_object_agg(x.plan_id, jsonb_build_object('amount', x.amount, 'count', x.n))
      from (select p.plan_id, sum(p.amount_inr) as amount, count(*) as n
            from public.payments p where p.status = 'success' and p.created_at >= v_from group by p.plan_id) x), '{}'),
    'chats_by_mode', coalesce((
      select jsonb_object_agg(x.mode, x.n)
      from (select r.mode, count(*) as n from public.rooms r where r.created_at >= v_from group by r.mode) x), '{}'),
    'chats_by_hour', (
      select jsonb_agg(coalesce(c.n, 0) order by h)
      from generate_series(0, 23) h
      left join (
        select extract(hour from r.created_at at time zone 'Asia/Kolkata')::int as hr, count(*) as n
        from public.rooms r where r.created_at >= v_from group by 1) c on c.hr = h),
    'reports_by_reason', coalesce((
      select jsonb_object_agg(x.reason, x.n)
      from (select rp.reason, count(*) as n from public.reports rp where rp.created_at >= v_from group by rp.reason) x), '{}')
  );
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['admin_end_room(uuid)', 'admin_live()', 'admin_insights(integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
