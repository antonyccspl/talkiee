// Profiles live in the `profiles` table (one row per auth user, created by a DB trigger on sign-up).
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Gender, UserProfile } from './types';

interface ProfileRow {
  id: string;
  phone: string | null;
  display_name: string;
  gender: Gender | null;
  state: string | null;
  city: string | null;
  languages: string[];
  created_at: string;
}

/** Supabase stores phones without "+" (e.g. 919876543210); the app uses E.164 (+919876543210). */
export const toE164 = (phone?: string | null) => (phone ? `+${phone.replace(/^\+/, '')}` : '');

const fromRow = (row: ProfileRow, user: User): UserProfile => ({
  id: row.id,
  phone: toE164(row.phone ?? user.phone),
  displayName: row.display_name,
  gender: row.gender ?? undefined,
  state: row.state ?? undefined,
  city: row.city ?? undefined,
  languages: row.languages,
  createdAt: new Date(row.created_at).getTime(),
});

type EditablePatch = Partial<Pick<UserProfile, 'displayName' | 'gender' | 'state' | 'city' | 'languages'>>;

const toRow = (p: EditablePatch) => {
  const row: Record<string, unknown> = {};
  if (p.displayName !== undefined) row.display_name = p.displayName;
  if ('gender' in p) row.gender = p.gender ?? null;
  if ('state' in p) row.state = p.state ?? null;
  if ('city' in p) row.city = p.city ?? null;
  if (p.languages !== undefined) row.languages = p.languages;
  return row;
};

// Profile edits arrive per keystroke (account screen), so writes are merged and debounced.
let pending: EditablePatch = {};
let pendingUserId: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

export const profileService = {
  /** Loads the signed-in user's profile row. */
  async load(user: User): Promise<UserProfile> {
    if (!supabase) throw new Error('Supabase is not configured');
    const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    if (error) throw error;
    return fromRow(data as ProfileRow, user);
  },

  /** Saves a profile patch to the database shortly after the last edit. No-op without Supabase. */
  queueSave(userId: string, patch: EditablePatch, onError: (message: string) => void) {
    if (!supabase) return;
    if (pendingUserId !== userId) pending = {};
    pendingUserId = userId;
    pending = { ...pending, ...patch };
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      const row = toRow(pending);
      pending = {};
      timer = null;
      if (!Object.keys(row).length) return;
      const { error } = await supabase!.from('profiles').update(row).eq('id', userId);
      if (error) onError('Could not save your profile. Check your connection and try again.');
    }, 600);
  },
};
