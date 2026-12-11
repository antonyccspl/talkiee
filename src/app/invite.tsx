import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Container } from '@/components/ui/primitives';
import { colors, gradients, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { fetchMyReferral, inviteLink, MyReferral } from '@/services/growth';
import { billingService } from '@/services/billing';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';

const STEPS: { icon: keyof typeof Feather.glyphMap; title: string; body: string }[] = [
  { icon: 'share-2', title: 'Share your link', body: 'Send it on WhatsApp, Instagram or anywhere your friends are.' },
  { icon: 'message-circle', title: 'Your friend chats', body: 'They open Talkiee and have their first real chat (2 minutes or more).' },
  { icon: 'award', title: 'You both get Premium', body: '1 free day of Premium for you, and 1 for your friend once they sign in.' },
];

const shareText = (link: string) => `I'm on Talkiee: free anonymous text, voice & video chat with people across India. No sign-up needed. Try it: ${link}`;

/** Rewards add Premium days on the server: refresh what the app shows. */
async function refreshBilling() {
  try {
    const { data: s } = (await supabase?.auth.getSession()) ?? { data: null };
    if (!s?.session || s.session.user.is_anonymous) return;
    const billing = await billingService.load(s.session.user.id);
    useAppStore.getState().setBilling(billing.subscription, billing.payments);
  } catch {
    // keep what's shown
  }
}

export default function InviteScreen() {
  const router = useRouter();
  const { isMobile } = useBreakpoint();
  const user = useAppStore((s) => s.user);
  const toast = useAppStore((s) => s.toast);
  const [data, setData] = useState<MyReferral | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchMyReferral()
      .then((next) => {
        setData(next);
        setError(null);
        void refreshBilling();
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load your invite link.'));
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (!user) {
    return (
      <PageShell>
        <Container narrow style={{ paddingVertical: 80, alignItems: 'center', gap: 16 }}>
          <View style={styles.bigIcon}>
            <Feather name="gift" size={30} color={colors.primary} />
          </View>
          <AppText variant="h2" align="center">
            Invite friends, get Premium free
          </AppText>
          <AppText variant="body" align="center" style={{ maxWidth: 460 }}>
            Get 1 free day of Premium for every friend who joins Talkiee and has their first chat. Sign in with your mobile number to get your personal invite link.
          </AppText>
          <Button label="Sign in to get your link" icon="smartphone" onPress={() => router.push('/login')} />
        </Container>
      </PageShell>
    );
  }

  const link = data ? inviteLink(data.code) : '';
  const copy = async () => {
    try {
      await (globalThis as any).navigator.clipboard.writeText(link);
      toast('Invite link copied', 'success');
    } catch {
      toast('Could not copy. Long-press the link to copy it.', 'error');
    }
  };
  const share = async () => {
    const nav = (globalThis as any).navigator;
    if (Platform.OS === 'web' && nav?.share) {
      try {
        await nav.share({ title: 'Talkiee', text: shareText(link) });
      } catch {
        // cancelled
      }
    } else {
      void copy();
    }
  };
  const whatsapp = () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(shareText(link))}`);
  const left = data ? Math.max(0, data.monthlyCap - data.thisMonth) : 0;

  return (
    <PageShell tint>
      <Container style={{ paddingVertical: isMobile ? 24 : 40, gap: 20, maxWidth: 880 }}>
        <LinearGradient colors={gradients.deep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, isMobile && { padding: 22 }]}>
          <View style={styles.heroTag}>
            <Feather name="gift" size={14} color={colors.primaryLight} />
            <AppText size={12} weight="extrabold" color={colors.primaryLight}>
              INVITE & EARN
            </AppText>
          </View>
          <AppText variant={isMobile ? 'h2' : 'h1'} color={colors.white}>
            Bring a friend, get Premium free
          </AppText>
          <AppText variant="bodyLg" color="rgba(255,255,255,0.75)" style={{ maxWidth: 560 }}>
            1 free day of Premium for every friend who has their first chat on Talkiee. Up to {data?.monthlyCap ?? 10} days a month.
          </AppText>

          <View style={styles.linkBox}>
            <Feather name="link" size={16} color="rgba(255,255,255,0.6)" />
            <AppText size={15} weight="semibold" color={colors.white} numberOfLines={1} selectable style={{ flex: 1, minWidth: 0 }}>
              {data ? link.replace(/^https?:\/\//, '') : error ? 'Not available right now' : 'Loading your link…'}
            </AppText>
            <Button label="Copy" icon="copy" size="sm" variant="white" disabled={!data} onPress={copy} />
          </View>
          {error ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <AppText size={13} color="#FCA5A5">
                {error}
              </AppText>
              <Button label="Try again" size="sm" variant="outlineWhite" onPress={load} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Button label="Share on WhatsApp" icon="message-circle" disabled={!data} onPress={whatsapp} />
            <Button label="More ways to share" icon="share-2" variant="outlineWhite" disabled={!data} onPress={share} />
          </View>
        </LinearGradient>

        <View style={[styles.stats, isMobile && { flexDirection: 'column' }]}>
          {[
            { label: 'Friends joined', value: data?.joined, icon: 'users' as const },
            { label: 'Had their first chat', value: data?.qualified, icon: 'message-circle' as const },
            { label: 'Premium days earned', value: data?.daysEarned, icon: 'award' as const },
          ].map((s) => (
            <Card key={s.label} style={styles.stat}>
              <View style={styles.statIcon}>
                <Feather name={s.icon} size={18} color={colors.primary} />
              </View>
              <View>
                <AppText size={26} weight="extrabold" color={colors.ink}>
                  {s.value ?? '–'}
                </AppText>
                <AppText variant="small">{s.label}</AppText>
              </View>
            </Card>
          ))}
        </View>
        {data ? (
          <AppText variant="small" align="center">
            {left > 0 ? `You can earn ${left} more free ${left === 1 ? 'day' : 'days'} this month.` : 'You’ve earned the maximum free days this month. New ones unlock on the 1st.'}
          </AppText>
        ) : null}

        <Card style={{ gap: 18 }}>
          <AppText variant="title">How it works</AppText>
          <View style={[styles.steps, isMobile && { flexDirection: 'column' }]}>
            {STEPS.map((s, i) => (
              <View key={s.title} style={styles.step}>
                <View style={styles.stepNum}>
                  <AppText size={13} weight="extrabold" color={colors.primaryDark}>
                    {i + 1}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText weight="bold" color={colors.ink}>
                    {s.title}
                  </AppText>
                  <AppText variant="small">{s.body}</AppText>
                </View>
              </View>
            ))}
          </View>
          <AppText variant="tiny">
            Only new people count, and a chat with you doesn’t count. Free days are added after any Premium you already have. Talkiee may remove rewards gained by abuse.
          </AppText>
        </Card>
      </Container>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  bigIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: radius.xxl, padding: 36, gap: 16 },
  heroTag: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: 'rgba(52,211,153,0.14)' },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    maxWidth: 560,
  },
  stats: { flexDirection: 'row', gap: 14 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  statIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', gap: 18 },
  step: { flex: 1, flexDirection: 'row', gap: 12 },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primarySoft2, alignItems: 'center', justifyContent: 'center' },
});
