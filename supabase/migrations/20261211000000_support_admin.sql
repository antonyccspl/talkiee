-- Support tickets (replaces the support@/safety@/privacy@ emails) and the Talkiee admin portal.
--
-- Admins are rows in public.admins. Everything an admin can see or change goes through RLS policies
-- that call public.is_admin(), or through security-definer admin_* functions that check it first.
-- The admin portal only ever uses the publishable key: no secret key leaves the server.

-- ---------------------------------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------------------------------
create table public.admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Raises unless the caller is an admin. Used at the top of every admin_* function.
create function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.assert_admin() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Support tickets
-- ---------------------------------------------------------------------------------------------
-- status: open = waiting for the Talkiee team, answered = team replied (waiting for the user),
--         resolved = done (the user can still reply, which reopens it), closed = locked.
create table public.support_tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket          text not null unique check (ticket ~ '^SR-[0-9]{6}$'),
  user_id         uuid references auth.users (id) on delete set null,
  guest_handle    text check (char_length(guest_handle) <= 64),
  category        text not null check (category in ('account', 'billing', 'safety', 'privacy', 'bug', 'other')),
  subject         text not null check (char_length(subject) between 3 and 120),
  contact         text check (char_length(contact) <= 200),
  status          text not null default 'open' check (status in ('open', 'answered', 'resolved', 'closed')),
  priority        text not null default 'normal' check (priority in ('normal', 'high')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  last_admin_at   timestamptz,
  user_seen_at    timestamptz not null default now()
);

create index support_tickets_user_idx on public.support_tickets (user_id, updated_at desc);
create index support_tickets_status_idx on public.support_tickets (status, updated_at desc);

create table public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets (id) on delete cascade,
  sender      text not null check (sender in ('user', 'admin')),
  author_id   uuid references auth.users (id) on delete set null,
  body        text not null check (char_length(body) between 1 and 4000),
  created_at  timestamptz not null default now()
);

create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;

create policy "Users read their own tickets, admins read all"
  on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Users read their own ticket messages, admins read all"
  on public.support_messages for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid()))
  );

-- Writes only through the functions below.
revoke insert, update, delete on public.support_tickets, public.support_messages from anon, authenticated;

