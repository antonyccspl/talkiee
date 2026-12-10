// Phone-OTP auth.
// With Supabase configured: real SMS OTP via supabase.auth (Twilio is set up in the Supabase dashboard).
// Without it: a mock where the OTP is always MOCK_OTP, so the UI still works as a demo.
import type { AuthError as SupabaseAuthError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { UserProfile } from './types';
import { profileService } from './profile';
import { uid } from '@/data/names';

export const MOCK_OTP = '123456';
export const isMockAuth = !supabase;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function normalizeIndianPhone(input: string) {
  const digits = input.replace(/\D/g, '');
  const local = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return local;
}

export function isValidIndianMobile(local: string) {
  return /^[6-9]\d{9}$/.test(local);
}

export class AuthError extends Error {}

/** Turns Supabase auth errors into messages a user can act on. */
function friendly(error: SupabaseAuthError, step: 'send' | 'verify'): string {
  const code = (error as { code?: string }).code ?? '';
  if (error.status === 429 || code.includes('rate_limit')) return 'Too many attempts. Please wait a minute and try again.';
  if (code === 'otp_expired') return 'That OTP has expired. Tap Resend to get a new one.';
  if (code === 'phone_provider_disabled' || code === 'sms_send_failed') {
    return 'We could not send the SMS right now. Please try again in a few minutes.';
  }
  if (__DEV__) console.warn(`[auth] ${step} failed`, error);
  return step === 'send' ? 'Could not send OTP. Please try again.' : 'That OTP is incorrect. Please try again.';
}

export const authService = {
  async sendOtp(localNumber: string) {
    if (!isValidIndianMobile(localNumber)) throw new AuthError('Enter a valid 10-digit Indian mobile number.');
    const phone = `+91${localNumber}`;
    if (supabase) {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) throw new AuthError(friendly(error, 'send'));
      return { phone, resendAfterSec: 60 }; // Supabase allows one SMS per number per 60s
    }
    await wait(900);
    return { phone, resendAfterSec: 30 };
  },

  async verifyOtp(phone: string, code: string, existing?: UserProfile | null): Promise<UserProfile> {
    if (supabase) {
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' });
      if (error || !data.user) throw new AuthError(error ? friendly(error, 'verify') : 'Verification failed.');
      return profileService.load(data.user);
    }
    await wait(1000);
    if (code !== MOCK_OTP) throw new AuthError('That OTP is incorrect. Please try again.');
    if (existing && existing.phone === phone) return existing;
    return { id: uid('usr_'), phone, displayName: '', languages: ['English', 'Hindi'], createdAt: Date.now() };
  },

  async signOut() {
    if (supabase) {
      await supabase.auth.signOut();
      return;
    }
    await wait(300);
  },

  /** Permanently deletes the signed-in account (server-side, via the delete_my_account function). */
  async deleteAccount() {
    if (supabase) {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw new AuthError('Could not delete your account. Please try again.');
      // The user no longer exists on the server, so just drop the local session.
      await supabase.auth.signOut({ scope: 'local' });
      return;
    }
    await wait(500);
  },
};

export const maskPhone = (phone: string) => phone.replace(/^(\+91)(\d{2})\d{5}(\d{3})$/, '$1 $2•••••$3');
