import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Container, Field, Pill } from '@/components/ui/primitives';
import { colors, radius } from '@/theme';
import { useAppStore } from '@/store/useAppStore';
import { STATUS_LABEL, SUPPORT_CATEGORIES, SupportMessage, SupportTicket, supportService } from '@/services/support';
import { STATUS_TONE, fmtWhen } from '@/components/support/format';

type Loaded = { ticket: SupportTicket; messages: SupportMessage[] } | null | 'loading';

export default function SupportThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useAppStore((s) => s.toast);
  const [data, setData] = useState<Loaded>('loading');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [version, setVersion] = useState(0);

  // Load now, after each reply, and every 20s so a team reply shows up without a refresh.
  useEffect(() => {
    let active = true;
    const load = () =>
      supportService
        .get(String(id))
        .then((d) => active && setData(d))
        .catch(() => active && setData(null));
    load();
    const timer = setInterval(load, 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id, version]);

  const send = async () => {
    setSending(true);
    try {
      await supportService.reply(String(id), reply);
      setReply('');
      setVersion((v) => v + 1);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send your reply.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <PageShell>
      <Stack.Screen options={{ title: 'Support request · Talkiee' }} />
      <Container narrow style={{ paddingVertical: 32, maxWidth: 680, gap: 18 }}>
        <Button label="All requests" icon="arrow-left" variant="ghost" size="sm" onPress={() => router.replace('/support')} style={{ alignSelf: 'flex-start' }} />

        {data === 'loading' ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
        ) : !data ? (
          <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }}>
            <Feather name="inbox" size={36} color={colors.faint} />
            <AppText variant="title">Request not found</AppText>
            <AppText variant="small" align="center">
              Requests can only be opened from the browser or account that sent them.
            </AppText>
          </Card>
        ) : (
          <>
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Pill text={STATUS_LABEL[data.ticket.status]} tone={STATUS_TONE[data.ticket.status]} />
                <AppText variant="small">
                  {data.ticket.ticket} · {SUPPORT_CATEGORIES.find((c) => c.id === data.ticket.category)?.label}
                </AppText>
              </View>
              <AppText variant="h2">{data.ticket.subject}</AppText>
            </View>

            <View style={{ gap: 12 }}>
              {data.messages.map((m) => {
                const mine = m.sender === 'user';
                return (
                  <View key={m.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                    <View
                      style={{
                        maxWidth: '88%',
                        padding: 14,
                        gap: 6,
                        borderRadius: radius.lg,
                        backgroundColor: mine ? colors.primarySoft : colors.surface,
                        borderWidth: 1,
                        borderColor: mine ? colors.primarySoft2 : colors.border,
                      }}
                    >
                      <AppText variant="tiny" weight="semibold" color={mine ? colors.primaryDark : colors.ink}>
                        {mine ? 'You' : 'Talkiee Support'} · {fmtWhen(m.createdAt)}
                      </AppText>
                      <AppText variant="body" color={colors.ink} selectable>
                        {m.body}
                      </AppText>
                    </View>
                  </View>
                );
              })}
              {data.ticket.status === 'open' ? (
                <AppText variant="tiny" align="center">
                  Our team usually replies within 24 hours. This page updates by itself.
                </AppText>
              ) : null}
            </View>

            {data.ticket.status === 'closed' ? (
              <Card style={{ alignItems: 'center', gap: 10 }}>
                <AppText variant="small" align="center">
                  This request is closed. Need more help?
                </AppText>
                <Button label="Start a new request" size="sm" onPress={() => router.replace('/support')} />
              </Card>
            ) : (
              <Card style={{ gap: 12 }}>
                <Field
                  label={data.ticket.status === 'resolved' ? 'Still need help? Reply to reopen' : 'Add a reply'}
                  placeholder="Write a message…"
                  value={reply}
                  onChangeText={setReply}
                  multiline
                  maxLength={4000}
                  style={{ minHeight: 90, textAlignVertical: 'top' }}
                />
                <Button label="Send reply" icon="send" disabled={reply.trim().length < 2} loading={sending} onPress={send} style={{ alignSelf: 'flex-end' }} />
              </Card>
            )}
          </>
        )}
      </Container>
    </PageShell>
  );
}
