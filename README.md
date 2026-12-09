# Talkiee

Anonymous text, voice and video chat with strangers across India. This is a web-first build made with Expo (React Native + react-native-web), so a native Android/iOS app can be added later from the same code.

> **Status: UI prototype with mock data.** There is no backend yet. Matching, strangers, OTP, payments and reports are simulated in `src/services/`. Supabase comes next.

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
  services/       mock backends + shared types  ← swap these for Supabase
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
| `auth.ts` | `supabase.auth.signInWithOtp({ phone })` / `verifyOtp({ type: 'sms' })`, with MSG91 or Twilio as the SMS provider |
| `presence.ts` | Realtime Presence channel for the online count |
| `match.ts` | `match_queue` table + an RPC/Edge Function that pairs users atomically into `rooms` |
| `chat.ts` | Realtime broadcast on the room channel (messages + typing) |
| `media.tsx` | WebRTC `RTCPeerConnection`, signalling over Realtime, plus a TURN server (e.g. Cloudflare/Twilio) |
| `payment.ts` | Edge Function creates a Razorpay Subscription; a Razorpay webhook verifies it and writes `subscriptions`/`payments` |
| `moderation.ts` | `reports` / `feedback` tables (insert-only RLS), plus an AI frame/text moderation service |

Premium must be enforced on the server (in RLS and the matchmaking function), never just in the UI.

## Design

Green "Forest" theme (primary #0E9F6E, dark stage #07130E, amber accent), defined in src/theme/index.ts. Navigation is an app shell: a dark sidebar on desktop and bottom tabs on mobile. Both collapse or hide during a call so the stage gets the full screen.
