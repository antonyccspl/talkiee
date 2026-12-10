// POST { orderId } -> { status: 'paid' | 'pending' | 'expired' }
// Asks Cashfree for the real order status (never trusts the browser) and grants Premium once paid.
// Users can check their own orders; admins (public.admins) can recheck anyone's from the admin portal.
import { adminClient, callerUser, corsHeaders, fail, json } from '../_shared/common.ts';
import { cashfree, cashfreeConfigured, describePayment } from '../_shared/cashfree.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!cashfreeConfigured()) return fail('Payments are not set up yet.', 503);

  const admin = adminClient();
  const user = await callerUser(req, admin);
  if (!user) return fail('Please sign in again.', 401);

  let orderId = '';
  try {
    orderId = String((await req.json())?.orderId ?? '');
  } catch {
    return fail('Invalid request.');
  }
  const { data: isAdmin } = await admin.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  let query = admin.from('orders').select('id,status').eq('id', orderId);
  if (!isAdmin) query = query.eq('user_id', user.id);
  const { data: order } = await query.maybeSingle();
  if (!order) return fail('Order not found.', 404);
  if (order.status === 'paid') return json({ status: 'paid' });

  try {
    const cf = await cashfree<{ order_status: string; order_amount: number }>(`/orders/${encodeURIComponent(orderId)}`);
    if (cf.order_status === 'PAID') {
      const payments = await cashfree<any[]>(`/orders/${encodeURIComponent(orderId)}/payments`);
      const paid = payments.find((p) => p.payment_status === 'SUCCESS');
      const { data: result, error } = await admin.rpc('fulfill_order', {
        p_order_id: orderId,
        p_cf_payment_id: paid?.cf_payment_id ? String(paid.cf_payment_id) : null,
        p_method: describePayment(paid),
        p_amount: cf.order_amount,
      });
      if (error || (result !== 'paid' && result !== 'already_paid')) {
        console.error('fulfill failed', orderId, result, error);
        return fail('Payment received but Premium could not be activated. Contact support with your order id.', 500);
      }
      return json({ status: 'paid' });
    }
    if (cf.order_status === 'EXPIRED' || cf.order_status === 'TERMINATED') {
      await admin.from('orders').update({ status: 'expired' }).eq('id', orderId).eq('status', 'created');
      return json({ status: 'expired' });
    }
    return json({ status: 'pending' });
  } catch (e) {
    console.error('verify failed', orderId, e instanceof Error ? e.message : e);
    return fail('Could not check the payment. Please try again.', 502);
  }
});
