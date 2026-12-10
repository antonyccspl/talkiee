import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHero, PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Card, Container, Field } from '@/components/ui/primitives';
import { FAQList } from '@/components/home/Sections';
import { colors, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { FAQS } from '@/data/content';

const SAFETY = [
  'Never share your phone number, address, OTP or UPI PIN.',
  'If someone asks for money or a “registration fee”, it’s a scam — report them.',
  'Keep your face and background free of ID cards, house numbers or college logos.',
  'You can skip anyone at any time. You don’t owe strangers a conversation.',
];

export default function HelpScreen() {
  const router = useRouter();
  const { isMobile } = useBreakpoint();
  const [q, setQ] = useState('');
  const items = useMemo(() => FAQS.filter((f) => (f.q + f.a).toLowerCase().includes(q.toLowerCase())), [q]);

  const contacts = [
    { icon: 'life-buoy', title: 'Contact support', text: 'Account, payments, anything. Replies in 24h.', on: () => router.push('/support') },
    { icon: 'shield', title: 'Report a safety issue', text: 'Priority handling by our team.', on: () => router.push('/support?category=safety' as any) },
    { icon: 'message-square', title: 'Send feedback', text: 'Bugs, ideas, anything.', on: () => router.push('/feedback') },
  ];

  return (
    <PageShell>
      <PageHero eyebrow="Help centre" title="How can we help?" subtitle="Answers about chatting, safety, sign-in and Premium." />
      <Container narrow style={{ paddingVertical: 40, gap: 28 }}>
        <Field placeholder="Search help articles…" value={q} onChangeText={setQ} left={<Feather name="search" size={18} color={colors.muted} />} />
        {items.length ? <FAQList items={items} /> : <AppText align="center">No results for “{q}”. Try another word.</AppText>}

        <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 14 }}>
          {contacts.map((c) => (
            <Pressable key={c.title} onPress={c.on} style={{ flex: 1 }}>
              <Card style={{ gap: 8, height: '100%' }}>
                <Feather name={c.icon as any} size={20} color={colors.primary} />
                <AppText variant="title">{c.title}</AppText>
                <AppText variant="small">{c.text}</AppText>
              </Card>
            </Pressable>
          ))}
        </View>

        <View style={{ backgroundColor: colors.bgTint, borderRadius: radius.xl, padding: 24, gap: 12, borderWidth: 1, borderColor: colors.primarySoft2 }}>
          <AppText variant="h3">Stay safe on Talkiee</AppText>
          {SAFETY.map((s) => (
            <View key={s} style={{ flexDirection: 'row', gap: 10 }}>
              <Feather name="check-circle" size={17} color={colors.success} style={{ marginTop: 3 }} />
              <AppText variant="body" style={{ flex: 1 }}>
                {s}
              </AppText>
            </View>
          ))}
          <AppText variant="small">
            In an emergency, call 112. For cyber fraud, call 1930 or visit cybercrime.gov.in.
          </AppText>
        </View>
      </Container>
    </PageShell>
  );
}
