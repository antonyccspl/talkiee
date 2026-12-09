import React, { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Sheet } from '@/components/ui/Modal';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { colors, radius } from '@/theme';
import { useAppStore } from '@/store/useAppStore';

const RULES = [
  { icon: 'user-check', text: 'I am 18 years or older' },
  { icon: 'eye-off', text: 'No nudity, sexual content or harassment' },
  { icon: 'credit-card', text: 'I won’t ask for or share money, UPI or OTPs' },
  { icon: 'flag', text: 'I’ll report anything that feels wrong' },
] as const;

/** Returns a `guard(fn)` that shows the 18+ confirmation the first time, then runs fn. */
export function useAgeGate() {
  const ageConfirmed = useAppStore((s) => s.ageConfirmed);
  const confirmAge = useAppStore((s) => s.confirmAge);
  const [visible, setVisible] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const router = useRouter();

  const guard = useCallback(
    (fn: () => void) => {
      if (useAppStore.getState().ageConfirmed) return fn();
      pending.current = fn;
      setVisible(true);
    },
    [],
  );

  const modal = (
    <Sheet visible={visible && !ageConfirmed} onClose={() => setVisible(false)} maxWidth={440}>
      <View style={{ alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <AppText weight="extrabold" color={colors.primary} size={22}>
            18+
          </AppText>
        </View>
        <AppText variant="h3" align="center">
          Before you start
        </AppText>
        <AppText variant="body" align="center">
          Talkiee is for adults only. Please confirm you agree to our community rules.
        </AppText>
      </View>
      <View style={{ gap: 10, marginBottom: 22 }}>
        {RULES.map((r) => (
          <View key={r.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.surfaceAlt }}>
            <Feather name={r.icon} size={17} color={colors.primary} />
            <AppText weight="semibold" color={colors.ink} size={14} style={{ flex: 1 }}>
              {r.text}
            </AppText>
          </View>
        ))}
      </View>
      <Button
        label="I’m 18+ and I agree"
        size="lg"
        full
        onPress={() => {
          confirmAge();
          setVisible(false);
          const fn = pending.current;
          pending.current = null;
          fn?.();
        }}
      />
      <AppText variant="small" align="center" style={{ marginTop: 12 }}>
        By continuing you accept our{' '}
        <AppText variant="small" color={colors.primary} weight="bold" onPress={() => { setVisible(false); router.push('/legal/terms'); }}>
          Terms
        </AppText>{' '}
        and{' '}
        <AppText variant="small" color={colors.primary} weight="bold" onPress={() => { setVisible(false); router.push('/legal/privacy'); }}>
          Privacy Policy
        </AppText>
        .
      </AppText>
      <Pressable onPress={() => setVisible(false)} style={{ alignSelf: 'center', marginTop: 10, padding: 6 }}>
        <AppText variant="small" weight="semibold">
          I’m under 18 — take me back
        </AppText>
      </Pressable>
    </Sheet>
  );

  return { guard, modal };
}
