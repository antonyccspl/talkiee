import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { profileService } from '@/services/profile';
import { billingService } from '@/services/billing';
import { useAppStore } from '@/store/useAppStore';

/**
 * Keeps the store's `user` in step with the Supabase session: the session is the source of truth.
 * - On start: no session -> clear any stale local user; session -> reload the profile from the DB.
 * - On sign out elsewhere (other tab, expired refresh token) -> clear the local user.
 * Waits for `ready` (store rehydrated), or rehydration would overwrite the fresh user.
 * No-op when Supabase isn't configured (mock mode keeps the locally stored user).
 */
export function useAuthSync(ready: boolean) {
  useEffect(() => {
    if (!supabase || !ready) return;
    let active = true;

    const refreshFromSession = async () => {
      const { data } = await supabase!.auth.getSession();
      if (!active) return;
      const store = useAppStore.getState();
      // No session, or an anonymous one (a guest who has chatted): not signed in.
      if (!data.session || data.session.user.is_anonymous) {
        if (store.user) store.signOut();
        return;
      }
      try {
        const [profile, billing] = await Promise.all([
          profileService.load(data.session.user),
          billingService.load(data.session.user.id),
        ]);
        if (!active) return;
        useAppStore.getState().signIn(profile);
        // Premium comes only from the server's subscriptions table.
        useAppStore.getState().setBilling(billing.subscription, billing.payments);
      } catch {
        // Offline or transient error: keep the cached user; the next start will retry.
      }
    };
    refreshFromSession();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && useAppStore.getState().user) useAppStore.getState().signOut();
      // After an OTP login, load the profile + subscription. Deferred: Supabase advises against
      // calling other auth/db methods synchronously inside this callback.
      if (event === 'SIGNED_IN') setTimeout(refreshFromSession, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [ready]);
}
