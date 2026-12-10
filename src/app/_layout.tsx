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
        <Stack.Screen name="blog/index" options={{ title: 'Blog · Talkiee' }} />
        <Stack.Screen name="blog/[slug]" options={{ title: 'Blog · Talkiee' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: 'Legal · Talkiee' }} />
      </Stack>
      </AppShell>
      <FiltersSheet />
      <PremiumModal />
      <Toaster />
    </SafeAreaProvider>
  );
}
