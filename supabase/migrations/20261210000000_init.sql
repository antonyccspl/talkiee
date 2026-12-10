-- Talkiee: initial schema.
-- Apply with the Supabase CLI (`supabase db push`) or paste into Dashboard -> SQL Editor -> Run.
--
-- Security model:
--   * RLS is on for every table. Clients use the publishable key, so they act as `anon` (guests)
--     or `authenticated` (signed in with phone OTP).
--   * subscriptions / payments are read-only for clients. Only server code (a Razorpay webhook
--     Edge Function using the secret key) may write them. Premium is decided here, never in the UI.
--   * reports / feedback are insert-only: nobody can read them back through the API.

-- ---------------------------------------------------------------------------
-- profiles: one row per signed-in user, created automatically on sign-up.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  phone        text,
  display_name text not null default '' check (display_name ~ '^[A-Za-z0-9_]{0,24}$'),
  gender       text check (gender in ('male', 'female', 'other')),
  state        text check (char_length(state) <= 60),
  city         text check (char_length(city) <= 60),
  languages    text[] not null default '{English,Hindi}' check (cardinality(languages) <= 12),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Users may edit only these columns (not id, phone or timestamps).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, gender, state, city, languages) on public.profiles to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile row when someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, phone)
  values (new.id, case when new.phone is null or new.phone = '' then null else '+' || ltrim(new.phone, '+') end);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets a signed-in user delete their own account (profile etc. go with it via ON DELETE CASCADE).
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- subscriptions / payments: written only by the server (Razorpay webhook), read by the owner.
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  user_id                   uuid not null references auth.users (id) on delete cascade,
  plan_id                   text not null check (plan_id in ('weekly', 'monthly', 'yearly')),
  status                    text not null check (status in ('active', 'cancelled', 'expired')),
  started_at                timestamptz not null default now(),
  renews_at                 timestamptz not null,
  auto_renew                boolean not null default true,
  method                    text,
  provider_subscription_id  text unique,
  created_at                timestamptz not null default now()
);

create index subscriptions_user_id_idx on public.subscriptions (user_id);
alter table public.subscriptions enable row level security;

create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

create table public.payments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  subscription_id      uuid references public.subscriptions (id) on delete set null,
  plan_id              text not null check (plan_id in ('weekly', 'monthly', 'yearly')),
  amount_inr           integer not null check (amount_inr >= 0),
  method               text,
  status               text not null check (status in ('success', 'failed', 'refunded')),
  provider_payment_id  text unique,
  created_at           timestamptz not null default now()
);

create index payments_user_id_idx on public.payments (user_id);
alter table public.payments enable row level security;

create policy "Users can read their own payments"
  on public.payments for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.subscriptions, public.payments from anon, authenticated;

-- Premium = a subscription whose paid period hasn't ended (even if auto-renew is off).
-- Matchmaking and other server code must use this, never a flag sent by the client.
create function public.is_premium(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and s.status in ('active', 'cancelled')
      and s.renews_at > now()
  );
$$;

revoke execute on function public.is_premium(uuid) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- reports / feedback: anyone (guest or signed in) can insert; nobody can read via the API.
-- ---------------------------------------------------------------------------
create table public.reports (
  id                 uuid primary key default gen_random_uuid(),
  ticket             text not null check (ticket ~ '^TK-[0-9]{6}$'),
  reporter_id        uuid default auth.uid() references auth.users (id) on delete set null,
  reporter_guest_id  text check (char_length(reporter_guest_id) <= 64),
  stranger_id        text not null check (char_length(stranger_id) <= 64),
  stranger_handle    text not null check (char_length(stranger_handle) <= 64),
  mode               text not null check (mode in ('text', 'voice', 'video')),
  reason             text not null check (reason in ('nudity', 'underage', 'harassment', 'hate', 'spam', 'scam', 'other')),
  details            text check (char_length(details) <= 1000),
  status             text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  created_at         timestamptz not null default now()
);

alter table public.reports enable row level security;

create policy "Anyone can file a report as themselves"
  on public.reports for insert to anon, authenticated
  with check (reporter_id is null or reporter_id = (select auth.uid()));

create table public.feedback (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid default auth.uid() references auth.users (id) on delete set null,
  kind        text not null check (char_length(kind) <= 40),
  message     text not null check (char_length(message) between 1 and 2000),
  contact     text check (char_length(contact) <= 200),
  created_at  timestamptz not null default now()
);

alter table public.feedback enable row level security;

create policy "Anyone can send feedback as themselves"
  on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

revoke select, update, delete on public.reports, public.feedback from anon, authenticated;
