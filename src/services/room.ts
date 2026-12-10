// A real chat room: the private Realtime channel `room:<id>` that the two matched people share.
// Carries chat messages, typing, WebRTC signalling, and presence (to notice the other person leaving).
// Several parts of a screen use the same room (session, chat, call), so channels are shared and
// reference-counted.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { uid } from '@/data/names';
import { ChatMessage, MessageKind } from './types';
import { filterMessage } from './safetyFilter';

export type Signal =
  | { type: 'hello' }
  | { type: 'sdp'; sdp: { type: 'offer' | 'answer'; sdp: string } }
  | { type: 'ice'; candidate: Record<string, unknown> };

export interface RoomHandlers {
  onMessage?: (msg: ChatMessage) => void;
  onTyping?: (typing: boolean) => void;
  onSignal?: (signal: Signal) => void;
  /** The other person left (said bye, disconnected, or never showed up). */
  onLeave?: () => void;
}

const PEER_JOIN_TIMEOUT_MS = 15000;
const TYPING_SEND_EVERY_MS = 2000;
const TYPING_CLEAR_AFTER_MS = 4000;
const MESSAGE_KINDS: MessageKind[] = ['text', 'image', 'voice', 'sticker'];

interface Entry {
  channel: RealtimeChannel;
  ready: Promise<void>;
  listeners: Set<RoomHandlers>;
  myKey: string;
  peerSeen: boolean;
  left: boolean;
  timers: ReturnType<typeof setTimeout>[];
  typingClear: ReturnType<typeof setTimeout> | null;
  closeTimer: ReturnType<typeof setTimeout> | null;
  lastTypingSent: number;
}

const rooms = new Map<string, Entry>();

const emit = <K extends keyof RoomHandlers>(e: Entry, key: K, ...args: Parameters<NonNullable<RoomHandlers[K]>>) =>
  e.listeners.forEach((l) => (l[key] as ((...a: unknown[]) => void) | undefined)?.(...args));

const peerLeft = (e: Entry) => {
  if (e.left) return;
  e.left = true;
  emit(e, 'onTyping', false);
  emit(e, 'onLeave');
};

/** Never trust what the other side sends: rebuild the message from known fields only. */
function sanitize(raw: any, roomId: string): ChatMessage | null {
  if (!raw || !MESSAGE_KINDS.includes(raw.kind)) return null;
  // Media must live in this room's folder (Storage policies also enforce this on download).
  const mediaPath =
    typeof raw.mediaPath === 'string' && raw.mediaPath.startsWith(`${roomId}/`) && /^[\w-]+\/[\w.-]+$/.test(raw.mediaPath)
      ? raw.mediaPath
      : undefined;
  if ((raw.kind === 'image' || raw.kind === 'voice') && !mediaPath) return null;
  return {
    id: uid('m_'),
    from: 'stranger',
    kind: raw.kind,
    text: typeof raw.text === 'string' ? filterMessage(raw.text.slice(0, 2000)).text : undefined,
    sticker: typeof raw.sticker === 'string' ? raw.sticker.slice(0, 16) : undefined,
    durationSec: typeof raw.durationSec === 'number' ? Math.min(Math.max(0, raw.durationSec), 600) : undefined,
    mediaPath,
    createdAt: Date.now(),
  };
}

