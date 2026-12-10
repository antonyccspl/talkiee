// Online count.
// With Supabase: a Realtime Presence channel ("online") where every open tab that shows the count
// tracks itself; count = number of presence keys. Without Supabase: a simulated count.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { uid } from '@/data/names';

type Listener = (count: number) => void;

// Real mode starts at 1 (this tab) until the first presence sync arrives.
let count = supabase ? 1 : 2800 + Math.floor(Math.random() * 900);
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l(count));

// ---- Real (Supabase Realtime Presence) ----
let channel: RealtimeChannel | null = null;
const presenceKey = uid('tab_'); // one key per open tab

function joinChannel() {
  if (!supabase || channel) return;
  channel = supabase.channel('online', { config: { presence: { key: presenceKey } } });
  channel
    .on('presence', { event: 'sync' }, () => {
      count = Math.max(1, Object.keys(channel?.presenceState() ?? {}).length);
      notify();
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') await channel?.track({ online_at: new Date().toISOString() });
    });
}

function leaveChannel() {
  if (!supabase || !channel) return;
  supabase.removeChannel(channel);
  channel = null;
}

// ---- Mock ----
let timer: ReturnType<typeof setInterval> | null = null;

function tick() {
  const hour = new Date().getHours();
  // Busier in the evening IST.
  const target = hour >= 19 || hour <= 1 ? 4200 : hour >= 9 ? 3100 : 1700;
  const drift = (target - count) * 0.05;
  count = Math.max(800, Math.round(count + drift + (Math.random() - 0.5) * 60));
  notify();
}

export const presenceService = {
  current: () => count,
  subscribe(listener: Listener) {
    listeners.add(listener);
    if (supabase) joinChannel();
    else if (!timer) timer = setInterval(tick, 3500);
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      leaveChannel();
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  },
};
