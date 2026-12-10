// Matchmaking.
// With Supabase: poll the find_match() RPC, which pairs people atomically in Postgres and creates a
// `rooms` row (see supabase/migrations). Premium filters/priority are enforced there.
// Without Supabase: a mock that invents a stranger after a short delay.
import { ensureSession, supabase } from '@/lib/supabase';
import { ChatMode, Gender, MatchPreferences, Stranger } from './types';
import { INDIAN_STATES, INTERESTS, LANGUAGES } from '@/data/india';
import { colorFor, randomHandle, uid } from '@/data/names';

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const sample = <T,>(arr: T[], n: number) => [...arr].sort(() => Math.random() - 0.5).slice(0, n);

const STATE_LANG: Record<string, string> = {
  'Tamil Nadu': 'Tamil', Kerala: 'Malayalam', Karnataka: 'Kannada', 'Andhra Pradesh': 'Telugu', Telangana: 'Telugu',
  'West Bengal': 'Bengali', Maharashtra: 'Marathi', Gujarat: 'Gujarati', Punjab: 'Punjabi', Odisha: 'Odia',
};

export interface MatchOptions {
  mode: ChatMode;
  prefs: MatchPreferences;
  premium: boolean;
  myState?: string;
  /** Name shown to the stranger. */
  handle: string;
  /** Handles this user blocked: never matched again (checked on the server too). */
  blocked: string[];
}

/** The server refused to start a chat; the message says why and can be shown as-is. */
export class MatchRefusedError extends Error {}
/** The user is banned or suspended. */
export class BannedError extends MatchRefusedError {}
/** Too many new chats in a minute (skip spam): try again shortly. */
export class SlowDownError extends MatchRefusedError {}

export interface MatchSearch {
  promise: Promise<Stranger>;
  cancel: () => void;
}

function makeStranger({ prefs, premium, myState }: MatchOptions): Stranger {
  let gender: Gender = Math.random() < 0.56 ? 'male' : Math.random() < 0.95 ? 'female' : 'other';
  if (premium && prefs.gender !== 'everyone') gender = prefs.gender;

  let stateObj = pick(INDIAN_STATES);
  if (premium && prefs.location === 'nearby' && myState) {
    stateObj = INDIAN_STATES.find((s) => s.name === myState) ?? stateObj;
  }

  const langs = new Set<string>(['English']);
  if (STATE_LANG[stateObj.name]) langs.add(STATE_LANG[stateObj.name]);
  if (Math.random() < 0.7) langs.add('Hindi');
  if (premium && prefs.languages.length) langs.add(pick(prefs.languages));

  const interests = sample(INTERESTS, 3);
  if (premium && prefs.interests.length) interests[0] = pick(prefs.interests);

  const handle = randomHandle();
  return {
    id: uid('str_'),
    handle,
    gender,
    state: stateObj.name,
    city: pick(stateObj.cities),
    languages: [...langs].filter((l) => LANGUAGES.includes(l)),
    interests: [...new Set(interests)],
    avatarColor: colorFor(handle),
    vibe: pick(['chatty', 'shy', 'funny', 'curious'] as const),
  };
}

/** Returns a cancellable search. Premium users get matched faster (priority queue). */
export function findMatch(opts: MatchOptions): MatchSearch {
  return supabase ? findRealMatch(opts) : findMockMatch(opts);
}

const POLL_MS = 2000;

interface MatchRow {
  room_id: string;
  is_initiator: boolean;
  handle: string;
  gender: Gender | null;
  state: string | null;
  city: string | null;
  languages: string[] | null;
  interests: string[] | null;
}

const toStranger = (r: MatchRow): Stranger => ({
  id: r.room_id,
  roomId: r.room_id,
  initiator: r.is_initiator,
  handle: r.handle,
  gender: r.gender ?? undefined,
  state: r.state ?? undefined,
  city: r.city ?? undefined,
  languages: r.languages ?? [],
  interests: r.interests ?? [],
  avatarColor: colorFor(r.handle),
  vibe: 'chatty',
});

function findRealMatch(opts: MatchOptions): MatchSearch {
  const sb = supabase!;
  const ticket = uid('tk_');
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const promise = new Promise<Stranger>((resolve, reject) => {
    const poll = async () => {
      if (cancelled) return;
      try {
        await ensureSession();
        const { data, error } = await sb.rpc('find_match', {
          p_ticket: ticket,
          p_mode: opts.mode,
          p_handle: opts.handle,
          p_interests: opts.prefs.interests,
          p_want_gender: opts.prefs.gender,
          p_want_nearby: opts.prefs.location === 'nearby',
          p_want_languages: opts.prefs.languages,
          p_blocked: opts.blocked,
        });
        if (error) throw error;
        const row = (data as MatchRow[] | null)?.[0];
        if (row) {
          // Matched just as the user cancelled: close the room so the other side moves on.
          if (cancelled) sb.rpc('end_room', { p_room: row.room_id }).then(undefined, () => {});
          else resolve(toStranger(row));
          return;
        }
        // This poll re-queued us after cancel() already left the queue: leave again.
        if (cancelled) sb.rpc('leave_queue').then(undefined, () => {});
      } catch (e: any) {
        if (e?.hint === 'talkiee_banned' || e?.message === 'banned') {
          cancelled = true;
          return reject(new BannedError('Your account can’t start chats right now. If you think this is a mistake, contact support from Help → Contact support.'));
        }
        if (e?.hint === 'talkiee_slow_down' || e?.message === 'slow down') {
          cancelled = true;
          return reject(new SlowDownError('You’re skipping very fast. Take a short break and try again in a minute.'));
        }
        if (__DEV__) console.warn('[match] find_match failed', e);
      }
      if (!cancelled) timer = setTimeout(poll, POLL_MS);
    };
    poll();
  });

  return {
    promise,
    cancel() {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(timer);
      sb.rpc('leave_queue').then(undefined, () => {});
    },
  };
}

function findMockMatch(opts: MatchOptions): MatchSearch {
  let timer: ReturnType<typeof setTimeout>;
  let cancelled = false;
  const filtered = opts.premium && (opts.prefs.gender !== 'everyone' || opts.prefs.location === 'nearby');
  const base = opts.premium ? 900 : 1600;
  const delay = base + Math.random() * (filtered ? 2600 : 1800);

  const promise = new Promise<Stranger>((resolve, reject) => {
    timer = setTimeout(() => {
      if (cancelled) return reject(new Error('cancelled'));
      resolve(makeStranger(opts));
    }, delay);
  });

  return {
    promise,
    cancel() {
      cancelled = true;
      clearTimeout(timer);
    },
  };
}
