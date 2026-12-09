import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { PageShell } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/primitives';
import { BlogCard } from '@/components/home/Sections';
import { colors, radius } from '@/theme';
import { useBreakpoint } from '@/hooks';
import { BLOG_POSTS } from '@/data/content';
import NotFound from '../+not-found';

export default function BlogPost() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { isMobile } = useBreakpoint();
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) return <NotFound />;
  const more = BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(0, 2);

  return (
    <PageShell>
      <Stack.Screen options={{ title: `${post.title} · Talkiee` }} />
      <Container narrow style={{ paddingVertical: 40, gap: 20 }}>
        <AppText variant="label" color={colors.primary}>
          {post.tag} · {post.date} · {post.readMins} min read
        </AppText>
        <AppText variant={isMobile ? 'h2' : 'h1'}>{post.title}</AppText>
        <AppText variant="bodyLg">{post.excerpt}</AppText>
        <LinearGradient colors={post.cover} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: isMobile ? 180 : 300, borderRadius: radius.xxl, alignItems: 'center', justifyContent: 'center' }}>
          <AppText size={96}>{post.emoji}</AppText>
        </LinearGradient>
        {post.body.map((b, i) => (
          <View key={i} style={{ gap: 8 }}>
            {b.h ? <AppText variant="h3">{b.h}</AppText> : null}
            <AppText variant="bodyLg">{b.p}</AppText>
          </View>
        ))}
        <View style={{ backgroundColor: colors.bgTint, padding: 24, borderRadius: radius.xl, gap: 12, alignItems: 'flex-start', marginTop: 12 }}>
          <AppText variant="h3">Ready to try it?</AppText>
          <AppText variant="body">Start a free anonymous chat — no sign-up needed.</AppText>
          <Button label="Start chatting" iconRight="arrow-right" onPress={() => router.push('/text')} />
        </View>
        <AppText variant="h3" style={{ marginTop: 20 }}>
          More from the blog
        </AppText>
        <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 16 }}>
          {more.map((p) => (
            <View key={p.slug} style={{ flex: 1 }}>
              <BlogCard post={p} />
            </View>
          ))}
        </View>
      </Container>
    </PageShell>
  );
}
