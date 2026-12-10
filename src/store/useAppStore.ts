import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  GuestIdentity,
  MatchPreferences,
  Payment,
  Subscription,
  UserProfile,
} from '@/services/types';
import { randomHandle, uid } from '@/data/names';
import { profileService } from '@/services/profile';
import { billingService } from '@/services/billing';

export type PremiumReason =
  | 'gender'
  | 'location'
  | 'language'
  | 'interests'
  | 'media'
  | 'details'
  | 'general';

export interface Toast {
  id: string;
  text: string;
  tone: 'default' | 'success' | 'error';
}

interface AppState {
  // persisted
  guest: GuestIdentity;
  user: UserProfile | null;
  subscription: Subscription | null;
  payments: Payment[];
  prefs: MatchPreferences;
  ageConfirmed: boolean;
  notifyBannerDismissed: boolean;
  uiLanguage: string;
  blockedHandles: string[];
  stats: { chats: number; minutes: number };

  // transient
  hydrated: boolean;
  premiumModal: { open: boolean; reason: PremiumReason };
  toasts: Toast[];
  immersive: boolean;
  filtersOpen: boolean;

  // actions
  regenerateGuest: () => void;
  signIn: (user: UserProfile) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  activateSubscription: (sub: Subscription, payment: Payment) => void;
  /** Replace subscription + payment history with what the server has. */
  setBilling: (sub: Subscription | null, payments: Payment[]) => void;
  /** Returns false (and shows an error) if the server rejected the change. */
  setAutoRenew: (on: boolean) => Promise<boolean>;
  setPrefs: (patch: Partial<MatchPreferences>) => void;
  resetPremiumPrefs: () => void;
  confirmAge: () => void;
  dismissNotifyBanner: () => void;
  setUiLanguage: (code: string) => void;
  block: (handle: string) => void;
  recordChat: (minutes: number) => void;
  deleteAccount: () => void;

  setImmersive: (on: boolean) => void;
  setFiltersOpen: (on: boolean) => void;
  openPremium: (reason?: PremiumReason) => void;
  closePremium: () => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
}

const newGuest = (): GuestIdentity => ({ id: uid('gst_'), handle: randomHandle(), createdAt: Date.now() });

const DEFAULT_PREFS: MatchPreferences = { gender: 'everyone', location: 'india', languages: [], interests: [] };

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      guest: newGuest(),
      user: null,
      subscription: null,
      payments: [],
      prefs: DEFAULT_PREFS,
      ageConfirmed: false,
      notifyBannerDismissed: false,
      uiLanguage: 'en',
      blockedHandles: [],
      stats: { chats: 0, minutes: 0 },

      hydrated: false,
      premiumModal: { open: false, reason: 'general' },
      toasts: [],
      immersive: false,
      filtersOpen: false,

      regenerateGuest: () => set({ guest: newGuest() }),
      signIn: (user) => set({ user }),
      signOut: () => set({ user: null, subscription: null, payments: [], prefs: DEFAULT_PREFS }),
      updateProfile: (patch) => {
        const u = get().user;
        if (!u) return;
        set({ user: { ...u, ...patch } });
        // Saved to Supabase (debounced) when configured; local-only otherwise.
        profileService.queueSave(u.id, patch, (msg) => get().toast(msg, 'error'));
      },
      activateSubscription: (subscription, payment) =>
        set((s) => ({ subscription, payments: [payment, ...s.payments] })),
      setBilling: (subscription, payments) => set({ subscription, payments }),
      setAutoRenew: async (on) => {
        const sub = get().subscription;
        if (!sub) return false;
        set({ subscription: { ...sub, autoRenew: on, status: on ? 'active' : 'cancelled' } });
        try {
          await billingService.setAutoRenew(on);
          return true;
        } catch (e) {
          set({ subscription: sub }); // roll back
          get().toast(e instanceof Error ? e.message : 'Could not update auto-renew.', 'error');
          return false;
        }
      },
      setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch } })),
      resetPremiumPrefs: () => set({ prefs: DEFAULT_PREFS }),
      confirmAge: () => set({ ageConfirmed: true }),
      dismissNotifyBanner: () => set({ notifyBannerDismissed: true }),
      setUiLanguage: (code) => set({ uiLanguage: code }),
      block: (handle) => set((s) => ({ blockedHandles: [...s.blockedHandles, handle] })),
      recordChat: (minutes) =>
        set((s) => ({ stats: { chats: s.stats.chats + 1, minutes: s.stats.minutes + minutes } })),
      deleteAccount: () =>
        set({ user: null, subscription: null, payments: [], prefs: DEFAULT_PREFS, guest: newGuest() }),

      setImmersive: (immersive) => set({ immersive }),
      setFiltersOpen: (filtersOpen) => set({ filtersOpen }),
      openPremium: (reason = 'general') => set({ premiumModal: { open: true, reason } }),
      closePremium: () => set((s) => ({ premiumModal: { ...s.premiumModal, open: false } })),
      toast: (text, tone = 'default') => {
        const id = uid('t_');
        set((s) => ({ toasts: [...s.toasts, { id, text, tone }] }));
        setTimeout(() => get().dismissToast(id), 3200);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    }),
    {
      name: 'talkiee-store-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        guest: s.guest,
        user: s.user,
        subscription: s.subscription,
        payments: s.payments,
        prefs: s.prefs,
        ageConfirmed: s.ageConfirmed,
        notifyBannerDismissed: s.notifyBannerDismissed,
        uiLanguage: s.uiLanguage,
        blockedHandles: s.blockedHandles,
        stats: s.stats,
      }),
      onRehydrateStorage: () => () => {
        useAppStore.setState({ hydrated: true });
      },
    },
  ),
);

/** Premium is active if there is a subscription whose paid period has not ended (even if auto-renew is off). */
export function selectIsPremium(s: Pick<AppState, 'subscription' | 'user'>) {
  return !!s.user && !!s.subscription && s.subscription.renewsAt > Date.now();
}

export const useIsPremium = () => useAppStore(selectIsPremium);
