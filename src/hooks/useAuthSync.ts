import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { profileService } from '@/services/profile';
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
        const profile = await profileService.load(data.session.user);
        if (active) useAppStore.getState().signIn(profile);
      } catch {
        // Offline or transient error: keep the cached user; the next start will retry.
      }
    };
    refreshFromSession();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && useAppStore.getState().user) useAppStore.getState().signOut();
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [ready]);
}
