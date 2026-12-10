// POST { planId } -> { orderId, paymentSessionId, mode }
// Creates a Cashfree order for the signed-in (phone-verified) user. The price comes from the
// `plans` table, never from the client.
import { adminClient, callerUser, corsHeaders, fail, json } from '../_shared/common.ts';
import { cashfree, cashfreeConfigured, cashfreeMode } from '../_shared/cashfree.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!cashfreeConfigured()) return fail('Payments are not set up yet. Please try again later.', 503);

  const admin = adminClient();
  const user = await callerUser(req, admin);
  if (!user || user.is_anonymous || !user.phone) return fail('Sign in with your mobile number to buy Premium.', 401);

  let planId = '';
  try {
    planId = String((await req.json())?.planId ?? '');
  } catch {
    return fail('Invalid request.');
  }
  const { data: plan } = await admin.from('plans').select('id,name,price_inr').eq('id', planId).eq('active', true).maybeSingle();
  if (!plan) return fail('That plan is not available.');

  // Where Cashfree sends the browser back to. Only our own sites (SITE_URLS) are allowed.
  const allowed = (Deno.env.get('SITE_URLS') ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = (req.headers.get('origin') ?? '').replace(/\/$/, '');
  const site = allowed.includes(origin) ? origin : allowed[0];
  if (!site) return fail('Payments are not set up yet. Please try again later.', 503);

  const orderId = 'tlk_' + crypto.randomUUID().replaceAll('-', '').slice(0, 24);
  const { error: insertError } = await admin
    .from('orders')
    .insert({ id: orderId, user_id: user.id, plan_id: plan.id, amount_inr: plan.price_inr });
  if (insertError) {
    console.error('order insert failed', insertError);
    return fail('Could not start the payment. Please try again.', 500);
  }

  try {
    const cf = await cashfree<{ cf_order_id: string; payment_session_id: string }>('/orders', {
      method: 'POST',
      body: {
        order_id: orderId,
        order_amount: plan.price_inr,
        order_currency: 'INR',
        customer_details: {
          customer_id: user.id.replaceAll('-', ''),
          customer_phone: user.phone.replace(/\D/g, '').slice(-10),
        },
        order_meta: {
          return_url: `${site}/checkout?order_id=${orderId}`,
          notify_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/cashfree-webhook`,
        },
        order_note: `Talkiee Premium ${plan.name}`,
        order_tags: { app: 'talkiee', plan: plan.id },
      },
    });
    await admin.from('orders').update({ cf_order_id: String(cf.cf_order_id) }).eq('id', orderId);
    return json({ orderId, paymentSessionId: cf.payment_session_id, mode: cashfreeMode() });
  } catch (e) {
    console.error('cashfree create order failed', e instanceof Error ? e.message : e, (e as any)?.body);
    return fail('Could not start the payment. Please try again.', 502);
  }
});
