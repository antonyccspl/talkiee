// Live activity for the home page: people in each chat mode right now, and the latest chats
// (from the public_activity() database function). Polled while something is showing it.
// Without Supabase it's a simulation, like the online count.
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import { INDIAN_STATES } from '@/data/india';
import { randomHandle } from '@/data/names';
import { ChatMode } from './types';

export interface ActivityEvent {
  mode: ChatMode;
  handle: string;
  state: string | null;
  at: string;
}

export interface Activity {
  modes: Record<ChatMode, number>;
  recent: ActivityEvent[];
  loaded: boolean;
}

const MODES: ChatMode[] = ['text', 'voice', 'video'];
const POLL_MS = 15000;

let current: Activity = { modes: { text: 0, voice: 0, video: 0 }, recent: [], loaded: false };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function set(next: Activity) {
  current = next;
  listeners.forEach((l) => l());
}

function mockActivity(): Activity {
  const recent = Array.from({ length: 6 }, (_, i) => {
    const st = INDIAN_STATES[Math.floor(Math.random() * INDIAN_STATES.length)];
    return { mode: MODES[Math.floor(Math.random() * 3)], handle: randomHandle(), state: st.name, at: new Date(Date.now() - i * 40000).toISOString() };
  });
  return { modes: { text: 1200 + Math.floor(Math.random() * 200), voice: 700, video: 900 }, recent, loaded: true };
}

async function poll() {
  if (!supabase) return set(mockActivity());
  const { data, error } = await supabase.rpc('public_activity');
  if (error || !data) return;
  const modes = { text: 0, voice: 0, video: 0, ...(data.modes ?? {}) } as Record<ChatMode, number>;
  const recent = ((data.recent ?? []) as ActivityEvent[]).filter((e) => MODES.includes(e.mode));
  set({ modes, recent, loaded: true });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  if (!timer) {
    void poll();
    timer = setInterval(poll, POLL_MS);
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
};

export function useActivity(): Activity {
  const a = useSyncExternalStore(subscribe, () => current, () => current);
  // Refresh straight away when a page showing it opens (the interval may be mid-wait).
  useEffect(() => {
    void poll();
  }, []);
  return a;
}

/** "just now", "3 min ago", "2 h ago" */
export function timeAgo(iso: string, now: number) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.round(mins / 60)} h ago`;
}
