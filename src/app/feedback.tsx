import React, { useState } from 'react';
import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHero, PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Card, Chip, Container, Field } from '@/components/ui/primitives';
import { colors } from '@/theme';
import { moderationService } from '@/services/moderation';
import { useAppStore } from '@/store/useAppStore';

const KINDS = ['Bug', 'Idea', 'Safety', 'Payment', 'Other'];

export default function FeedbackScreen() {
  const router = useRouter();
  const toast = useAppStore((s) => s.toast);
  const [kind, setKind] = useState('Idea');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setLoading(true);
    try {
      await moderationService.feedback({ kind, message, contact });
      setSent(true);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send your feedback.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHero eyebrow="Feedback" title="Tell us what you think" subtitle="Every message is read by the Talkiee team." />
      <Container narrow style={{ paddingVertical: 40, maxWidth: 600 }}>
        <Card style={{ gap: 18 }}>
          {sent ? (
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 20 }}>
              <Feather name="check-circle" size={48} color={colors.successDot} />
              <AppText variant="h3">Thank you!</AppText>
              <AppText variant="body" align="center">
                We got your feedback. If you left contact details we may reach out.
              </AppText>
              <Button label="Back to chatting" onPress={() => router.replace('/')} />
            </View>
          ) : (
            <>
              <View style={{ gap: 8 }}>
                <AppText weight="semibold" color={colors.ink} size={14}>
                  What’s it about?
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {KINDS.map((k) => (
                    <Chip key={k} label={k} size="sm" selected={kind === k} onPress={() => setKind(k)} />
                  ))}
                </View>
              </View>
              <Field label="Message" placeholder="Tell us more…" value={message} onChangeText={setMessage} multiline maxLength={1000} style={{ minHeight: 120, textAlignVertical: 'top' }} hint={`${message.length}/1000`} />
              <Field label="Email or mobile (optional)" placeholder="So we can reply" value={contact} onChangeText={setContact} />
              <Button label="Send feedback" icon="send" size="lg" full disabled={message.trim().length < 5} loading={loading} onPress={submit} />
            </>
          )}
        </Card>
      </Container>
    </PageShell>
  );
}
