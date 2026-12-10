import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Must be read with literal `process.env.EXPO_PUBLIC_*` access so Expo inlines them at build time.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * The Supabase client, or null when the env vars are missing.
 * When null, services fall back to their mock implementations, so the app (and a Vercel build
 * without env vars) still runs as a demo.
 */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          // AsyncStorage maps to localStorage on web and works on native, with no extra native module.
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false, // phone OTP never puts a session in the URL
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;

if (__DEV__ && !supabase) {
  console.warn('[talkiee] Supabase env vars missing: running on mock services. See .env.example.');
}

// On native, only refresh the session token while the app is in the foreground.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