create function public.create_support_ticket(
  p_category  text,
  p_subject   text,
  p_message   text,
  p_contact   text default null,
  p_handle    text default null
)
returns table (id uuid, ticket text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  me        uuid := auth.uid();
  v_ticket  text;
  v_id      uuid;
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  if (select count(*) from public.support_tickets t where t.user_id = me and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many requests' using hint = 'talkiee_rate_limited';
  end if;

  loop
    v_ticket := 'SR-' || lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from public.support_tickets t where t.ticket = v_ticket);
  end loop;

  insert into public.support_tickets (ticket, user_id, guest_handle, category, subject, contact, priority)
  values (
    v_ticket, me, nullif(left(trim(coalesce(p_handle, '')), 64), ''), p_category, trim(p_subject),
    nullif(left(trim(coalesce(p_contact, '')), 200), ''),
    case when p_category in ('safety', 'privacy') then 'high' else 'normal' end
  )
  returning support_tickets.id into v_id;

  insert into public.support_messages (ticket_id, sender, author_id, body)
  values (v_id, 'user', me, trim(p_message));

  return query select v_id, v_ticket;
end;
$$;

-- A user replies on their own ticket. Reopens it unless it is closed.
create function public.reply_support_ticket(p_ticket uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid := auth.uid();
  t   public.support_tickets%rowtype;
begin
  select * into t from public.support_tickets where id = p_ticket and user_id = me for update;
  if not found then
    raise exception 'ticket not found';
  end if;
  if t.status = 'closed' then
    raise exception 'ticket closed' using hint = 'talkiee_ticket_closed';
  end if;
  if (select count(*) from public.support_messages m where m.author_id = me and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too many requests' using hint = 'talkiee_rate_limited';
  end if;

  insert into public.support_messages (ticket_id, sender, author_id, body)
  values (t.id, 'user', me, trim(p_body));

  update public.support_tickets
  set status = 'open', updated_at = now(), user_seen_at = now()
  where id = t.id;
end;
$$;

create function public.mark_support_ticket_seen(p_ticket uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.support_tickets set user_seen_at = now()
  where id = p_ticket and user_id = auth.uid();
$$;

revoke execute on function public.create_support_ticket(text, text, text, text, text) from public, anon;
revoke execute on function public.reply_support_ticket(uuid, text) from public, anon;
revoke execute on function public.mark_support_ticket_seen(uuid) from public, anon;
grant execute on function public.create_support_ticket(text, text, text, text, text) to authenticated;
grant execute on function public.reply_support_ticket(uuid, text) to authenticated;
grant execute on function public.mark_support_ticket_seen(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Admin read access to the existing tables (normal users keep exactly the access they had).
-- ---------------------------------------------------------------------------------------------
grant select on public.reports, public.feedback, public.match_queue, public.blocks, public.bans to authenticated;

create policy "Admins read all profiles" on public.profiles for select to authenticated using ((select public.is_admin()));
create policy "Admins read all subscriptions" on public.subscriptions for select to authenticated using ((select public.is_admin()));
create policy "Admins read all payments" on public.payments for select to authenticated using ((select public.is_admin()));
create policy "Admins read all orders" on public.orders for select to authenticated using ((select public.is_admin()));
create policy "Admins read all rooms" on public.rooms for select to authenticated using ((select public.is_admin()));
create policy "Admins read reports" on public.reports for select to authenticated using ((select public.is_admin()));
create policy "Admins read feedback" on public.feedback for select to authenticated using ((select public.is_admin()));
create policy "Admins read the match queue" on public.match_queue for select to authenticated using ((select public.is_admin()));
create policy "Admins read blocks" on public.blocks for select to authenticated using ((select public.is_admin()));
create policy "Admins read bans" on public.bans for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------------------------
-- Admin functions
-- ---------------------------------------------------------------------------------------------
create function public.admin_reply_ticket(p_ticket uuid, p_body text, p_status text default 'answered')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_status not in ('open', 'answered', 'resolved', 'closed') then
    raise exception 'invalid status';
  end if;
  if not exists (select 1 from public.support_tickets where id = p_ticket) then
    raise exception 'ticket not found';
  end if;
  insert into public.support_messages (ticket_id, sender, author_id, body)
  values (p_ticket, 'admin', auth.uid(), trim(p_body));
  update public.support_tickets
  set status = p_status, updated_at = now(), last_admin_at = now()
  where id = p_ticket;
end;
$$;

create function public.admin_set_ticket(p_ticket uuid, p_status text, p_priority text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_status not in ('open', 'answered', 'resolved', 'closed') or coalesce(p_priority, 'normal') not in ('normal', 'high') then
    raise exception 'invalid value';
  end if;
  update public.support_tickets
  set status = p_status, priority = coalesce(p_priority, priority), updated_at = now()
  where id = p_ticket;
end;
$$;

create function public.admin_set_report_status(p_report uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_status not in ('open', 'reviewing', 'actioned', 'dismissed') then
    raise exception 'invalid status';
  end if;
  update public.reports set status = p_status where id = p_report;
end;
$$;

-- p_days null = permanent ban.
create function public.admin_ban_user(p_user uuid, p_reason text, p_days integer default null)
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
  insert into public.bans (user_id, reason, banned_until)
  values (p_user, nullif(trim(p_reason), ''), case when p_days is null then null else now() + make_interval(days => p_days) end)
  on conflict (user_id) do update set reason = excluded.reason, banned_until = excluded.banned_until, created_at = now();
  delete from public.match_queue where user_id = p_user;
  update public.rooms set status = 'ended', ended_at = now(), ended_by = auth.uid()
  where status = 'active' and p_user in (user_a, user_b);
end;
$$;

create function public.admin_unban_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  delete from public.bans where user_id = p_user;
end;
$$;

-- Gives free Premium, stacked after any Premium the user already has.
create function public.admin_grant_premium(p_user uuid, p_plan text, p_days integer)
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
end;
$$;

create function public.admin_revoke_premium(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  update public.subscriptions set status = 'expired'
  where user_id = p_user and status in ('active', 'cancelled') and renews_at > now();
end;
$$;

create function public.admin_update_plan(p_plan text, p_price integer, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if p_price is null or p_price < 1 or p_price > 100000 then
    raise exception 'invalid price';
  end if;
  update public.plans set price_inr = p_price, active = coalesce(p_active, active) where id = p_plan;
end;
$$;

-- Users list with auth details (auth.users isn't reachable through the API).
-- p_filter: all | registered | guests | premium | banned
create function public.admin_users(p_search text default '', p_filter text default 'all', p_limit integer default 50, p_offset integer default 0)
returns table (
  id               uuid,
  phone            text,
  email            text,
  is_anonymous     boolean,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  display_name     text,
  gender           text,
  state            text,
  city             text,
  premium_until    timestamptz,
  banned           boolean,
  reports_against  bigint,
  total_count      bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  q text := lower(trim(coalesce(p_search, '')));
begin
  perform public.assert_admin();
  return query
  with base as (
    select
      u.id, coalesce(p.phone, nullif(u.phone, '')) as phone, u.email::text as email,
      coalesce(u.is_anonymous, false) as is_anonymous, u.created_at, u.last_sign_in_at,
      p.display_name, p.gender, p.state, p.city,
      (select max(s.renews_at) from public.subscriptions s
        where s.user_id = u.id and s.status in ('active', 'cancelled') and s.renews_at > now()) as premium_until,
      public.is_banned(u.id) as banned,
      (select count(*) from public.reports r where r.reported_user_id = u.id) as reports_against
    from auth.users u
    left join public.profiles p on p.id = u.id
    where q = ''
       or u.id::text = q
       or coalesce(p.phone, u.phone, '') ilike '%' || q || '%'
       or coalesce(u.email, '') ilike '%' || q || '%'
       or coalesce(p.display_name, '') ilike '%' || q || '%'
  ), filtered as (
    select * from base b
    where case p_filter
      when 'registered' then not b.is_anonymous
      when 'guests' then b.is_anonymous
      when 'premium' then b.premium_until is not null
      when 'banned' then b.banned
      else true
    end
  )
  select f.*, count(*) over () as total_count
  from filtered f
  order by f.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end;
$$;

create function public.admin_user_detail(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  perform public.assert_admin();
  select jsonb_build_object(
    'user', (select jsonb_build_object(
        'id', u.id, 'phone', u.phone, 'email', u.email, 'is_anonymous', coalesce(u.is_anonymous, false),
        'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'is_admin', exists (select 1 from public.admins a where a.user_id = u.id))
      from auth.users u where u.id = p_user),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = p_user),
    'ban', (select to_jsonb(b) from public.bans b where b.user_id = p_user),
    'banned', public.is_banned(p_user),
    'premium', public.is_premium(p_user),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from public.subscriptions s where s.user_id = p_user), '[]'),
    'payments', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from public.payments x where x.user_id = p_user), '[]'),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from public.orders o where o.user_id = p_user), '[]'),
    'reports_against', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.reports r where r.reported_user_id = p_user), '[]'),
    'reports_made', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.reports r where r.reporter_id = p_user), '[]'),
    'tickets', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from public.support_tickets t where t.user_id = p_user), '[]'),
    'chats', jsonb_build_object(
      'total', (select count(*) from public.rooms r where p_user in (r.user_a, r.user_b)),
      'text', (select count(*) from public.rooms r where p_user in (r.user_a, r.user_b) and r.mode = 'text'),
      'voice', (select count(*) from public.rooms r where p_user in (r.user_a, r.user_b) and r.mode = 'voice'),
      'video', (select count(*) from public.rooms r where p_user in (r.user_a, r.user_b) and r.mode = 'video'),
      'last_at', (select max(r.created_at) from public.rooms r where p_user in (r.user_a, r.user_b))),
    'blocked_by_count', (select count(*) from public.blocks b where b.blocked_id = p_user),
    'blocks_count', (select count(*) from public.blocks b where b.blocker_id = p_user)
  ) into result;
  return result;
