import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { PageHero, PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Container, Field, Pill } from '@/components/ui/primitives';
import { colors, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { useAppStore } from '@/store/useAppStore';
import { STATUS_LABEL, SUPPORT_CATEGORIES, SupportCategory, SupportTicket, supportService } from '@/services/support';
import { STATUS_TONE, fmtWhen } from '@/components/support/format';

const isCategory = (v: unknown): v is SupportCategory => SUPPORT_CATEGORIES.some((c) => c.id === v);

export default function SupportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const { isMobile } = useBreakpoint();
  const toast = useAppStore((s) => s.toast);
  const user = useAppStore((s) => s.user);
  const guest = useAppStore((s) => s.guest);

  const [category, setCategory] = useState<SupportCategory | null>(isCategory(params.category) ? params.category : null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<{ id: string; ticket: string } | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Reload "Your requests" whenever the screen comes back into focus (e.g. after reading a reply).
  useFocusEffect(
    useCallback(() => {
      let active = true;
      supportService
        .list()
        .then((t) => active && setTickets(t))
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  const valid = !!category && subject.trim().length >= 3 && message.trim().length >= 10;

  const submit = async () => {
    if (!category) return;
    setLoading(true);
    try {
      const t = await supportService.create({ category, subject, message, contact, handle: user?.displayName || guest.handle });
      setSent(t);
      supportService.list().then(setTickets).catch(() => {});
      setSubject('');
      setMessage('');
      setContact('');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send your request.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <Stack.Screen options={{ title: 'Contact support · Talkiee' }} />
      <PageHero eyebrow="Support" title="Contact support" subtitle="Tell us what happened. The Talkiee team replies right here, usually within 24 hours." />
      <Container narrow style={{ paddingVertical: 40, maxWidth: 680, gap: 28 }}>
        <Card style={{ gap: 18 }}>
          {sent ? (
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
              <Feather name="check-circle" size={48} color={colors.successDot} />
              <AppText variant="h3">Request sent</AppText>
              <AppText variant="body" align="center">
                Your request number is <AppText weight="bold" color={colors.ink}>{sent.ticket}</AppText>. You’ll see our reply on this page under “Your requests”.
              </AppText>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                <Button label="View request" icon="message-circle" onPress={() => router.push(`/support/${sent.id}` as any)} />
                <Button label="New request" variant="outline" onPress={() => setSent(null)} />
              </View>
            </View>
          ) : (
            <>
              <View style={{ gap: 10 }}>
                <AppText weight="semibold" color={colors.ink} size={14}>
                  What do you need help with?
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {SUPPORT_CATEGORIES.map((c) => {
                    const on = category === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setCategory(c.id)}
                        style={{
                          width: isMobile ? '100%' : '48.5%',
                          flexDirection: 'row',
                          gap: 12,
                          alignItems: 'center',
                          padding: 14,
                          borderRadius: radius.md,
                          borderWidth: 1.5,
                          borderColor: on ? colors.primary : colors.border,
                          backgroundColor: on ? colors.primarySoft : colors.surface,
                        }}
                      >
                        <Feather name={c.icon as any} size={18} color={on ? colors.primary : colors.muted} />
                        <View style={{ flex: 1 }}>
                          <AppText weight="semibold" size={14} color={colors.ink}>
                            {c.label}
                          </AppText>
                          <AppText variant="tiny">{c.hint}</AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {category === 'safety' ? (
                <View style={{ padding: 12, borderRadius: radius.md, backgroundColor: colors.dangerSoft, flexDirection: 'row', gap: 10 }}>
                  <Feather name="alert-triangle" size={16} color={colors.danger} style={{ marginTop: 2 }} />
                  <AppText variant="small" color={colors.danger} style={{ flex: 1 }}>
                    Safety requests are handled first. If someone is in danger right now, call 112. For cyber fraud, call 1930.
                  </AppText>
                </View>
              ) : null}
              <Field label="Subject" placeholder="A short summary" value={subject} onChangeText={setSubject} maxLength={120} />
              <Field
                label="Describe the issue"
                placeholder="What happened? Include the date, the payment or order ID, or the stranger’s name if it helps."
                value={message}
                onChangeText={setMessage}
                multiline
                maxLength={4000}
                style={{ minHeight: 140, textAlignVertical: 'top' }}
                hint={`${message.length}/4000`}
              />
              <Field label="Email or mobile (optional)" placeholder="Only if you’d also like us to contact you" value={contact} onChangeText={setContact} maxLength={200} />
              <Button label="Send request" icon="send" size="lg" full disabled={!valid} loading={loading} onPress={submit} />
              {!user ? (
                <AppText variant="tiny" align="center">
                  You’re using Talkiee as a guest, so your requests are saved in this browser. Add an email or mobile above in case you switch devices.
                </AppText>
              ) : null}
            </>
          )}
        </Card>

        {tickets.length ? (
          <View style={{ gap: 12 }}>
            <AppText variant="h3">Your requests</AppText>
            {tickets.map((t) => (
              <Pressable key={t.id} onPress={() => router.push(`/support/${t.id}` as any)}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      {t.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} accessibilityLabel="New reply" /> : null}
                      <AppText weight="semibold" color={colors.ink} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {t.subject}
                      </AppText>
                    </View>
                    <AppText variant="tiny">
                      {t.ticket} · updated {fmtWhen(t.updatedAt)}
                      {t.unread ? ' · new reply' : ''}
                    </AppText>
                  </View>
                  <Pill text={STATUS_LABEL[t.status]} tone={STATUS_TONE[t.status]} />
                  <Feather name="chevron-right" size={18} color={colors.faint} />
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Container>
    </PageShell>
  );
}
