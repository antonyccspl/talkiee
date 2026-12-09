import React, { useState } from 'react';
import { View } from 'react-native';
import { PageHero, PageShell } from '@/components/layout/SiteChrome';
import { Chip, Container } from '@/components/ui/primitives';
import { BlogCard } from '@/components/home/Sections';
import { useBreakpoint } from '@/hooks';
import { BLOG_POSTS } from '@/data/content';

export default function BlogIndex() {
  const { isMobile, isTablet } = useBreakpoint();
  const tags = ['All', ...new Set(BLOG_POSTS.map((p) => p.tag))];
  const [tag, setTag] = useState('All');
  const posts = BLOG_POSTS.filter((p) => tag === 'All' || p.tag === tag);

  return (
    <PageShell>
      <PageHero eyebrow="Talkiee blog" title="Tips, stories & safety guides" subtitle="Everything about meeting new people online — the safe and fun way." />
      <Container style={{ paddingVertical: 40, gap: 24 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {tags.map((t) => (
            <Chip key={t} label={t} size="sm" selected={tag === t} onPress={() => setTag(t)} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -10 }}>
          {posts.map((p) => (
            <View key={p.slug} style={{ width: isMobile ? '100%' : isTablet ? '50%' : '33.33%', padding: 10 }}>
              <BlogCard post={p} />
            </View>
          ))}
        </View>
      </Container>
    </PageShell>
  );
}
