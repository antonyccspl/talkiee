// Subscriptions & payment history live in Supabase (`subscriptions`, `payments`). Clients can only
// read their own rows; rows are written by the server (the Cashfree webhook, once integrated).
import { supabase } from '@/lib/supabase';
import { Payment, PlanId, Subscription } from './types';

interface SubscriptionRow {
  id: string;
  plan_id: PlanId;
  status: Subscription['status'];
  started_at: string;
  renews_at: string;
  auto_renew: boolean;
  method: string | null;
}

interface PaymentRow {
  id: string;
  plan_id: PlanId;
  amount_inr: number;
  method: string | null;
  status: Payment['status'];
  created_at: string;
}

const ms = (iso: string) => new Date(iso).getTime();

export class BillingError extends Error {}

export const billingService = {
  /** The user's current (latest still-running) subscription and full payment history. */
  async load(userId: string): Promise<{ subscription: Subscription | null; payments: Payment[] }> {
    if (!supabase) return { subscription: null, payments: [] };
    const [subs, pays] = await Promise.all([
      supabase
        .from('subscriptions')
        .select('id,plan_id,status,started_at,renews_at,auto_renew,method')
        .eq('user_id', userId)
        .order('renews_at', { ascending: false })
        .limit(1),
      supabase
        .from('payments')
        .select('id,plan_id,amount_inr,method,status,created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (subs.error) throw subs.error;
    if (pays.error) throw pays.error;
    const s = (subs.data as SubscriptionRow[])[0];
    return {
      subscription: s
        ? {
            id: s.id,
            planId: s.plan_id,
            status: s.status,
            startedAt: ms(s.started_at),
            renewsAt: ms(s.renews_at),
            autoRenew: s.auto_renew,
            method: s.method ?? '',
          }
        : null,
      payments: (pays.data as PaymentRow[]).map((p) => ({
        id: p.id,
        planId: p.plan_id,
        amount: p.amount_inr,
        method: p.method ?? '',
        status: p.status,
        createdAt: ms(p.created_at),
      })),
    };
  },

  /** Turns auto-renew on/off on the server. No-op without Supabase (mock keeps it local). */
  async setAutoRenew(on: boolean) {
    if (!supabase) return;
    const { error } = await supabase.rpc('set_auto_renew', { p_on: on });
    if (error) throw new BillingError('Could not update auto-renew. Please try again.');
  },
};
