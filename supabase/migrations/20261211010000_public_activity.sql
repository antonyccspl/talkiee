-- Real numbers for the home page: people chatting/searching per mode, and the latest chats for the
-- LIVE strip. Public (anon) because the landing page has no session. It only exposes the chat
-- name strangers already see, the state (never city, phone or ids), the mode and the time.

create function public.public_activity()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    -- In a chat (2 people per live room) + searching right now, per mode. Rooms whose players
    -- vanished without ending them stop counting after 30 minutes.
    'modes', (
      select jsonb_object_agg(m.mode, (
          select count(*) * 2 from public.rooms r
          where r.mode = m.mode and r.status = 'active' and r.created_at > now() - interval '30 minutes'
        ) + (
          select count(*) from public.match_queue q
          where q.mode = m.mode and q.heartbeat_at > now() - interval '20 seconds'
        ))
      from (values ('text'), ('voice'), ('video')) as m(mode)
    ),
    'recent', coalesce((
      select jsonb_agg(x order by x.at desc)
      from (
        select r.mode, r.handle_b as handle, p.state, r.created_at as at
        from public.rooms r
        left join public.profiles p on p.id = r.user_b
        where r.created_at > now() - interval '24 hours'
        order by r.created_at desc
        limit 8
      ) x
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.public_activity() from public;
grant execute on function public.public_activity() to anon, authenticated;
