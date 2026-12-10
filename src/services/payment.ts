// MOCK payments.
// Supabase later: an Edge Function creates a Razorpay Subscription (server-side, with the secret key)
// and returns its id; the client opens Razorpay Checkout; a Razorpay webhook -> Edge Function
// verifies the signature and writes `subscriptions` + `payments` rows. Never trust the client.
import { Payment, PlanId, Subscription } from './types';
import { planById } from '@/data/plans';
import { supabase } from '@/lib/supabase';
import { uid } from '@/data/names';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type PayMethod =
  | { type: 'upi_app'; app: 'gpay' | 'phonepe' | 'paytm' | 'bhim' }
  | { type: 'upi_id'; vpa: string }
  | { type: 'card'; last4: string }
  | { type: 'netbanking'; bank: string };

export const describeMethod = (m: PayMethod) => {
  switch (m.type) {
    case 'upi_app':
      return { gpay: 'Google Pay', phonepe: 'PhonePe', paytm: 'Paytm', bhim: 'BHIM UPI' }[m.app];
    case 'upi_id':
      return `UPI · ${m.vpa}`;
    case 'card':
      return `Card •••• ${m.last4}`;
    case 'netbanking':
      return `Net banking · ${m.bank}`;
  }
};

export class PaymentError extends Error {}

export const paymentService = {
  async createOrder(planId: PlanId) {
    // Real payments (Cashfree) aren't connected yet. With Supabase on, Premium must come from a real
    // server-side subscription, so don't fake a purchase here.
    if (supabase) {
      await wait(300);
      throw new PaymentError('Online payments are launching soon. You can’t buy Premium just yet, sorry!');
    }
    await wait(500);
    const plan = planById(planId);
    return { orderId: uid('order_'), planId, amount: plan.price, currency: 'INR' as const };
  },

  /** Mock rule: a UPI ID containing "fail" simulates a declined payment. */
  async pay(order: { orderId: string; planId: PlanId; amount: number }, method: PayMethod) {
    await wait(2200);
    const methodLabel = describeMethod(method);
    if (method.type === 'upi_id' && method.vpa.includes('fail')) {
      throw new PaymentError('Payment was declined by your bank. No money was deducted.');
    }
    const plan = planById(order.planId);
    const now = Date.now();
    const payment: Payment = {
      id: uid('pay_'),
      planId: plan.id,
      amount: plan.price,
      method: methodLabel,
      status: 'success',
      createdAt: now,
    };
    const subscription: Subscription = {
      id: uid('sub_'),
      planId: plan.id,
      status: 'active',
      startedAt: now,
      renewsAt: now + plan.days * 86400000,
      autoRenew: true,
      method: methodLabel,
    };
    return { payment, subscription };
  },
};
