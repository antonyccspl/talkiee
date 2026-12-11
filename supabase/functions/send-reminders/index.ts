// POST { topic: 'talkiee_hour' } -> { sent, removed, failed }
// Sends the daily "Talkiee Hour" Web Push reminder to every browser that asked for it.
// Called by pg_cron (public.trigger_talkiee_hour) at 9 pm IST with the x-cron-secret header,
// or by an admin from the portal (their session is checked against public.admins).
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET (same value as the Vault secret
// 'reminder_cron_secret'). Deploy with --no-verify-jwt: this function checks callers itself.
import webpush from 'npm:web-push@3.6.7';
import { adminClient, callerUser, corsHeaders, fail, json } from '../_shared/common.ts';

const MESSAGES = [
  { title: "It's Talkiee Hour 🎉", body: 'The busiest time of the day. Lots of people are online right now. Come say hi!' },
  { title: 'Talkiee Hour is live', body: 'Text, voice or video: hundreds of people are chatting right now.' },
  { title: "Everyone's here 👋", body: "It's 9 pm, the best time to meet someone new on Talkiee." },
];

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Method not allowed', 405);

  const admin = adminClient();
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  const given = req.headers.get('x-cron-secret') ?? '';
  let allowed = cronSecret.length >= 32 && timingSafeEqual(given, cronSecret);
  if (!allowed) {
    const user = await callerUser(req, admin);
    if (user) {
      const { data } = await admin.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
      allowed = !!data;
    }
  }
  if (!allowed) return fail('Not allowed', 401);

  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return fail('Reminders are not configured (VAPID keys missing).', 500);
  webpush.setVapidDetails('https://talkiee-phi.vercel.app', pub, priv);

  const msg = MESSAGES[new Date().getUTCDate() % MESSAGES.length];
  const payload = JSON.stringify({ ...msg, url: '/?utm_source=push&utm_medium=reminder&utm_campaign=talkiee_hour', tag: 'talkiee-hour' });

  let sent = 0;
  let removed = 0;
  let failed = 0;
  const PAGE = 500;
  for (let from = 0; ; from += PAGE) {
    const { data: subs, error } = await admin
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth, failures')
      .eq('topic', 'talkiee_hour')
      .order('created_at')
      .range(from, from + PAGE - 1);
    if (error) return fail('Could not load subscriptions', 500);
    if (!subs?.length) break;

    // Small batches in parallel: fast, without opening hundreds of connections at once.
    for (let i = 0; i < subs.length; i += 25) {
      await Promise.all(
        subs.slice(i, i + 25).map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3 * 60 * 60, urgency: 'normal' });
            sent++;
            await admin.from('push_subscriptions').update({ last_sent_at: new Date().toISOString(), failures: 0 }).eq('endpoint', s.endpoint);
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode ?? 0;
            // 404/410: the browser unsubscribed or the subscription expired. Also drop ones that keep failing.
            if (status === 404 || status === 410 || s.failures >= 4) {
              removed++;
              await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
            } else {
              failed++;
              await admin.from('push_subscriptions').update({ failures: s.failures + 1 }).eq('endpoint', s.endpoint);
            }
          }
        }),
      );
    }
    if (subs.length < PAGE) break;
  }

  console.log(`talkiee hour: sent ${sent}, removed ${removed}, failed ${failed}`);
  return json({ sent, removed, failed });
});
