-- Talkiee: matchmaking, rooms and realtime room channels.
-- Run AFTER 20261210000000_init.sql.
--
-- Flow:
--   1. Every chatter has a Supabase session (guests use anonymous sign-in), so auth.uid() is set.
--   2. The client polls find_match() every ~2s with a per-search ticket. The function either pairs
--      the caller with a waiting row (creating a `rooms` row) or (re)queues the caller.
--      A waiting user learns it was matched on its next poll (lookup by ticket).
--   3. Both clients join the private Realtime channel `room:<id>` (messages, typing, WebRTC
--      signalling, presence). Only the two members may join; see the realtime.messages policies.
--   4. Premium is decided here with is_premium(), never by a flag the client sends.

-- ---------------------------------------------------------------------------
-- Queue: only touched through the security-definer functions below.
-- ---------------------------------------------------------------------------
create table public.match_queue (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  ticket          text not null check (char_length(ticket) <= 64),
  mode            text not null check (mode in ('text', 'voice', 'video')),
  handle          text not null,
  premium         boolean not null default false,
  gender          text,
  state           text,
  languages       text[] not null default '{}',
  interests       text[] not null default '{}',
  want_gender     text,
  want_nearby     boolean not null default false,
  want_languages  text[] not null default '{}',
  blocked         text[] not null default '{}',
  created_at      timestamptz not null default now(),
  heartbeat_at    timestamptz not null default now()
);

create index match_queue_mode_idx on public.match_queue (mode, premium desc, created_at);
alter table public.match_queue enable row level security;
-- No policies: clients can't read or write the queue directly.
revoke all on public.match_queue from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rooms: one per match. user_a waited in the queue, user_b found them.
-- ---------------------------------------------------------------------------
create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  mode         text not null check (mode in ('text', 'voice', 'video')),
  user_a       uuid not null references auth.users (id) on delete cascade,
  user_b       uuid not null references auth.users (id) on delete cascade,
  ticket_a     text not null,
  ticket_b     text not null,
  handle_a     text not null,
  handle_b     text not null,
  interests_a  text[] not null default '{}',
  interests_b  text[] not null default '{}',
  status       text not null default 'active' check (status in ('active', 'ended')),
  created_at   timestamptz not null default now(),
  ended_at     timestamptz,
  ended_by     uuid
);

create index rooms_ticket_a_idx on public.rooms (ticket_a);
create index rooms_user_a_idx on public.rooms (user_a);
create index rooms_user_b_idx on public.rooms (user_b);
alter table public.rooms enable row level security;

create policy "Members can read their rooms"
  on public.rooms for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

revoke insert, update, delete on public.rooms from anon, authenticated;

-- Reports filed from a real chat put the room id in reports.stranger_id; moderators resolve the
-- reported user through rooms.user_a / user_b.

-- ---------------------------------------------------------------------------
-- find_match: pair the caller or (re)queue them. Returns one row when matched, none otherwise.
-- ---------------------------------------------------------------------------
create function public.find_match(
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
  if p_mode not in ('text', 'voice', 'video') then
    raise exception 'invalid mode';
  end if;
  if p_ticket is null or char_length(p_ticket) > 64 then
    raise exception 'invalid ticket';
  end if;
  if v_handle = '' then
    v_handle := 'stranger';
  end if;

  -- Serialise matching per mode. Simple and race-free; fine until very high traffic.
  perform pg_advisory_xact_lock(hashtext('talkiee_match_' || p_mode));

  -- Was I already matched by someone else while waiting with this ticket?
  select r.id into v_room
  from public.rooms r
  where r.ticket_a = p_ticket and r.user_a = me and r.status = 'active'
  limit 1;

  if v_room is null then
    my_premium := public.is_premium(me);
    select * into my_profile from public.profiles where id = me;

    -- Drop long-dead queue rows.
    delete from public.match_queue where heartbeat_at < now() - interval '2 minutes';

    select * into q
    from public.match_queue m
    where m.mode = p_mode
      and m.user_id <> me
      and m.heartbeat_at > now() - interval '20 seconds'
      and not (m.handle = any (v_blocked))
      and not (v_handle = any (m.blocked))
      -- My hard filters (Premium only): gender and same state.
      and (not my_premium or coalesce(p_want_gender, 'everyone') = 'everyone' or m.gender = p_want_gender)
      and (not my_premium or not coalesce(p_want_nearby, false) or m.state = my_profile.state)
      -- Their hard filters (if they are Premium).
      and (not m.premium or coalesce(m.want_gender, 'everyone') = 'everyone' or m.gender = my_profile.gender)
      and (not m.premium or not m.want_nearby or m.state = my_profile.state)
    order by
      m.premium desc,  -- priority matching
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

  -- Describe the other person. Gender/state/city/languages are shown only to Premium users.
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

create function public.leave_queue()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.match_queue where user_id = auth.uid();
$$;

create function public.end_room(p_room uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.rooms
  set status = 'ended', ended_at = now(), ended_by = auth.uid()
  where id = p_room and auth.uid() in (user_a, user_b) and status = 'active';
$$;

revoke execute on function public.find_match(text, text, text, text[], text, boolean, text[], text[]) from public, anon;
revoke execute on function public.leave_queue() from public, anon;
revoke execute on function public.end_room(uuid) from public, anon;
grant execute on function public.find_match(text, text, text, text[], text, boolean, text[], text[]) to authenticated;
grant execute on function public.leave_queue() to authenticated;
grant execute on function public.end_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime authorization: only a room's two members may use its private channel `room:<id>`
-- (broadcast = messages/typing/WebRTC signalling, presence = who is connected).
-- ---------------------------------------------------------------------------
create policy "Room members can receive on their room channel"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and exists (
      select 1 from public.rooms r
      where (select realtime.topic()) = 'room:' || r.id::text
        and (select auth.uid()) in (r.user_a, r.user_b)
    )
  );

create policy "Room members can send on their room channel"
  on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and exists (
      select 1 from public.rooms r
      where (select realtime.topic()) = 'room:' || r.id::text
        and (select auth.uid()) in (r.user_a, r.user_b)
    )
  );
