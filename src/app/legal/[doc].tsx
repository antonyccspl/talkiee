import React from 'react';
import { Pressable, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Container } from '@/components/ui/primitives';
import { colors, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { LEGAL, LegalKey } from '@/data/content';
import NotFound from '../+not-found';

export default function LegalDoc() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const data = LEGAL[doc as LegalKey];
  if (!data) return <NotFound />;

  return (
    <PageShell>
      <Stack.Screen options={{ title: `${data.title} · Talkiee` }} />
      <Container style={{ paddingVertical: 40, flexDirection: isDesktop ? 'row' : 'column', gap: 32, maxWidth: 1000 }}>
        <View style={{ width: isDesktop ? 240 : '100%', gap: 4 }}>
          <AppText variant="label" style={{ marginBottom: 8 }}>
            Legal
          </AppText>
          {(Object.keys(LEGAL) as LegalKey[]).map((k) => (
            <Pressable key={k} onPress={() => router.replace(`/legal/${k}` as any)} style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: k === doc ? colors.primarySoft : 'transparent' }}>
              <AppText weight="semibold" size={14} color={k === doc ? colors.primary : colors.text}>
                {LEGAL[k].title}
              </AppText>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1, gap: 18 }}>
          <AppText variant="h1">{data.title}</AppText>
          <AppText variant="small">Last updated {data.updated}</AppText>
          <View style={{ padding: 14, borderRadius: radius.md, backgroundColor: colors.accentSoft }}>
            <AppText variant="small" color={colors.accent} weight="semibold">
              Draft placeholder text for the prototype. Have this reviewed by a lawyer before launch.
            </AppText>
          </View>
          {data.sections.map((s) => (
            <View key={s.h} style={{ gap: 6 }}>
              <AppText variant="h3">{s.h}</AppText>
              <AppText variant="bodyLg">{s.p}</AppText>
              {s.link ? <Button label={s.link.label} icon="life-buoy" variant="outline" size="sm" onPress={() => router.push(s.link!.href as any)} style={{ alignSelf: 'flex-start', marginTop: 4 }} /> : null}
            </View>
          ))}
        </View>
      </Container>
    </PageShell>
  );
}
