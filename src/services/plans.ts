// Live Premium plans. Prices come from the `plans` table (the same table create-order charges from,
// and the one the admin portal edits), so what users see always matches what they pay.
// The built-in PLANS in data/plans.ts are only a fallback until the first load (or with no Supabase).
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { PLANS } from '@/data/plans';
import { Plan, PlanId } from './types';

const PERIOD: Record<PlanId, string> = { weekly: 'week', monthly: 'month', yearly: 'year' };

/** Fills in per-day price and "Save x%" (against the weekly per-day price) from price + days. */
function derive(rows: { id: PlanId; name: string; price: number; days: number }[]): Plan[] {
  const weekly = rows.find((r) => r.id === 'weekly');
  const base = weekly ? weekly.price / weekly.days : null;
  return rows.map((r) => {
    const perDay = r.price / r.days;
    const pct = base && r.id !== 'weekly' ? Math.round((1 - perDay / base) * 100) : 0;
    return {
      id: r.id,
      name: r.name,
      price: r.price,
      period: PERIOD[r.id],
      days: r.days,
      perDay: `₹${Math.max(1, Math.round(perDay))}/day`,
      save: pct >= 5 ? `Save ${pct}%` : undefined,
      highlight: r.id === 'weekly',
    };
  });
}

let all: Plan[] = PLANS; // every plan, active or not (old subscriptions still need names)
let active: Plan[] = PLANS;
let loadedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

async function load() {
  if (!supabase) return;
  const { data, error } = await supabase.from('plans').select('id, name, price_inr, days, active').order('days');
  if (error || !data?.length) return;
  all = derive(data.map((p: any) => ({ id: p.id, name: p.name, price: p.price_inr, days: p.days })));
  const activeIds = new Set(data.filter((p: any) => p.active).map((p: any) => p.id));
  active = all.filter((p) => activeIds.has(p.id));
  loadedAt = Date.now();
  listeners.forEach((l) => l());
}

/** Loads (again) if the prices are more than a minute old. */
export function refreshPlans() {
  if (!supabase || inflight || Date.now() - loadedAt < 60_000) return inflight ?? Promise.resolve();
  inflight = load().finally(() => {
    inflight = null;
  });
  return inflight;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Plans users can buy right now, cheapest period first. */
export function usePlans(): Plan[] {
  const plans = useSyncExternalStore(subscribe, () => active, () => active);
  useEffect(() => {
    void refreshPlans();
  }, []);
  return plans;
}

export function useCheapestPlan(): Plan | null {
  const plans = usePlans();
  return plans.length ? plans.reduce((a, b) => (a.price < b.price ? a : b)) : null;
}

/** Any plan by id (including hidden ones), with live prices once loaded. */
export function livePlanById(id: PlanId): Plan {
  return all.find((p) => p.id === id) ?? PLANS.find((p) => p.id === id)!;
}