end;
$$;

-- Dashboard numbers. Days are counted in India time.
create function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  result jsonb;
begin
  perform public.assert_admin();
  select jsonb_build_object(
    'users', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'registered', (select count(*) from auth.users where not coalesce(is_anonymous, false)),
      'guests', (select count(*) from auth.users where coalesce(is_anonymous, false)),
      'new_today', (select count(*) from auth.users where created_at >= today),
      'new_7d', (select count(*) from auth.users where created_at >= today - interval '6 days'),
      'active_today', (select count(distinct x.u) from (
          select user_a as u from public.rooms where created_at >= today
          union all select user_b from public.rooms where created_at >= today) x)),
    'premium', jsonb_build_object(
      'active', (select count(distinct user_id) from public.subscriptions where status in ('active', 'cancelled') and renews_at > now())),
    'revenue', jsonb_build_object(
      'total', (select coalesce(sum(amount_inr), 0) from public.payments where status = 'success'),
      'today', (select coalesce(sum(amount_inr), 0) from public.payments where status = 'success' and created_at >= today),
      'last_30d', (select coalesce(sum(amount_inr), 0) from public.payments where status = 'success' and created_at >= today - interval '29 days'),
      'payments', (select count(*) from public.payments where status = 'success')),
    'orders', jsonb_build_object(
      'paid', (select count(*) from public.orders where status = 'paid'),
      'unpaid', (select count(*) from public.orders where status <> 'paid')),
    'chats', jsonb_build_object(
      'today', (select count(*) from public.rooms where created_at >= today),
      'text_today', (select count(*) from public.rooms where created_at >= today and mode = 'text'),
      'voice_today', (select count(*) from public.rooms where created_at >= today and mode = 'voice'),
      'video_today', (select count(*) from public.rooms where created_at >= today and mode = 'video'),
      'total', (select count(*) from public.rooms),
      'live', (select count(*) from public.rooms where status = 'active' and created_at > now() - interval '1 hour'),
      'searching', (select count(*) from public.match_queue where heartbeat_at > now() - interval '20 seconds')),
    'moderation', jsonb_build_object(
      'reports_open', (select count(*) from public.reports where status in ('open', 'reviewing')),
      'reports_today', (select count(*) from public.reports where created_at >= today),
      'bans_active', (select count(*) from public.bans where banned_until is null or banned_until > now())),
    'support', jsonb_build_object(
      'open', (select count(*) from public.support_tickets where status = 'open'),
      'high_open', (select count(*) from public.support_tickets where status = 'open' and priority = 'high'),
      'answered', (select count(*) from public.support_tickets where status = 'answered'),
      'feedback_7d', (select count(*) from public.feedback where created_at >= today - interval '6 days')),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', to_char(d at time zone 'Asia/Kolkata', 'YYYY-MM-DD'),
        'signups', (select count(*) from auth.users u where u.created_at >= d and u.created_at < d + interval '1 day' and not coalesce(u.is_anonymous, false)),
        'guests', (select count(*) from auth.users u where u.created_at >= d and u.created_at < d + interval '1 day' and coalesce(u.is_anonymous, false)),
        'chats', (select count(*) from public.rooms r where r.created_at >= d and r.created_at < d + interval '1 day'),
        'revenue', (select coalesce(sum(p.amount_inr), 0) from public.payments p where p.status = 'success' and p.created_at >= d and p.created_at < d + interval '1 day')
      ) order by d)
      from generate_series(today - interval '29 days', today, interval '1 day') d)
  ) into result;
  return result;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_reply_ticket(uuid, text, text)',
    'admin_set_ticket(uuid, text, text)',
    'admin_set_report_status(uuid, text)',
    'admin_ban_user(uuid, text, integer)',
    'admin_unban_user(uuid)',
    'admin_grant_premium(uuid, text, integer)',
    'admin_revoke_premium(uuid)',
    'admin_update_plan(text, integer, boolean)',
    'admin_users(text, text, integer, integer)',
    'admin_user_detail(uuid)',
    'admin_stats()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
