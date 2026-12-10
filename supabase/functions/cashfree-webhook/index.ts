// Cashfree -> Talkiee payment notifications (set per order as notify_url).
// Verifies the signature, then grants Premium for successful payments. Idempotent: Cashfree retries
// and verify-order may already have fulfilled the order.
import { adminClient } from '../_shared/common.ts';
import { cashfreeConfigured, describePayment, verifyWebhookSignature } from '../_shared/cashfree.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!cashfreeConfigured()) return new Response('Not configured', { status: 503 });

  // Must use the raw body exactly as received for the signature check.
  const raw = await req.text();
  const ok = await verifyWebhookSignature(raw, req.headers.get('x-webhook-timestamp'), req.headers.get('x-webhook-signature'));
  if (!ok) {
    console.warn('webhook: bad signature');
    return new Response('Invalid signature', { status: 401 });
  }

  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response('Bad payload', { status: 400 });
  }

  const orderId: string = event?.data?.order?.order_id ?? '';
  // The Cashfree account may be shared with other projects: only handle Talkiee orders.
  if (!orderId.startsWith('tlk_')) return new Response('ignored', { status: 200 });

  if (event.type === 'PAYMENT_SUCCESS_WEBHOOK' && event.data?.payment?.payment_status === 'SUCCESS') {
    const payment = event.data.payment;
    const { data: result, error } = await adminClient().rpc('fulfill_order', {
      p_order_id: orderId,
      p_cf_payment_id: payment.cf_payment_id ? String(payment.cf_payment_id) : null,
      p_method: describePayment(payment),
      p_amount: Number(payment.payment_amount ?? event.data.order.order_amount),
    });
    if (error) {
      console.error('webhook fulfill error', orderId, error);
      return new Response('Retry later', { status: 500 }); // Cashfree retries non-2xx
    }
    if (result !== 'paid' && result !== 'already_paid') console.error('webhook fulfill result', orderId, result);
  }

  return new Response('ok', { status: 200 });
});
