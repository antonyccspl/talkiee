// "Add Talkiee to your home screen" card for phones (web only).
// Android/Chrome: uses the browser's install prompt. iPhone Safari: shows the Share -> Add to Home
// Screen steps. Appears after the visitor has used the site for a bit, never during a chat, and stays
// away for 3 weeks after "Not now".
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppText } from '@/components/ui/Text';
import { LogoMark } from '@/components/ui/Logo';
import { colors, radius, shadow } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { useAppStore } from '@/store/useAppStore';

const KEY = 'talkiee-install-dismissed';
const SNOOZE_MS = 21 * 24 * 60 * 60 * 1000;
const SHOW_AFTER_MS = 25000;

let deferred: any = null; // the beforeinstallprompt event, captured as early as possible
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferred = e;
  });
}

function snoozed() {
  try {
    const t = Number(localStorage.getItem(KEY) || 0);
    return Date.now() - t < SNOOZE_MS;
  } catch {
    return false;
  }
}

function installed() {
  const w = globalThis as any;
  return !!(w.matchMedia?.('(display-mode: standalone)')?.matches || w.navigator?.standalone);
}

const isIOS = () => /iPhone|iPad|iPod/i.test(String((globalThis as any).navigator?.userAgent ?? ''));

export function InstallPrompt() {
  const { isMobile } = useBreakpoint();
  const immersive = useAppStore((s) => s.immersive);
  const [mode, setMode] = useState<'hidden' | 'android' | 'ios'>('hidden');

  useEffect(() => {
    if (Platform.OS !== 'web' || installed() || snoozed()) return;
    const t = setTimeout(() => {
      if (deferred) setMode('android');
      else if (isIOS() && !/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent)) setMode('ios');
    }, SHOW_AFTER_MS);
    const onInstalled = () => setMode('hidden');
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      clearTimeout(t);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (mode === 'hidden' || !isMobile || immersive) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // private mode: just hide for now
    }
    setMode('hidden');
  };

  const install = async () => {
    const e = deferred;
    deferred = null;
    if (!e) return setMode('hidden');
    e.prompt();
    const choice = await e.userChoice.catch(() => null);
    if (choice?.outcome !== 'accepted') dismiss();
    else setMode('hidden');
  };

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.card}>
        <LogoMark size={40} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText weight="extrabold" size={14} color={colors.ink}>
            Get the Talkiee app
          </AppText>
          {mode === 'ios' ? (
            <AppText size={12} color={colors.text}>
              Tap <Feather name="share" size={12} color={colors.primary} /> Share, then “Add to Home Screen”.
            </AppText>
          ) : (
            <AppText size={12} color={colors.text}>
              Open it from your home screen in one tap. Free, no app store.
            </AppText>
          )}
        </View>
        {mode === 'android' ? (
          <Pressable onPress={install} style={styles.btn} accessibilityRole="button">
            <AppText weight="bold" size={13} color={colors.white}>
              Install
            </AppText>
          </Pressable>
        ) : null}
        <Pressable onPress={dismiss} hitSlop={10} accessibilityLabel="Not now">
          <Feather name="x" size={18} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 10, bottom: 84, alignItems: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: 460, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow(3) },
  btn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.primary },
});
