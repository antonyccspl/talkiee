# Talkiee

Anonymous text, voice and video chat with strangers across India. This is a web-first build made with Expo (React Native + react-native-web), so a native Android/iOS app can be added later from the same code.

> **Status:** Supabase handles phone OTP sign-in, profiles, guest sessions, matchmaking, text chat, voice/video call signalling (WebRTC, web only), the online count, reports and feedback. Payments are still simulated in `src/services/payment.ts`. Without Supabase env vars, every service falls back to its mock, so the app still runs as a demo.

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
| OTP | `123456` (any valid Indian mobile, e.g. `9876543210`) |
| Declined payment | use a UPI ID containing `fail`, e.g. `test.fail@okaxis` |
| Reset everything | clear the site's localStorage (key `talkiee-store-v1`) |

## Supabase setup

1. Copy `.env.example` to `.env.local` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Dashboard → Project Settings → API Keys). Both are public; never put the secret/service_role key in the app. Restart `npm run web` after changing env files.
2. Run the migrations in order (Dashboard → SQL Editor, or `supabase db push`):
   - [20261210000000_init.sql](supabase/migrations/20261210000000_init.sql): `profiles`, `subscriptions`, `payments`, `reports`, `feedback` with RLS, a sign-up trigger, `delete_my_account()` and `is_premium()`.
   - [20261210010000_matching.sql](supabase/migrations/20261210010000_matching.sql): `match_queue`, `rooms`, `find_match()` / `leave_queue()` / `end_room()`, and Realtime policies so only a room's two members can use its `room:<id>` channel.
   - Dashboard → Authentication → Sign In / Providers: turn on **Allow anonymous sign-ins** (guests get an anonymous user when they start a chat).
3. Dashboard → Authentication → Sign In / Providers → **Phone**: enable it, choose **Twilio**, and paste the Twilio Account SID, Auth Token and Message Service SID. Sending SMS to Indian numbers needs DLT registration (sender ID + template) with an Indian operator.
4. For development without SMS cost, add test numbers on the same page, e.g. `919876543210=123456` (no `+`), and set "Test OTPs Valid Until". **Remove them before launch.**
5. Vercel: add the same two `EXPO_PUBLIC_*` variables in Project → Settings → Environment Variables. They are baked in at build time, so redeploy after changing them.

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
- **Plans:** ₹149/week, ₹399/month, ₹1,499/year (GST inclusive). They auto-renew and can be cancelled from Account.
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
| `media.tsx` / `rtc.ts` | ✅ Web: `RTCPeerConnection` with STUN; set `EXPO_PUBLIC_TURN_*` for a TURN relay. Native needs react-native-webrtc |
| `payment.ts` | Edge Function creates a Razorpay Subscription; a Razorpay webhook verifies it and writes `subscriptions`/`payments` |
| `moderation.ts` | ✅ Tables done (insert-only RLS). Still to do: AI frame/text moderation |

Premium must be enforced on the server (in RLS and the matchmaking function), never just in the UI.

## Design

Green "Forest" theme (primary #0E9F6E, dark stage #07130E, amber accent), defined in src/theme/index.ts. Navigation is an app shell: a dark sidebar on desktop and bottom tabs on mobile. Both collapse or hide during a call so the stage gets the full screen.
