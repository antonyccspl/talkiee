// MOCK matchmaking.
// Supabase later: insert into `match_queue` (mode, prefs, premium) and call an RPC / Edge Function
// that atomically pairs two waiting rows and creates a `rooms` row; both clients subscribe to the
// room via Realtime. Video/voice then do WebRTC signalling over that Realtime channel.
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
export function findMatch(opts: MatchOptions) {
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
