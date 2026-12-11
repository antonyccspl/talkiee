import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { PremiumModal } from '@/components/premium/PremiumModal';
import { Toaster } from '@/components/ui/Toaster';
import { LogoMark } from '@/components/ui/Logo';
import { colors } from '@/theme';
import { AppShell } from '@/components/layout/SiteChrome';
import { FiltersSheet } from '@/components/chat/MatchSetup';
import { useAppStore } from '@/store/useAppStore';
import { useAuthSync } from '@/hooks/useAuthSync';
import { installErrorLogging, logError } from '@/services/errorLog';
import { InstallPrompt } from '@/components/layout/InstallPrompt';
import { initGrowth } from '@/services/growth';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';

const GLOBAL_CSS = `
  html, body, #root { height: 100%; background: ${colors.bg}; }
  /* Follow the real visible height on mobile browsers (address bar / toolbars). */
  @supports (height: 100dvh) { html, body, #root { height: 100dvh; } }
  html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
  body { -webkit-tap-highlight-color: transparent; overscroll-behavior: none; min-width: 300px; }
  /* iOS Safari zooms into inputs below 16px; keep them at 16px on touch devices. */
  @media (pointer: coarse) { input, textarea, select { font-size: 16px !important; } }
  img, video { max-width: 100%; }
  ::selection { background: ${colors.primarySoft2}; }
  input, textarea { font-family: inherit; }
  *::-webkit-scrollbar { width: 8px; height: 8px; }
  *::-webkit-scrollbar-thumb { background: ${colors.borderStrong}; border-radius: 8px; }
`;

/** Shown instead of a blank page when a screen crashes; the crash is reported to the admin portal. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    logError('screen_crash', error.message, { stack: String(error.stack ?? '').slice(0, 1500) });
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24, backgroundColor: colors.bg }}>
      <LogoMark size={48} />
      <AppText variant="title" align="center">
        Something went wrong on this page
      </AppText>
      <AppText variant="body" align="center" style={{ maxWidth: 360 }}>
        We’ve been notified. Try again, or go back to the home page.
      </AppText>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Try again" onPress={() => void retry()} />
        <Button label="Home" variant="secondary" onPress={() => ((globalThis as any).location ? ((globalThis as any).location.href = '/') : undefined)} />
      </View>
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const hydrated = useAppStore((s) => s.hydrated);
  useAuthSync(hydrated);

  useEffect(() => {
    installErrorLogging();
    initGrowth();
    if (Platform.OS !== 'web') return;
    const doc = (globalThis as any).document;
    if (!doc || doc.getElementById('talkiee-global')) return;
    const style = doc.createElement('style');
    style.id = 'talkiee-global';
    style.textContent = GLOBAL_CSS;
    doc.head.appendChild(style);
    // Let Android Chrome shrink the layout when the keyboard opens, so the chat composer stays visible.
    const vp = doc.querySelector('meta[name="viewport"]');
    if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, interactive-widget=resizes-content');
  }, []);

  if (!fontsLoaded || !hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, gap: 20 }}>
        <LogoMark size={56} />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AppShell>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'none' }}>
        <Stack.Screen name="index" options={{ title: 'Talkiee — Talk to strangers in India · Free text, voice & video chat' }} />
        <Stack.Screen name="text" options={{ title: 'Text chat · Talkiee' }} />
        <Stack.Screen name="voice" options={{ title: 'Voice chat · Talkiee' }} />
        <Stack.Screen name="video" options={{ title: 'Video chat · Talkiee' }} />
        <Stack.Screen name="premium" options={{ title: 'Premium · Talkiee' }} />
        <Stack.Screen name="login" options={{ title: 'Sign in · Talkiee' }} />
        <Stack.Screen name="checkout" options={{ title: 'Checkout · Talkiee' }} />
        <Stack.Screen name="account" options={{ title: 'Account · Talkiee' }} />
        <Stack.Screen name="help" options={{ title: 'Help & FAQ · Talkiee' }} />
        <Stack.Screen name="feedback" options={{ title: 'Feedback · Talkiee' }} />
        <Stack.Screen name="invite" options={{ title: 'Invite friends · Talkiee' }} />
        <Stack.Screen name="blog/index" options={{ title: 'Blog · Talkiee' }} />
        <Stack.Screen name="blog/[slug]" options={{ title: 'Blog · Talkiee' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: 'Legal · Talkiee' }} />
      </Stack>
      </AppShell>
      <FiltersSheet />
      <PremiumModal />
      <InstallPrompt />
      <Toaster />
    </SafeAreaProvider>
  );
}
