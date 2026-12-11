// Growth helpers (web):
// - Attribution: remembers the campaign link (utm_*, ?ref=) a browser first arrived with and links
//   it to every Talkiee user that browser becomes (guest or signed in), so the admin portal can show
//   which ads and invites bring people who chat and pay.
// - Invites: the signed-in user's invite code and stats (1 day of Premium per friend who chats).
// - Reminders: the daily 9 pm "Talkiee Hour" Web Push reminder.
// All of it is a no-op on native and without Supabase.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { ensureSession, supabase } from '@/lib/supabase';

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const VISITOR_KEY = 'talkiee-visitor';
const RECORDED_KEY = 'talkiee-visit-recorded';
const LINKED_KEY = 'talkiee-attributed';

/** Public half of the Web Push key pair. The private half is the VAPID_PRIVATE_KEY function secret. */
const VAPID_PUBLIC_KEY = 'BCjtyIh2IPI6osk0m-hcbLMnYHE3c1w100a_Jb9fmppM13Me-R8NiG71EUKEX4eAz9AErtlTij3Xh7x6YpW3V1Q';

function store(): Storage | null {
  try {
    return web ? window.localStorage : null;
  } catch {
    return null; // storage blocked (private mode on some browsers)
  }
}

function visitorId(): string | null {
  const ls = store();
  if (!ls) return null;
  let id = ls.getItem(VISITOR_KEY);
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    id = `v_${rnd.replace(/[^A-Za-z0-9]/g, '').slice(0, 30)}`;
    ls.setItem(VISITOR_KEY, id);
  }
  return id;
}

async function recordVisit() {
  const ls = store();
  const id = visitorId();
  if (!supabase || !ls || !id || ls.getItem(RECORDED_KEY)) return;
  const q = new URLSearchParams(window.location.search);
  let referrer: string | null = null;
  try {
    if (document.referrer && new URL(document.referrer).host !== window.location.host) referrer = document.referrer;
  } catch {
    // ignore a malformed referrer
  }
  const { error } = await supabase.rpc('record_visit', {
    p_visitor: id,
    p_source: q.get('utm_source'),
    p_medium: q.get('utm_medium'),
    p_campaign: q.get('utm_campaign'),
    p_content: q.get('utm_content'),
    p_referrer: referrer,
    p_path: window.location.pathname,
    p_ref: q.get('ref'),
  });
  if (!error) ls.setItem(RECORDED_KEY, '1');
}

async function linkUser(userId: string) {
  const ls = store();
  const id = visitorId();
  if (!supabase || !ls || !id) return;
  const linked = (ls.getItem(LINKED_KEY) ?? '').split(',').filter(Boolean);
  if (linked.includes(userId)) return;
  await recordVisit(); // the visit must exist first
  const { error } = await supabase.rpc('record_attribution', { p_visitor: id });
  if (!error) ls.setItem(LINKED_KEY, [...linked, userId].slice(-10).join(','));
}

let started = false;
/** Call once at app start (web). */
export function initGrowth() {
  if (!web || !supabase || started) return;
  started = true;
  void recordVisit().catch(() => {});
  supabase.auth.onAuthStateChange((event, session) => {
    if (!session?.user || (event !== 'SIGNED_IN' && event !== 'INITIAL_SESSION')) return;
    const uid = session.user.id;
    // Deferred: Supabase advises against other calls synchronously inside this callback.
    setTimeout(() => void linkUser(uid).catch(() => {}), 0);
  });
}

// ---------------------------------------------------------------------------
// Invites
// ---------------------------------------------------------------------------
export interface MyReferral {
  code: string;
  joined: number;
  qualified: number;
  daysEarned: number;
  thisMonth: number;
  monthlyCap: number;
}

export async function fetchMyReferral(): Promise<MyReferral> {
  if (!supabase) return { code: 'DEMO123', joined: 0, qualified: 0, daysEarned: 0, thisMonth: 0, monthlyCap: 10 };
  const { data, error } = await supabase.rpc('my_referral');
  if (error || !data) throw new Error('Could not load your invite link. Please try again.');
  return {
    code: data.code,
    joined: data.joined ?? 0,
    qualified: data.qualified ?? 0,
    daysEarned: data.days_earned ?? 0,
    thisMonth: data.this_month ?? 0,
    monthlyCap: data.monthly_cap ?? 10,
  };
}

export function inviteLink(code: string) {
  const origin = web ? window.location.origin : 'https://talkiee-phi.vercel.app';
  return `${origin}/?ref=${encodeURIComponent(code)}`;
}

// ---------------------------------------------------------------------------
// Talkiee Hour (9-11 pm IST) and reminders
// ---------------------------------------------------------------------------
/** Hour of the day in India (0-23), whatever the device's time zone. */
export function istHour(now = new Date()) {
  return Math.floor(((now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440) / 60);
}

export const isTalkieeHour = (now = new Date()) => {
  const h = istHour(now);
  return h >= 21 && h < 23;
};

/** True while the clock is in Talkiee Hour; re-checked every minute. */
export function useTalkieeHour() {
  const [on, setOn] = useState(isTalkieeHour);
  useEffect(() => {
    const t = setInterval(() => setOn(isTalkieeHour()), 60000);
    return () => clearInterval(t);
  }, []);
  return on;
}

export type ReminderState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on' | 'busy';

const isIos = () => web && /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

function pushSupported() {
  return web && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

let reminder: ReminderState = 'off';
const listeners = new Set<() => void>();
const setReminder = (s: ReminderState) => {
  reminder = s;
  listeners.forEach((l) => l());
};

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

let checked = false;
async function checkReminder() {
  if (checked) return;
  checked = true;
  if (!pushSupported()) return setReminder(isIos() && !isStandalone() ? 'ios-install' : 'unsupported');
  if (Notification.permission === 'denied') return setReminder('denied');
  try {
    setReminder((await currentSubscription()) ? 'on' : 'off');
  } catch {
    setReminder('off');
  }
}

export function useReminder(): ReminderState {
  useEffect(() => {
    void checkReminder();
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => reminder,
    () => reminder,
  );
}

function keyBytes(base64url: string) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Asks for notification permission and saves this browser for the 9 pm reminder. */
export async function enableReminder(): Promise<ReminderState> {
  if (!pushSupported()) {
    const s: ReminderState = isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
    setReminder(s);
    return s;
  }
  setReminder('busy');
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setReminder(permission === 'denied' ? 'denied' : 'off');
      return reminder;
    }
    const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
    const json = sub.toJSON();
    if (supabase) {
      await ensureSession();
      const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_p256dh: json.keys?.p256dh, p_auth: json.keys?.auth });
      if (error) throw error;
    }
    setReminder('on');
  } catch {
    setReminder('off');
    throw new Error('Could not turn on reminders. Please try again.');
  }
  return reminder;
}

export async function disableReminder() {
  if (!pushSupported()) return;
  setReminder('busy');
  try {
    const sub = await currentSubscription();
    if (sub) {
      if (supabase) await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } finally {
    setReminder('off');
  }
}
