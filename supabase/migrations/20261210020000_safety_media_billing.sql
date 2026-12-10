-- Talkiee: blocking, bans, report resolution, chat media storage, auto-renew.
-- Run AFTER 20261210010000_matching.sql.

-- ---------------------------------------------------------------------------
-- Blocks: "never match me with this person again". Keyed by user, so a new guest name doesn't help.
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker_id  uuid not null references auth.users (id) on delete cascade,
  blocked_id  uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;

-- Block the other member of a room you were in.
create function public.block_room_peer(p_room uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.blocks (blocker_id, blocked_id)
  select auth.uid(), case when r.user_a = auth.uid() then r.user_b else r.user_a end
  from public.rooms r
  where r.id = p_room and auth.uid() in (r.user_a, r.user_b)
  on conflict do nothing;
$$;

revoke execute on function public.block_room_peer(uuid) from public, anon;
grant execute on function public.block_room_peer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Bans: moderators insert rows here (Dashboard -> Table Editor or SQL). banned_until null = permanent.
-- ---------------------------------------------------------------------------
create table public.bans (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  reason        text,
  banned_until  timestamptz,
  created_at    timestamptz not null default now()
);

alter table public.bans enable row level security;
revoke all on public.bans from anon, authenticated;

create function public.is_banned(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bans b
    where b.user_id = uid and (b.banned_until is null or b.banned_until > now())
  );
$$;

revoke execute on function public.is_banned(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reports: resolve which real user was reported (stranger_id holds the room id for real chats).
-- ---------------------------------------------------------------------------
alter table public.reports add column reported_user_id uuid references auth.users (id) on delete set null;
alter table public.reports add column room_id uuid references public.rooms (id) on delete set null;
create index reports_reported_user_idx on public.reports (reported_user_id, created_at desc);

create function public.resolve_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r  public.rooms%rowtype;
begin
  new.reporter_id := me; -- never trust a client-supplied reporter
  new.reported_user_id := null;
  new.room_id := null;
  if me is not null and new.stranger_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select * into r from public.rooms where id = new.stranger_id::uuid and me in (user_a, user_b);
    if found then
      new.room_id := r.id;
      new.reported_user_id := case when r.user_a = me then r.user_b else r.user_a end;
    end if;
  end if;
  return new;
end;
$$;

create trigger reports_resolve
  before insert on public.reports
  for each row execute function public.resolve_report();

-- ---------------------------------------------------------------------------
-- find_match v2: refuse banned users and never pair people who blocked each other.
-- (Same signature as before; replaces it.)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Chat media (Premium photos & voice notes): private bucket, files under <room_id>/...
-- Only room members can read; only Premium room members can upload, while the room is active.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media', 'chat-media', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']
)
on conflict (id) do nothing;

create policy "Premium room members can upload chat media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and public.is_premium((select auth.uid()))
    and exists (
      select 1 from public.rooms r
      where r.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (r.user_a, r.user_b)
        and r.status = 'active'
    )
  );

create policy "Room members can view chat media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and exists (
      select 1 from public.rooms r
      where r.id::text = (storage.foldername(name))[1]
        and (select auth.uid()) in (r.user_a, r.user_b)
    )
  );

-- ---------------------------------------------------------------------------
-- Auto-renew toggle for the owner's current subscription.
-- When Cashfree is added, this must also cancel/resume the mandate at the gateway (Edge Function).
-- ---------------------------------------------------------------------------
create function public.set_auto_renew(p_on boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.subscriptions
  set auto_renew = p_on, status = case when p_on then 'active' else 'cancelled' end
  where user_id = auth.uid() and renews_at > now() and status in ('active', 'cancelled');
$$;

revoke execute on function public.set_auto_renew(boolean) from public, anon;
grant execute on function public.set_auto_renew(boolean) to authenticated;
