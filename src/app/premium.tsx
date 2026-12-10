import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHero, PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Container } from '@/components/ui/primitives';
import { FAQList, SectionTitle } from '@/components/home/Sections';
import { goToCheckout } from '@/components/premium/PremiumModal';
import { colors, radius, shadow } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { PREMIUM_FEATURES, formatINR } from '@/data/plans';
import { usePlans } from '@/services/plans';
import { FAQS } from '@/data/content';
import { useIsPremium } from '@/store/useAppStore';

const COMPARE: { f: string; free: string | boolean; pro: string | boolean }[] = [
  { f: 'Text, voice & video chat', free: true, pro: true },
  { f: 'Unlimited skips', free: true, pro: true },
  { f: 'Icebreakers & stickers', free: true, pro: true },
  { f: 'Gender filter', free: false, pro: true },
  { f: 'Nearby / state matching', free: 'All India only', pro: true },
  { f: 'Language matching', free: false, pro: '12 languages' },
  { f: 'Interest matching', free: false, pro: true },
  { f: 'Priority matching', free: false, pro: '~2× faster' },
  { f: 'Photos & voice notes in chat', free: false, pro: true },
  { f: 'See stranger’s gender & state', free: false, pro: true },
  { f: 'Ads', free: 'Light ads', pro: 'No ads' },
];

export default function PremiumScreen() {
  const router = useRouter();
  const { isMobile } = useBreakpoint();
  const premium = useIsPremium();
  const plans = usePlans();

  return (
    <PageShell>
      <PageHero eyebrow="Talkiee Premium" title="Meet the people you actually want to talk to" subtitle="Filter by gender, state, language and interests. Pay with UPI in seconds. No auto-renew, no surprises." />

      <Container style={{ marginTop: -20 }}>
        {premium ? (
          <View style={styles.activeBanner}>
            <Feather name="award" size={18} color={colors.gold} />
            <AppText weight="bold" color={colors.gold} style={{ flex: 1 }}>
              Premium is active on your account.
            </AppText>
            <Button label="Manage" variant="gold" size="sm" onPress={() => router.push('/account')} />
          </View>
        ) : null}
        <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 18, marginTop: 20 }}>
          {plans.map((p) => (
            <View key={p.id} style={[styles.plan, p.highlight && styles.planHi]}>
              {p.highlight ? (
                <View style={styles.badge}>
                  <AppText variant="tiny" weight="extrabold" color={colors.white}>
                    MOST POPULAR
                  </AppText>
                </View>
              ) : null}
              <AppText variant="label" color={colors.primary}>
                {p.name}
              </AppText>
              <AppText variant="h1">
                {formatINR(p.price)}
                <AppText variant="body"> /{p.period}</AppText>
              </AppText>
              <AppText variant="small">
                {p.perDay}
                {p.save ? ` · ${p.save}` : ''}
              </AppText>
              <View style={{ gap: 8, marginVertical: 16 }}>
                {PREMIUM_FEATURES.slice(0, 5).map((f) => (
                  <View key={f.title} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <Feather name="check" size={15} color={colors.success} />
                    <AppText size={14} weight="medium" color={colors.ink}>
                      {f.title}
                    </AppText>
                  </View>
                ))}
              </View>
              <Button label={`Get ${p.name}`} variant={p.highlight ? 'primary' : 'secondary'} full size="lg" onPress={() => goToCheckout(router, p.id)} />
            </View>
          ))}
        </View>
        <AppText variant="small" align="center" style={{ marginTop: 18 }}>
          Prices include 18% GST · UPI, GPay, PhonePe, Paytm, cards & net banking · One-time payment, no auto-renew
        </AppText>
      </Container>

      <View style={{ paddingVertical: isMobile ? 56 : 88 }}>
        <Container style={{ maxWidth: 1000 }}>
          <SectionTitle title="Everything in Premium" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 }}>
            {PREMIUM_FEATURES.map((f) => (
              <View key={f.title} style={{ width: isMobile ? '100%' : '50%', padding: 8 }}>
                <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', padding: 20 }} padded={false}>
                  <View style={styles.fIcon}>
                    <Feather name={f.icon as any} size={18} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="title">{f.title}</AppText>
                    <AppText variant="body">{f.text}</AppText>
                  </View>
                </Card>
              </View>
            ))}
          </View>
        </Container>
      </View>

      <View style={{ paddingBottom: isMobile ? 56 : 88 }}>
        <Container narrow>
          <SectionTitle title="Free vs Premium" />
          <Card padded={false} style={{ overflow: 'hidden' }}>
            <View style={[styles.row, { backgroundColor: colors.surfaceAlt }]}>
              <AppText weight="bold" color={colors.ink} style={{ flex: 2 }}>
                Feature
              </AppText>
              <AppText weight="bold" color={colors.ink} style={styles.cell} align="center">
                Free
              </AppText>
              <AppText weight="bold" color={colors.primary} style={styles.cell} align="center">
                Premium
              </AppText>
            </View>
            {COMPARE.map((c) => (
              <View key={c.f} style={styles.row}>
                <AppText size={14} weight="medium" color={colors.ink} style={{ flex: 2 }}>
                  {c.f}
                </AppText>
                <Cell v={c.free} />
                <Cell v={c.pro} pro />
              </View>
            ))}
          </Card>
        </Container>
      </View>

      <View style={{ paddingBottom: isMobile ? 56 : 88 }}>
        <Container narrow>
          <SectionTitle title="Billing questions" />
          <FAQList items={FAQS.filter((f) => /Premium|pay|cancel|mobile/i.test(f.q))} />
        </Container>
      </View>
    </PageShell>
  );
}

function Cell({ v, pro }: { v: string | boolean; pro?: boolean }) {
  return (
    <View style={[styles.cell, { alignItems: 'center' }]}>
      {typeof v === 'boolean' ? (
        <Feather name={v ? 'check-circle' : 'minus'} size={18} color={v ? (pro ? colors.primary : colors.success) : colors.faint} />
      ) : (
        <AppText size={13} weight="semibold" align="center" color={pro ? colors.primary : colors.muted}>
          {v}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  activeBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldBorder },
  plan: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xxl, padding: 26, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  planHi: { borderColor: colors.primary, borderWidth: 2, ...shadow(2) },
  badge: { position: 'absolute', top: -12, right: 22, backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  fIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.border },
  cell: { flex: 1 },
});
