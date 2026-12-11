# Talkiee

Anonymous text, voice and video chat with strangers across India. This is a web-first build made with Expo (React Native + react-native-web), so a native Android/iOS app can be added later from the same code.

> **Status:** Supabase runs phone OTP sign-in, profiles, guest sessions, matchmaking, text chat, Premium photos/voice notes (Storage), subscriptions (read + auto-renew), blocking, bans, reports, feedback and the online count. Voice/video use browser WebRTC for now (ZEGOCLOUD planned). **Payments:** Cashfree one-time payments (no auto-renew) through Supabase Edge Functions; each purchase adds a plan period. Without Supabase env vars, every service falls back to its mock, so the app still runs as a demo.

## Run it

```bash
npm install
npm run web          # dev server → http://localhost:8081
npm run typecheck
npm run build:web    # static export → dist/
```

### Demo values

| Thing | Value |
|---|---|
| OTP (mock mode only) | `123456` with any valid Indian mobile |
| Declined payment | use a UPI ID containing `fail`, e.g. `test.fail@okaxis` |
| Reset everything | clear the site's localStorage (key `talkiee-store-v1`) |

## Supabase setup

1. Copy `.env.example` to `.env.local` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Dashboard → Project Settings → API Keys). Both are public; never put the secret/service_role key in the app. Restart `npm run web` after changing env files.
2. Run the migrations in order (Dashboard → SQL Editor, or `supabase db push`):
   - [20261210000000_init.sql](supabase/migrations/20261210000000_init.sql): `profiles`, `subscriptions`, `payments`, `reports`, `feedback` with RLS, a sign-up trigger, `delete_my_account()` and `is_premium()`.
   - [20261210010000_matching.sql](supabase/migrations/20261210010000_matching.sql): `match_queue`, `rooms`, `find_match()` / `leave_queue()` / `end_room()`, and Realtime policies so only a room's two members can use its `room:<id>` channel.
   - [20261210020000_safety_media_billing.sql](supabase/migrations/20261210020000_safety_media_billing.sql): `blocks`, `bans`, report resolution (`reported_user_id`), the private `chat-media` Storage bucket (Premium upload, room-members-only read), and `set_auto_renew()`.
   - Dashboard → Authentication → Sign In / Providers: turn on **Allow anonymous sign-ins** (guests get an anonymous user when they start a chat).
