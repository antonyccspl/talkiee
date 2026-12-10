-- Talkiee: Cashfree one-time payments.
-- Run AFTER 20261210020000_safety_media_billing.sql.
--
-- Flow: create-order Edge Function inserts an `orders` row and creates the Cashfree order ->
-- the browser pays on Cashfree's checkout -> verify-order (asked by the browser) and/or
-- cashfree-webhook (signed, server-to-server) confirm the payment -> fulfill_order() grants Premium.
-- fulfill_order() is idempotent, so both paths can run for the same payment safely.
-- Each purchase adds a plan period; buying again extends Premium from its current end date.

-- ---------------------------------------------------------------------------
-- Plans: the server's source of truth for prices (never trust a price sent by the client).
-- Keep in sync with src/data/plans.ts (display only).
-- ---------------------------------------------------------------------------
create table public.plans (
  id         text primary key check (id in ('weekly', 'monthly', 'yearly')),
  name       text not null,
  price_inr  integer not null check (price_inr > 0),
  days       integer not null check (days > 0),
  active     boolean not null default true
);

insert into public.plans (id, name, price_inr, days) values
  ('weekly', 'Weekly', 149, 7),
  ('monthly', 'Monthly', 399, 30),
  ('yearly', 'Yearly', 1499, 365);

alter table public.plans enable row level security;

create policy "Anyone can read plans"
  on public.plans for select to anon, authenticated
  using (true);

revoke insert, update, delete on public.plans from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Orders: one per checkout attempt. Written only by Edge Functions (secret key).
-- ---------------------------------------------------------------------------
create table public.orders (
  id                  text primary key check (id ~ '^[A-Za-z0-9_-]{3,45}$'),
  user_id             uuid not null references auth.users (id) on delete cascade,
  plan_id             text not null references public.plans (id),
  amount_inr          integer not null check (amount_inr > 0),
  status              text not null default 'created' check (status in ('created', 'paid', 'expired')),
  cf_order_id         text,
  cf_payment_id       text,
  method              text,
  created_at          timestamptz not null default now(),
  paid_at             timestamptz
);

create index orders_user_idx on public.orders (user_id, created_at desc);
alter table public.orders enable row level security;

create policy "Users can read their own orders"
  on public.orders for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.orders from anon, authenticated;

-- ---------------------------------------------------------------------------
-- fulfill_order: mark an order paid and grant Premium, exactly once.
-- Callable only by server code (service role).
-- Returns: 'paid' | 'already_paid' | 'not_found' | 'amount_mismatch'
-- ---------------------------------------------------------------------------
create function public.fulfill_order(
  p_order_id       text,
  p_cf_payment_id  text,
  p_method         text,
  p_amount         numeric
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  o        public.orders%rowtype;
  v_days   integer;
  v_start  timestamptz;
  v_sub    uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    return 'not_found';
  end if;
  if o.status = 'paid' then
    return 'already_paid';
  end if;
  if p_amount is null or p_amount <> o.amount_inr then
    return 'amount_mismatch';
  end if;

  select days into v_days from public.plans where id = o.plan_id;

  -- Extend from the end of any Premium the user still has, otherwise start now.
  select greatest(now(), coalesce(max(s.renews_at), now())) into v_start
  from public.subscriptions s
  where s.user_id = o.user_id and s.status in ('active', 'cancelled') and s.renews_at > now();

  insert into public.subscriptions (user_id, plan_id, status, started_at, renews_at, auto_renew, method, provider_subscription_id)
  values (o.user_id, o.plan_id, 'active', v_start, v_start + make_interval(days => v_days), false, p_method, o.id)
  returning id into v_sub;

  insert into public.payments (user_id, subscription_id, plan_id, amount_inr, method, status, provider_payment_id)
  values (o.user_id, v_sub, o.plan_id, o.amount_inr, p_method, 'success', p_cf_payment_id);

  update public.orders
  set status = 'paid', paid_at = now(), cf_payment_id = p_cf_payment_id, method = p_method
  where id = o.id;

  return 'paid';
end;
$$;

revoke execute on function public.fulfill_order(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.fulfill_order(text, text, text, numeric) to service_role;
