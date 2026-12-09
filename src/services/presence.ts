// MOCK presence service.
// Supabase later: a Realtime Presence channel ("lobby") where every open tab tracks itself;
// count = Object.keys(channel.presenceState()).length.

type Listener = (count: number) => void;

let count = 2800 + Math.floor(Math.random() * 900);
const listeners = new Set<Listener>();
let timer: ReturnType<typeof setInterval> | null = null;

function tick() {
  const hour = new Date().getHours();
  // Busier in the evening IST.
  const target = hour >= 19 || hour <= 1 ? 4200 : hour >= 9 ? 3100 : 1700;
  const drift = (target - count) * 0.05;
  count = Math.max(800, Math.round(count + drift + (Math.random() - 0.5) * 60));
  listeners.forEach((l) => l(count));
}

export const presenceService = {
  current: () => count,
  subscribe(listener: Listener) {
    listeners.add(listener);
    if (!timer) timer = setInterval(tick, 3500);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  },
};
