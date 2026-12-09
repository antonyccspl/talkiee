// MOCK phone-OTP auth.
// Supabase later:
//   sendOtp   -> supabase.auth.signInWithOtp({ phone })            (SMS provider: MSG91 / Twilio)
//   verifyOtp -> supabase.auth.verifyOtp({ phone, token, type: 'sms' })
//   signOut   -> supabase.auth.signOut()
import { UserProfile } from './types';
import { uid } from '@/data/names';

export const MOCK_OTP = '123456';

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

export const authService = {
  async sendOtp(localNumber: string) {
    await wait(900);
    if (!isValidIndianMobile(localNumber)) throw new AuthError('Enter a valid 10-digit Indian mobile number.');
    return { phone: `+91${localNumber}`, resendAfterSec: 30 };
  },

  async verifyOtp(phone: string, code: string, existing?: UserProfile | null): Promise<UserProfile> {
    await wait(1000);
    if (code !== MOCK_OTP) throw new AuthError('That OTP is incorrect. Please try again.');
    if (existing && existing.phone === phone) return existing;
    return {
      id: uid('usr_'),
      phone,
      displayName: '',
      languages: ['English', 'Hindi'],
      createdAt: Date.now(),
    };
  },

  async signOut() {
    await wait(300);
  },
};

export const maskPhone = (phone: string) => phone.replace(/^(\+91)(\d{2})\d{5}(\d{3})$/, '$1 $2•••••$3');
