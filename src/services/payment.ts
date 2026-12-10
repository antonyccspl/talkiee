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
      throw new PaymentError('Use payWithCashfree() when real payments are on.');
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
      autoRenew: false,
      method: methodLabel,
    };
    return { payment, subscription };
  },
};

// ---------------------------------------------------------------------------
// Real payments: Cashfree via Supabase Edge Functions (used when Supabase is configured).
// The browser never sees the Cashfree secret; Premium is granted only after the server confirms
// the payment with Cashfree (verify-order) or Cashfree's signed webhook arrives.
// ---------------------------------------------------------------------------
export const realPayments = !!supabase;
export type OrderStatus = 'paid' | 'pending' | 'expired';

async function callFunction<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(name, { body });
  if (error) {
    let message: string | undefined;
    try {
      message = (await (error as any).context?.json())?.error;
    } catch {
      // not a JSON error body
    }
    throw new PaymentError(message ?? 'Something went wrong. Please try again.');
  }
  return data as T;
}

let sdkPromise: Promise<any> | null = null;
function loadCashfreeSdk(): Promise<any> {
  const g = globalThis as any;
  if (g.Cashfree) return Promise.resolve(g.Cashfree);
  sdkPromise ??= new Promise((resolve, reject) => {
    const script = g.document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve(g.Cashfree);
    script.onerror = () => {
      sdkPromise = null;
      reject(new PaymentError('Could not load the payment page. Check your connection and try again.'));
    };
    g.document.head.appendChild(script);
  });
  return sdkPromise;
}

/** Asks the server for the order's real status; retries briefly while it is still pending. */
export async function verifyOrder(orderId: string, attempts = 5): Promise<OrderStatus> {
  for (let i = 0; i < attempts; i++) {
    const { status } = await callFunction<{ status: OrderStatus }>('verify-order', { orderId });
    if (status !== 'pending' || i === attempts - 1) return status;
    await wait(2500);
  }
  return 'pending';
}

/**
 * Creates the order and opens Cashfree's checkout in a popup. Call verifyOrder() afterwards.
 * 'redirecting': Cashfree must leave the page and will come back to /checkout?order_id=...
 * 'closed': the popup was closed (maybe without paying). 'done': the payment flow finished.
 */
export async function payWithCashfree(planId: PlanId): Promise<{ orderId: string; outcome: 'redirecting' | 'closed' | 'done' }> {
  const order = await callFunction<{ orderId: string; paymentSessionId: string; mode: 'sandbox' | 'production' }>('create-order', { planId });
  const Cashfree = await loadCashfreeSdk();
  const result = await Cashfree({ mode: order.mode }).checkout({ paymentSessionId: order.paymentSessionId, redirectTarget: '_modal' });
  if (result?.redirect) return { orderId: order.orderId, outcome: 'redirecting' };
  return { orderId: order.orderId, outcome: result?.error ? 'closed' : 'done' };
}
