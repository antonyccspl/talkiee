import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Sheet } from '@/components/ui/Modal';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { colors, gradients, radius } from '@/theme';
import { PREMIUM_FEATURES, formatINR } from '@/data/plans';
import { usePlans } from '@/services/plans';
import { PremiumReason, useAppStore } from '@/store/useAppStore';
import { PlanId } from '@/services/types';

const HEADLINES: Record<PremiumReason, { title: string; sub: string }> = {
  gender: { title: 'Choose who you meet', sub: 'Filter matches by gender with Premium.' },
  location: { title: 'Meet people near you', sub: 'Match with people from your own state or city.' },
  language: { title: 'Chat in your language', sub: 'Match in Hindi, Tamil, Telugu, Bengali and more.' },
  interests: { title: 'Match by interests', sub: 'Find people who love what you love.' },
  media: { title: 'Send photos & voice notes', sub: 'Share more than just text in your chats.' },
  details: { title: 'See who you’re talking to', sub: 'View gender, state and languages of every match.' },
  general: { title: 'Unlock Talkiee Premium', sub: 'Filters, priority matching and more.' },
};

export function goToCheckout(router: ReturnType<typeof useRouter>, plan: PlanId) {
  const user = useAppStore.getState().user;
  const target = `/checkout?plan=${plan}`;
  if (user) router.push(target as any);
  else router.push(`/login?next=${encodeURIComponent(target)}` as any);
}

export function PremiumModal() {
  const router = useRouter();
  const { open, reason } = useAppStore((s) => s.premiumModal);
  const close = useAppStore((s) => s.closePremium);
  const user = useAppStore((s) => s.user);
  const [plan, setPlan] = useState<PlanId>('monthly');
  const head = HEADLINES[reason];
  const plans = usePlans();
  // Falls back to the first plan if the chosen one has been hidden by an admin.
  const selected = plans.find((p) => p.id === plan) ?? plans[0];

  return (
    <Sheet
      visible={open}
      onClose={close}
      maxWidth={560}
      contentStyle={{ paddingTop: 20 }}
      header={
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.header}>
          <View style={styles.crown}>
            <Feather name="award" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="h3" color={colors.white}>
              {head.title}
            </AppText>
            <AppText size={14} color="rgba(255,255,255,0.85)">
              {head.sub}
            </AppText>
          </View>
          <Pressable onPress={close} style={styles.x} accessibilityLabel="Close">
            <Feather name="x" size={20} color={colors.white} />
          </Pressable>
        </LinearGradient>
      }
    >
      <View style={styles.toggle} accessibilityRole="radiogroup">
        {plans.map((p) => {
          const active = p.id === plan;
          return (
            <Pressable key={p.id} onPress={() => setPlan(p.id)} style={[styles.toggleItem, active && styles.toggleActive]} accessibilityRole="radio" accessibilityState={{ checked: active }}>
              <AppText weight="bold" size={14} color={active ? colors.white : colors.text}>
                {p.name}
              </AppText>
              {p.save ? (
                <AppText size={10} weight="extrabold" color={active ? '#A7F3D0' : colors.success}>
                  {p.save.toUpperCase()}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <View style={styles.priceBox}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
          <AppText weight="extrabold" color={colors.ink} size={44} style={{ lineHeight: 50, letterSpacing: -1.2 }}>
            {formatINR(selected.price)}
          </AppText>
          <AppText variant="body" style={{ marginBottom: 8 }}>
            / {selected.period}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <View style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
            <AppText size={12} weight="bold" color={colors.primaryDark}>
              {selected.perDay}
            </AppText>
          </View>
          {selected.highlight ? (
            <View style={[styles.tag, { backgroundColor: colors.accentSoft }]}>
              <AppText size={12} weight="bold" color={colors.gold}>
                Most picked
              </AppText>
            </View>
          ) : null}
          <AppText variant="small">No auto-renew</AppText>
        </View>
      </View>

      <View style={styles.features}>
        {PREMIUM_FEATURES.map((f) => (
          <View key={f.title} style={styles.feature}>
            <View style={styles.fIcon}>
              <Feather name="check" size={13} color={colors.white} />
            </View>
            <AppText size={14} weight="semibold" color={colors.ink} style={{ flex: 1 }}>
              {f.title}
            </AppText>
          </View>
        ))}
      </View>

      <Button
        label={`Get ${selected.name} · ${formatINR(selected.price)}`}
        size="lg"
        full
        iconRight="arrow-right"
        onPress={() => {
          close();
          goToCheckout(router, selected.id);
        }}
      />
      <View style={{ alignItems: 'center', gap: 4, marginTop: 14 }}>
        {!user ? (
          <AppText variant="small" align="center">
            <Feather name="smartphone" size={12} /> You’ll verify your mobile number with an OTP first.
          </AppText>
        ) : null}
        <AppText variant="small" align="center">
          <Feather name="lock" size={12} /> Secure UPI, card & net banking · One-time payment, no auto-renew
        </AppText>
        <Pressable
          onPress={() => {
            close();
            router.push('/premium');
          }}
        >
          <AppText variant="small" color={colors.primary} weight="bold">
            Compare all features
          </AppText>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 22 },
  crown: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  x: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', padding: 4, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt, gap: 4 },
  toggleItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: radius.md, minHeight: 50 },
  toggleActive: { backgroundColor: colors.primary },
  priceBox: { marginTop: 18, gap: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  features: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, marginVertical: 20 },
  feature: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 },
  fIcon: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
