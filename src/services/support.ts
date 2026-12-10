// Support requests ("tickets"). Replaces the old support@/safety@/privacy@ emails.
// Users (guests included, via their anonymous session) create a ticket and see replies from the
// Talkiee team here; the team answers from the admin portal. Without Supabase it's a local mock.
import { useSyncExternalStore } from 'react';
import { ensureSession, supabase } from '@/lib/supabase';

export type SupportCategory = 'account' | 'billing' | 'safety' | 'privacy' | 'bug' | 'other';
export type TicketStatus = 'open' | 'answered' | 'resolved' | 'closed';

export const SUPPORT_CATEGORIES: { id: SupportCategory; label: string; icon: string; hint: string }[] = [
  { id: 'account', label: 'Account & login', icon: 'user', hint: 'OTP, sign-in, profile, ban appeals' },
  { id: 'billing', label: 'Payments & Premium', icon: 'credit-card', hint: 'Charged but no Premium, refunds' },
  { id: 'safety', label: 'Safety issue', icon: 'shield', hint: 'Abuse, scams, someone underage' },
  { id: 'privacy', label: 'Privacy & data', icon: 'lock', hint: 'Access or delete your data' },
  { id: 'bug', label: 'Something broken', icon: 'tool', hint: 'Camera, mic, chat not working' },
  { id: 'other', label: 'Something else', icon: 'help-circle', hint: 'Anything else' },
];

export const STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Waiting for our team',
  answered: 'Replied',
  resolved: 'Resolved',
  closed: 'Closed',
};

export interface SupportTicket {
  id: string;
  ticket: string;
  category: SupportCategory;
  subject: string;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  /** The team replied after the user last opened the ticket. */
  unread: boolean;
}

export interface SupportMessage {
  id: string;
  sender: 'user' | 'admin';
  body: string;
  createdAt: string;
}

export class SupportError extends Error {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type TicketRow = {
  id: string;
  ticket: string;
  category: SupportCategory;
  subject: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  last_admin_at: string | null;
  user_seen_at: string;
};

const toTicket = (r: TicketRow): SupportTicket => ({
  id: r.id,
  ticket: r.ticket,
  category: r.category,
  subject: r.subject,
  status: r.status,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  unread: !!r.last_admin_at && r.last_admin_at > r.user_seen_at,
});

function friendly(error: { message?: string; hint?: string | null }, fallback: string) {
  if (error.hint === 'talkiee_rate_limited') return new SupportError('You’ve sent a lot of requests in the last hour. Please wait a bit and try again.');
  if (error.hint === 'talkiee_ticket_closed') return new SupportError('This request is closed. Please start a new one.');
  return new SupportError(fallback);
}

// ---- Mock (no Supabase configured) ----
const mockTickets: SupportTicket[] = [];
const mockMessages: Record<string, SupportMessage[]> = {};

export const supportService = {
  async create(input: { category: SupportCategory; subject: string; message: string; contact?: string; handle?: string }) {
    if (!supabase) {
      await wait(600);
      const now = new Date().toISOString();
      const t: SupportTicket = { id: String(Date.now()), ticket: 'SR-' + Math.floor(100000 + Math.random() * 900000), category: input.category, subject: input.subject.trim(), status: 'open', createdAt: now, updatedAt: now, unread: false };
      mockTickets.unshift(t);
      mockMessages[t.id] = [{ id: 'm' + Date.now(), sender: 'user', body: input.message.trim(), createdAt: now }];
      return t;
    }
    await ensureSession();
    const { data, error } = await supabase.rpc('create_support_ticket', {
      p_category: input.category,
      p_subject: input.subject.trim().slice(0, 120),
      p_message: input.message.trim().slice(0, 4000),
      p_contact: input.contact?.trim().slice(0, 200) || null,
      p_handle: input.handle ?? null,
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row) throw friendly(error ?? {}, 'Could not send your request. Please try again.');
    return row as { id: string; ticket: string };
  },

  /** The current session's tickets, newest first. Empty if there is no session yet. */
  async list(): Promise<SupportTicket[]> {
    if (!supabase) return [...mockTickets];
    const { data: session } = await supabase.auth.getSession();
    if (!session.session) return [];
    const { data, error } = await supabase
      .from('support_tickets')
      .select('id, ticket, category, subject, status, created_at, updated_at, last_admin_at, user_seen_at')
      .eq('user_id', session.session.user.id)
      .order('updated_at', { ascending: false })
      .limit(50);
    if (error) throw new SupportError('Could not load your requests.');
    return (data as TicketRow[]).map(toTicket);
  },

  async get(id: string): Promise<{ ticket: SupportTicket; messages: SupportMessage[] } | null> {
    if (!supabase) {
      const t = mockTickets.find((x) => x.id === id);
      return t ? { ticket: t, messages: mockMessages[id] ?? [] } : null;
    }
    const [{ data: t, error }, { data: msgs }] = await Promise.all([
      supabase.from('support_tickets').select('id, ticket, category, subject, status, created_at, updated_at, last_admin_at, user_seen_at').eq('id', id).maybeSingle(),
      supabase.from('support_messages').select('id, sender, body, created_at').eq('ticket_id', id).order('created_at'),
    ]);
    if (error) throw new SupportError('Could not load this request.');
    if (!t) return null;
    const ticket = toTicket(t as TicketRow);
    if (ticket.unread) void supabase.rpc('mark_support_ticket_seen', { p_ticket: id }).then(() => refreshSupportUnread(), () => {});
    return {
      ticket: { ...ticket, unread: false },
      messages: (msgs ?? []).map((m: any) => ({ id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at })),
    };
  },

  async reply(id: string, body: string) {
    if (!supabase) {
      await wait(400);
      (mockMessages[id] ??= []).push({ id: 'm' + Date.now(), sender: 'user', body: body.trim(), createdAt: new Date().toISOString() });
      return;
    }
    const { error } = await supabase.rpc('reply_support_ticket', { p_ticket: id, p_body: body.trim().slice(0, 4000) });
    if (error) throw friendly(error, 'Could not send your reply. Please try again.');
  },
};

// ---- Unread replies badge ----
// How many of this person's requests have a team reply they haven't opened yet. Polled every
// minute while the app is open; never creates a session (visitors who never chatted have none).
let unreadCount = 0;
const unreadListeners = new Set<() => void>();
let unreadTimer: ReturnType<typeof setInterval> | null = null;

export async function refreshSupportUnread() {
  if (!supabase) return;
  try {
    const { data: session } = await supabase.auth.getSession();
    let n = 0;
    if (session.session) {
      const { data } = await supabase
        .from('support_tickets')
        .select('last_admin_at, user_seen_at')
        .eq('user_id', session.session.user.id)
        .not('last_admin_at', 'is', null)
        .limit(50);
      n = (data ?? []).filter((r: any) => r.last_admin_at > r.user_seen_at).length;
    }
    if (n !== unreadCount) {
      unreadCount = n;
      unreadListeners.forEach((l) => l());
    }
  } catch {
    // offline: keep the last value
  }
}

function subscribeUnread(l: () => void) {
  unreadListeners.add(l);
  if (!unreadTimer) {
    void refreshSupportUnread();
    unreadTimer = setInterval(refreshSupportUnread, 60000);
  }
  return () => {
    unreadListeners.delete(l);
    if (!unreadListeners.size && unreadTimer) {
      clearInterval(unreadTimer);
      unreadTimer = null;
    }
  };
}

/** Number of support requests with an unread reply from the Talkiee team. */
export function useSupportUnread(): number {
  return useSyncExternalStore(subscribeUnread, () => unreadCount, () => unreadCount);
}
