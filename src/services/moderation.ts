// MOCK reports & feedback.
// Supabase later: insert into `reports` / `feedback` tables (RLS: insert-only for anon + authed).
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

export const moderationService = {
  async report(_payload: ReportPayload) {
    await wait(700);
    return { ok: true, ticket: 'TK-' + Math.floor(100000 + Math.random() * 900000) };
  },
  async feedback(_payload: { kind: string; message: string; contact?: string }) {
    await wait(700);
    return { ok: true };
  },
};
