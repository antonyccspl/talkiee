import React from 'react';
import { useRouter } from 'expo-router';
import { PageShell } from '@/components/layout/SiteChrome';
import { BlogPreview, CTABand, FAQSection, FeatureBento, Hero, LiveTicker, PremiumCompare, SafetySplit } from '@/components/home/Sections';
import { ChatMode } from '@/services/types';

export default function Home() {
  const router = useRouter();
  const start = (m: ChatMode) => router.push(`/${m}` as any);

  return (
    <PageShell footer>
      <Hero onStart={start} />
      <LiveTicker />
      <FeatureBento />
      <SafetySplit />
      <PremiumCompare />
      <BlogPreview />
      <FAQSection />
      <CTABand onStart={start} />
    </PageShell>
  );
}
