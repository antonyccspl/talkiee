// POST -> { iceServers: RTCIceServer[], ttl: number, relay: boolean }
// Short-lived TURN credentials from Cloudflare Realtime TURN, so calls also connect on mobile
// networks (Jio/Airtel CGNAT), offices and hostels where a direct connection is impossible.
// Needs the secrets TURN_KEY_ID and TURN_KEY_API_TOKEN (Cloudflare dashboard -> Realtime -> TURN Server).
// Without them it returns STUN only, which is what the app used before.
import { adminClient, callerUser, corsHeaders, fail, json } from '../_shared/common.ts';

const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const TTL = 4 * 60 * 60; // longer than any realistic chat

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('Method not allowed', 405);

  // Only people with a Talkiee session (guests included) get relay credentials.
  const user = await callerUser(req, adminClient());
  if (!user) return fail('Please sign in again.', 401);

  const keyId = Deno.env.get('TURN_KEY_ID');
  const token = Deno.env.get('TURN_KEY_API_TOKEN');
  if (!keyId || !token) return json({ iceServers: STUN, ttl: TTL, relay: false });

  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL }),
    });
    if (!res.ok) throw new Error(`cloudflare ${res.status}`);
    const body = (await res.json()) as { iceServers?: RTCIceServer[] };
    const servers = Array.isArray(body.iceServers) ? body.iceServers : [];
    if (!servers.length) throw new Error('no ice servers');
    return json({ iceServers: servers, ttl: TTL, relay: true });
  } catch (e) {
    console.error('turn credentials failed', e instanceof Error ? e.message : e);
    return json({ iceServers: STUN, ttl: 300, relay: false });
  }
});