function open(roomId: string): Entry {
  const sb = supabase!;
  const myKey = uid('p_');
  const channel = sb.channel(`room:${roomId}`, {
    config: { private: true, broadcast: { self: false }, presence: { key: myKey } },
  });
  const entry: Entry = {
    channel,
    ready: Promise.resolve(),
    listeners: new Set(),
    myKey,
    peerSeen: false,
    left: false,
    timers: [],
    typingClear: null,
    closeTimer: null,
    lastTypingSent: 0,
  };

  channel
    .on('broadcast', { event: 'msg' }, ({ payload }) => {
      const m = sanitize(payload, roomId);
      if (!m) return;
      if (entry.typingClear) clearTimeout(entry.typingClear);
      emit(entry, 'onTyping', false);
      emit(entry, 'onMessage', m);
    })
    .on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (entry.typingClear) clearTimeout(entry.typingClear);
      const on = !!payload?.on;
      emit(entry, 'onTyping', on);
      if (on) entry.typingClear = setTimeout(() => emit(entry, 'onTyping', false), TYPING_CLEAR_AFTER_MS);
    })
    .on('broadcast', { event: 'signal' }, ({ payload }) => {
      if (payload && typeof payload.type === 'string') emit(entry, 'onSignal', payload as Signal);
    })
    .on('broadcast', { event: 'bye' }, () => peerLeft(entry))
    .on('presence', { event: 'sync' }, () => {
      const others = Object.keys(channel.presenceState()).filter((k) => k !== myKey);
      if (others.length) entry.peerSeen = true;
    })
    .on('presence', { event: 'leave' }, ({ key }) => {
      if (key !== myKey && entry.peerSeen) peerLeft(entry);
    });

  entry.ready = new Promise<void>((resolve) => {
    // Private channels authorize with the user's JWT; make sure Realtime has the current one.
    Promise.resolve(sb.realtime.setAuth()).catch(() => {});
    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ at: Date.now() });
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        if (__DEV__) console.warn(`[room] channel ${status}`);
        peerLeft(entry);
        resolve();
      }
    });
  });

  // If the other person never shows up (closed the tab right after matching), move on.
  entry.timers.push(setTimeout(() => !entry.peerSeen && peerLeft(entry), PEER_JOIN_TIMEOUT_MS));
  rooms.set(roomId, entry);
  return entry;
}

function send(entry: Entry, event: string, payload: object) {
  entry.ready.then(() => entry.channel.send({ type: 'broadcast', event, payload })).catch(() => {});
}

export interface RoomConnection {
  sendMessage: (m: ChatMessage) => void;
  /** Call on every keystroke; sends at most one "typing" event per 2s. */
  setTyping: (on: boolean) => void;
  signal: (s: Signal) => void;
  /** Tell the other person we're leaving and close the room on the server. */
  bye: () => void;
  dispose: () => void;
}

/** Joins (or shares) the room's channel. Call dispose() when done. */
export function joinRoom(roomId: string, handlers: RoomHandlers): RoomConnection {
  if (!supabase) throw new Error('Supabase is not configured');
  const entry = rooms.get(roomId) ?? open(roomId);
  // Rejoined while closing (e.g. a screen remounted): keep the channel.
  if (entry.closeTimer) {
    clearTimeout(entry.closeTimer);
    entry.closeTimer = null;
  }
  entry.listeners.add(handlers);
  if (entry.left) queueMicrotask(() => handlers.onLeave?.());
  let disposed = false;

  return {
    sendMessage: (m) => {
      const { kind, text, sticker, durationSec, mediaPath } = m;
      entry.lastTypingSent = 0;
      send(entry, 'msg', { kind, text: text === undefined ? undefined : filterMessage(text).text, sticker, durationSec, mediaPath });
    },
    setTyping: (on) => {
      const now = Date.now();
      if (on && now - entry.lastTypingSent < TYPING_SEND_EVERY_MS) return;
      entry.lastTypingSent = on ? now : 0;
      send(entry, 'typing', { on });
    },
    signal: (s) => send(entry, 'signal', s),
    bye: () => {
      if (!entry.left) send(entry, 'bye', {});
      supabase!.rpc('end_room', { p_room: roomId }).then(undefined, () => {});
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      entry.listeners.delete(handlers);
      if (entry.listeners.size > 0) return;
      // Last user of this room: give a pending "bye" a moment to go out, then close the channel.
      entry.closeTimer = setTimeout(() => {
        entry.timers.forEach(clearTimeout);
        if (entry.typingClear) clearTimeout(entry.typingClear);
        rooms.delete(roomId);
        supabase!.removeChannel(entry.channel);
      }, 800);
    },
  };
}