3. Dashboard → Authentication → Sign In / Providers → **Phone**: enable it and choose **Twilio Verify** (Account SID, Auth Token, Verify Service SID). The Verify service must send 6-digit codes.
4. For development without SMS cost, add test numbers on the same page in the form `91XXXXXXXXXX=123456` (no `+`) and set "Test OTPs Valid Until". Keep them out of the repo and **remove them before launch**: anyone who knows one can sign in as that user.
5. Cashfree (Edge Functions in [supabase/functions](supabase/functions)):
   - Run [20261210030000_payments_cashfree.sql](supabase/migrations/20261210030000_payments_cashfree.sql) (`plans`, `orders`, `fulfill_order()`).
   - Set the secrets yourself (never commit them): `npx supabase secrets set CASHFREE_APP_ID=... CASHFREE_SECRET_KEY=... CASHFREE_ENV=sandbox` (use `production` with live keys), and `SITE_URLS=https://your-site,http://localhost:8081` (where Cashfree may send buyers back).
   - Deploy: `npx supabase functions deploy <create-order|verify-order|cashfree-webhook> --no-verify-jwt --use-api` (the functions check the user themselves; the webhook checks Cashfree's signature).
   - In Cashfree, whitelist the site domain. No dashboard webhook is needed: each order sets its own `notify_url`.
6. Growth ([20261213000000_growth.sql](supabase/migrations/20261213000000_growth.sql)): campaign attribution (`visits`, `user_sources`), invites (`ref_codes`, `referrals`: 1 day of Premium each when a referred friend has a 2+ minute chat, max 10 a month for the inviter) and the 9 pm "Talkiee Hour" Web Push reminder:
   - Secrets: `npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... CRON_SECRET=...` (the public key is also `VAPID_PUBLIC_KEY` in [src/services/growth.ts](src/services/growth.ts); make a new pair with `npx web-push generate-vapid-keys`).
   - Store the same CRON_SECRET in Vault so pg_cron can call the function: `select vault.create_secret('<CRON_SECRET>', 'reminder_cron_secret');`
   - Deploy: `npx supabase functions deploy send-reminders --no-verify-jwt` (it checks the cron secret or an admin session itself). The `talkiee-hour` cron job runs at 15:30 UTC (9 pm IST).
   - Campaign links: `?utm_source=instagram&utm_medium=paid&utm_campaign=<name>` (the admin portal's Growth page builds them).
7. Vercel: add the same two `EXPO_PUBLIC_*` variables in Project → Settings → Environment Variables. They are baked in at build time, so redeploy after changing them.

## Admin (until there is an admin panel)

Run these in Dashboard → SQL Editor. They bypass RLS, so be careful.

```sql
-- Grant Premium to a phone user for 30 days without paying (testing / goodwill)
insert into subscriptions (user_id, plan_id, status, renews_at, method)
select id, 'monthly', 'active', now() + interval '30 days', 'Granted by admin'
from auth.users where phone = '91XXXXXXXXXX';

-- Latest reports, with the reported user resolved
select created_at, reason, details, reported_user_id, room_id, status from reports order by created_at desc limit 50;

-- Ban a user (banned_until null = permanent); unban by deleting the row
insert into bans (user_id, reason, banned_until) values ('<user uuid>', 'harassment', now() + interval '7 days');
```

Guests are anonymous users, so a banned guest can come back with a new session. Bans and blocks are strongest against phone-verified users.

## Product rules

- **Free, no sign-in:** text, voice and video chat. Each visitor gets a random guest name such as `masala_chai_panda`.
- **Premium needs a +91 mobile OTP sign-in.** It unlocks:
  - gender filter
  - Nearby/state matching
  - language matching
  - interest matching
  - priority matching
  - photo and voice notes
  - seeing a stranger's gender, state and languages
- **Plans:** ₹149/week, ₹399/month, ₹1,499/year (GST inclusive). One-time payments with no auto-renew; buying again extends Premium. Prices charged come from the `plans` table.
- **18+ gate:** shown once before the first chat.

## Routes (`src/app`)

| Route | What it does |
|---|---|
| `/` | Landing page: hero with mode switch, stats, how it works, features, premium plans, blog, FAQ, CTA |
| `/text` | Lobby → searching → chat. Includes icebreakers, stickers, typing indicator, photos/voice notes (Premium), Next (Esc), report/block, chat-ended panel and notification prompt |
| `/voice` | Setup → searching → connected call with timer, mute, Next, Stop, report and in-call chat |
| `/video` | Live camera preview, then a call with the stranger tile, self tile (PiP on mobile), mic/cam, Next (Esc), in-call chat and report |
| `/premium` | Plans, feature list, Free vs Premium table, billing FAQ |
| `/login` | +91 number → 6-digit OTP (with resend timer) → optional profile (gender, state, languages) |
| `/checkout` | UPI apps / UPI ID / card / net banking, plan switcher, GST breakdown, processing and success states |
| `/account` | Subscription (cancel/resume auto-renew, change plan), profile edit, payment history, activity, delete account |
| `/invite` | Invite link (WhatsApp / share / copy) and stats: friends joined, chatted, free Premium days earned |
| `/help`, `/feedback`, `/blog`, `/blog/[slug]`, `/legal/[doc]` | Support and content pages |

## Code layout

```
src/
  app/            routes (expo-router)
  components/
    ui/           Text, Button, Chip, Field, Sheet (modal/bottom sheet), Logo, Toaster
    layout/       AppShell (desktop sidebar + mobile bottom tabs, immersive mode in calls), ScreenHeader, SiteFooter, PageShell
    home/         landing sections
    chat/         MatchLobby + global FiltersSheet, Searching, ReportSheet, AgeGate, media (camera/mic), CallDock, text chat parts, StrangerProfileSheet
    premium/      PremiumModal (global upsell)
  lib/            supabase client (null when env vars are missing)
  services/       backends (Supabase or mock) + shared types
  store/          zustand store (persisted with AsyncStorage/localStorage)
  hooks/          useMatchSession (state machine), useOnlineCount, useBreakpoint, useElapsed
  data/           Indian states/cities, languages, interests, plans, blog, FAQ, legal copy
  theme/          colours, radii, fonts, shadows
```

Screens never call a backend directly. They only talk to `src/services/*` and the store, so moving to Supabase means rewriting those files.

## Moving to Supabase (next phase)

Each service file has a comment describing its real implementation:

| Mock | Real |
|---|---|
| `auth.ts` | ✅ Done: `signInWithOtp` / `verifyOtp` via Twilio; profiles in `profiles` |
| `presence.ts` | ✅ Done: Realtime Presence channel `online` |
| `match.ts` | ✅ Done: `find_match()` RPC (polled every 2s), atomic pairing into `rooms` |
| `chat.ts` / `room.ts` | ✅ Done: private Realtime channel `room:<id>` (messages, typing, presence, WebRTC signalling) |
| `media.tsx` / `rtc.ts` | ✅ Web: `RTCPeerConnection`; TURN relay credentials from the `turn-credentials` Edge Function (Cloudflare, secrets `TURN_KEY_ID` / `TURN_KEY_API_TOKEN`). 20s connect timeout, ICE restart on drops, quality indicator, failures logged to `client_errors`. Native needs react-native-webrtc |
| `payment.ts` | ✅ Cashfree: `create-order` → Cashfree checkout popup → `verify-order` / signed `cashfree-webhook` → `fulfill_order()` writes `subscriptions` + `payments` once. Auto-renew (Cashfree Subscriptions) is not built |
| `moderation.ts` | ✅ Tables done (insert-only RLS). Still to do: AI frame/text moderation |

Premium must be enforced on the server (in RLS and the matchmaking function), never just in the UI.

## Design

Green "Forest" theme (primary #0E9F6E, dark stage #07130E, amber accent), defined in src/theme/index.ts. Navigation is an app shell: a dark sidebar on desktop and bottom tabs on mobile. Both collapse or hide during a call so the stage gets the full screen.
