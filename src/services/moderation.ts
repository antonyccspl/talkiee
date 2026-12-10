// Reports & feedback go to insert-only tables (`reports`, `feedback`): clients can't read them back.
// Without Supabase configured this falls back to a mock.
import { supabase } from '@/lib/supabase';
import { ReportPayload, ReportReason } from './types';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const REPORT_REASONS: { id: ReportReason; label: string; icon: string }[] = [
  { id: 'nudity', label: 'Nudity or sexual content', icon: 'eye-off' },
  { id: 'underage', label: 'Appears to be under 18', icon: 'alert-triangle' },
  { id: 'harassment', label: 'Harassment or bullying', icon: 'frown' },
  { id: 'hate', label: 'Hate speech', icon: 'slash' },
  { id: 'scam', label: 'Scam / asking for money or UPI', icon: 'credit-card' },
  { id: 'spam', label: 'Spam or advertising', icon: 'volume-x' },
  { id: 'other', label: 'Something else', icon: 'more-horizontal' },
];

// The ticket is made on the client because insert-only RLS means the row can't be read back.
const newTicket = () => 'TK-' + Math.floor(100000 + Math.random() * 900000);

export class ModerationError extends Error {}

export const moderationService = {
  async report(payload: ReportPayload) {
    const ticket = newTicket();
    if (supabase) {
      const { error } = await supabase.from('reports').insert({
        ticket,
        reporter_guest_id: payload.reporterGuestId ?? null,
        stranger_id: payload.strangerId,
        stranger_handle: payload.strangerHandle,
        mode: payload.mode,
        reason: payload.reason,
        details: payload.details?.trim().slice(0, 1000) || null,
      });
      if (error) throw new ModerationError('Could not send your report. Please try again.');
      return { ok: true, ticket };
    }
    await wait(700);
    return { ok: true, ticket };
  },

  /**
   * Blocks the other person in a real chat on the server (by user, so a new guest name doesn't help).
   * strangerId is the room id for real matches; mock ids are ignored (the local handle block covers them).
   */
  async blockPeer(strangerId: string) {
    if (!supabase || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(strangerId)) return;
    const { error } = await supabase.rpc('block_room_peer', { p_room: strangerId });
    if (error && __DEV__) console.warn('[moderation] block failed', error);
  },

  async feedback(payload: { kind: string; message: string; contact?: string }) {
    if (supabase) {
      const { error } = await supabase.from('feedback').insert({
        kind: payload.kind,
        message: payload.message.trim().slice(0, 2000),
        contact: payload.contact?.trim().slice(0, 200) || null,
      });
      if (error) throw new ModerationError('Could not send your feedback. Please try again.');
      return { ok: true };
    }
    await wait(700);
    return { ok: true };
  },
};
