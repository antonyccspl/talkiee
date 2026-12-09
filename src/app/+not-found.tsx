import React from 'react';
import { useRouter } from 'expo-router';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/primitives';
import { colors } from '@/theme';

export default function NotFound() {
  const router = useRouter();
  return (
    <PageShell>
      <Container narrow style={{ paddingVertical: 96, alignItems: 'center', gap: 14 }}>
        <AppText size={72}>🤷</AppText>
        <AppText variant="h1" align="center">
          Page not found
        </AppText>
        <AppText variant="bodyLg" align="center" color={colors.muted}>
          This page skipped you. Let’s find you someone to talk to instead.
        </AppText>
        <Button label="Go home" icon="home" onPress={() => router.replace('/')} />
      </Container>
    </PageShell>
  );
}
