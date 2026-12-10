// Minimal Cashfree Payment Gateway client (server only).
// Secrets (set with `supabase secrets set`): CASHFREE_APP_ID, CASHFREE_SECRET_KEY,
// CASHFREE_ENV = sandbox | production. Optional: CASHFREE_API_VERSION.

export type CashfreeMode = 'sandbox' | 'production';

export const cashfreeMode = (): CashfreeMode => (Deno.env.get('CASHFREE_ENV') === 'production' ? 'production' : 'sandbox');

const baseUrl = () => (cashfreeMode() === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg');

export const cashfreeConfigured = () => !!Deno.env.get('CASHFREE_APP_ID') && !!Deno.env.get('CASHFREE_SECRET_KEY');

export class CashfreeError extends Error {
  constructor(message: string, public status: number, public body: unknown) {
    super(message);
  }
}

export async function cashfree<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(baseUrl() + path, {
    method: init.method ?? 'GET',
    headers: {
      'x-client-id': Deno.env.get('CASHFREE_APP_ID')!,
      'x-client-secret': Deno.env.get('CASHFREE_SECRET_KEY')!,
      'x-api-version': Deno.env.get('CASHFREE_API_VERSION') ?? '2025-01-01',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) throw new CashfreeError(body?.message ?? `Cashfree error ${res.status}`, res.status, body);
  return body as T;
}

/** A short, non-sensitive description of how the user paid, e.g. "UPI" or "Card •••• 1234". */
export function describePayment(p: any): string {
  const group: string = p?.payment_group ?? '';
  const m = p?.payment_method ?? {};
  if (group.includes('upi')) return 'UPI';
  if (group.includes('card')) {
    const num: string = m.card?.card_number ?? '';
    const last4 = num.replace(/\D/g, '').slice(-4);
    return last4 ? `Card •••• ${last4}` : 'Card';
  }
  if (group.includes('net_banking')) return m.netbanking?.netbanking_bank_name ? `Net banking · ${m.netbanking.netbanking_bank_name}` : 'Net banking';
  if (group.includes('wallet')) return m.app?.provider ? `Wallet · ${m.app.provider}` : 'Wallet';
  if (group.includes('pay_later')) return 'Pay later';
  return 'Online payment';
}

/** Verifies a Cashfree webhook: base64(HMAC-SHA256(secret, timestamp + rawBody)). */
export async function verifyWebhookSignature(rawBody: string, timestamp: string | null, signature: string | null) {
  if (!timestamp || !signature) return false;
  const secret = Deno.env.get('CASHFREE_SECRET_KEY');
  if (!secret) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sign = async (msg: string) => {
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
    return btoa(String.fromCharCode(...mac));
  };
  // Cashfree's code samples sign timestamp + body; one doc page shows a "." between them. Accept either.
  for (const expected of [await sign(timestamp + rawBody), await sign(`${timestamp}.${rawBody}`)]) {
    if (timingSafeEqual(expected, signature)) return true;
  }
  return false;
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
