// Chat engine. connectChat() uses the real room (Supabase Realtime broadcast) for real matches and
// falls back to a scripted stranger "bot" for mock matches.
import { ChatMessage, Stranger } from './types';
import { joinRoom } from './room';
import { GENERIC_REPLIES, KEYWORD_REPLIES, OPENERS, STICKERS } from '@/data/chatContent';
import { uid } from '@/data/names';

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export interface BotHandlers {
  onTyping: (typing: boolean) => void;
  onMessage: (msg: ChatMessage) => void;
  onLeave: () => void;
}

export function createStrangerBot(stranger: Stranger, h: BotHandlers, opts: { canLeave?: boolean } = {}) {
  const timers: ReturnType<typeof setTimeout>[] = [];
  let disposed = false;
  let userMsgCount = 0;
  // Some strangers leave after a while, just like real random chat.
  const patience = opts.canLeave === false ? Infinity : 4 + Math.floor(Math.random() * 10);

  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => !disposed && fn(), ms);
    timers.push(t);
  };

  const fill = (s: string) => s.replace('{city}', stranger.city ?? 'my city').replace('{state}', stranger.state ?? 'India');

  const say = (text: string, delay: number) => {
    later(() => h.onTyping(true), delay);
    later(() => {
      h.onTyping(false);
      if (text.startsWith('sticker:')) {
        h.onMessage({ id: uid('m_'), from: 'stranger', kind: 'sticker', sticker: text.slice(8), createdAt: Date.now() });
      } else {
        h.onMessage({ id: uid('m_'), from: 'stranger', kind: 'text', text: fill(text), createdAt: Date.now() });
      }
    }, delay + 700 + Math.min(text.length * 45, 2200));
  };

  // Opening line
  if (stranger.vibe !== 'shy' || Math.random() < 0.6) {
    say(pick(OPENERS[stranger.vibe]), 1200 + Math.random() * 1500);
  }

  return {
    onUserMessage(msg: ChatMessage) {
      if (disposed) return;
      userMsgCount += 1;
      if (userMsgCount > patience) {
        later(() => h.onLeave(), 1500 + Math.random() * 2500);
        return;
      }
      let reply: string;
      if (msg.kind === 'sticker') {
        reply = Math.random() < 0.5 ? `sticker:${pick(STICKERS)}` : pick(['haha 😂', 'lol', '😄']);
      } else if (msg.kind === 'image') {
        reply = pick(['nice pic! 📸', 'woah where is this?', 'haha cool']);
      } else if (msg.kind === 'voice') {
        reply = pick(['nice voice 😄', 'haha I heard that', 'can’t play it rn, I’m in class 😅']);
      } else {
        const text = msg.text ?? '';
        const rule = KEYWORD_REPLIES.find((r) => r.match.test(text));
        reply = rule ? pick(rule.replies) : pick(GENERIC_REPLIES);
      }
      say(reply, 600 + Math.random() * 1400);
      // Occasionally double-text
      if (Math.random() < 0.18) say(pick(GENERIC_REPLIES), 4500 + Math.random() * 2000);
    },
    dispose() {
      disposed = true;
      timers.forEach(clearTimeout);
    },
  };
}

export interface ChatConnection {
  onUserMessage: (msg: ChatMessage) => void;
  /** Tell the other person you're typing (no-op for the bot). */
  setTyping: (typing: boolean) => void;
  dispose: () => void;
}

/**
 * Connects a chat to the stranger. Real rooms don't call onLeave here: the match session watches
 * the room and ends the chat itself.
 */
export function connectChat(stranger: Stranger, h: BotHandlers, opts: { canLeave?: boolean } = {}): ChatConnection {
  if (stranger.roomId) {
    const room = joinRoom(stranger.roomId, { onMessage: h.onMessage, onTyping: h.onTyping });
    return { onUserMessage: (m) => room.sendMessage(m), setTyping: room.setTyping, dispose: room.dispose };
  }
  const bot = createStrangerBot(stranger, h, opts);
  return { ...bot, setTyping: () => {} };
}
