import React, { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Container, PulseDot } from '@/components/ui/primitives';
import { MODE_META } from '@/components/chat/MatchSetup';
import { colors, gradients, radius, shadow } from '@/theme';
import { useBreakpoint, useOnlineCount } from '@/hooks';
import { BLOG_POSTS, FAQS, HOW_IT_WORKS } from '@/data/content';
import { formatINR } from '@/data/plans';
import { usePlans } from '@/services/plans';
import { timeAgo, useActivity } from '@/services/activity';
import { ChatMode } from '@/services/types';
import { useAppStore } from '@/store/useAppStore';

type Icon = keyof typeof Feather.glyphMap;
const hoverLift = Platform.OS === 'web' ? ({ transition: 'transform 160ms ease, box-shadow 160ms ease' } as any) : null;

/** Left-aligned section heading with a small eyebrow. */
export function SectionTitle({ title, subtitle, light, eyebrow, center }: { title: string; subtitle?: string; light?: boolean; eyebrow?: string; center?: boolean }) {
  const { isMobile } = useBreakpoint();
  const align = center ? 'center' : 'left';
  return (
    <View style={{ alignItems: center ? 'center' : 'flex-start', gap: 10, marginBottom: isMobile ? 24 : 36 }}>
      {eyebrow ? (
        <AppText variant="label" color={light ? '#6EE7B7' : colors.primary}>
          {eyebrow}
        </AppText>
      ) : null}
      <AppText variant={isMobile ? 'h2' : 'h1'} align={align} color={light ? colors.white : undefined} style={{ maxWidth: 720 }}>
        {title}
      </AppText>
      {subtitle ? (
        <AppText variant="bodyLg" align={align} color={light ? 'rgba(255,255,255,0.75)' : undefined} style={{ maxWidth: 620 }}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}

function Section({ children, tint, dark, tight }: { children: React.ReactNode; tint?: boolean; dark?: boolean; tight?: boolean }) {
  const { isMobile } = useBreakpoint();
  const pad = tight ? (isMobile ? 28 : 40) : isMobile ? 52 : 88;
  return (
    <View style={{ paddingVertical: pad, backgroundColor: dark ? colors.stage : tint ? colors.bgTint : 'transparent' }}>
      <Container>{children}</Container>
    </View>
  );
}

// ---------------------------------------------------------------- Hero

const MODE_ORDER: ChatMode[] = ['text', 'voice', 'video'];
const MODE_ART: Record<ChatMode, readonly [string, string]> = {
  text: ['#047857', '#10B981'],
  voice: ['#0F766E', '#14B8A6'],
  video: ['#065F46', '#B45309'],
};

function ModeCard({ mode, onPress, count, wide }: { mode: ChatMode; onPress: () => void; count: number | null; wide?: boolean }) {
  const meta = MODE_META[mode];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Start ${meta.label}`}
      style={(s: any) => [styles.modeCard, wide && { flexDirection: 'row', alignItems: 'center' }, hoverLift, s.hovered && { transform: [{ translateY: -4 }], ...shadow(3) }]}
    >
      <LinearGradient colors={MODE_ART[mode]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.modeIcon, wide && { marginBottom: 0 }]}>
        <Feather name={meta.icon} size={22} color={colors.white} />
      </LinearGradient>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <AppText weight="extrabold" size={17} color={colors.ink}>
          {meta.label}
        </AppText>
        <AppText variant="small" numberOfLines={2}>
          {meta.blurb}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
          {count ? <PulseDot size={7} /> : <View style={styles.idleDot} />}
          <AppText size={12} weight="bold" color={count ? colors.success : colors.muted}>
            {count === null ? 'Checking…' : count ? `${count.toLocaleString('en-IN')} here now` : 'Be the first here'}
          </AppText>
        </View>
      </View>
      <View style={styles.modeArrow}>
        <Feather name="arrow-up-right" size={18} color={colors.primary} />
      </View>
    </Pressable>
  );
}

export function Hero({ onStart }: { onStart: (m: ChatMode) => void }) {
  const { isMobile, isDesktop } = useBreakpoint();
  const online = useOnlineCount();
  const activity = useActivity();
  return (
    <View style={{ paddingTop: isMobile ? 20 : 40, paddingBottom: isMobile ? 32 : 56 }}>
      <Container>
        <LinearGradient colors={[colors.stage, '#0B2A1E', '#0F3B2B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.heroBand, isMobile && { padding: 22, borderRadius: radius.xl }]}>
          <View style={styles.heroGlow} pointerEvents="none" />
          <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 48 : 28, alignItems: isDesktop ? 'center' : 'stretch' }}>
            <View style={{ flex: isDesktop ? 1.1 : undefined, gap: 18 }}>
              <View style={styles.heroBadge}>
                <PulseDot size={7} />
                <AppText size={12} weight="bold" color="#A7F3D0">
                  {online.toLocaleString('en-IN')} online across India
                </AppText>
              </View>
              <AppText variant={isMobile ? 'h1' : 'display'} color={colors.white}>
                Say hello to{'\n'}
                <AppText variant={isMobile ? 'h1' : 'display'} color="#6EE7B7">
                  someone new.
                </AppText>
              </AppText>
              <AppText variant="bodyLg" color="rgba(255,255,255,0.75)" style={{ maxWidth: 480 }}>
                Talkiee pairs you with a random person from anywhere in India. Pick how you want to talk. No sign-up, no profile, just a guest name.
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 4 }}>
                {[
                  { icon: 'user-x' as Icon, t: 'No sign-up' },
                  { icon: 'shield' as Icon, t: 'Moderated' },
                  { icon: 'lock' as Icon, t: '18+ only' },
                ].map((x) => (
                  <View key={x.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name={x.icon} size={15} color="#6EE7B7" />
                    <AppText size={13} weight="semibold" color="rgba(255,255,255,0.85)">
                      {x.t}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
            <View style={{ flex: isDesktop ? 1 : undefined, gap: 12 }}>
              <AppText variant="label" color="rgba(255,255,255,0.6)">
                Choose how to talk
              </AppText>
              {MODE_ORDER.map((m) => (
                <ModeCard key={m} mode={m} count={activity.loaded ? activity.modes[m] : null} onPress={() => onStart(m)} wide />
              ))}
            </View>
          </View>
        </LinearGradient>
      </Container>
    </View>
  );
}

// ---------------------------------------------------------------- Live ticker

export function LiveTicker() {
  const { width } = useBreakpoint();
  const { recent, loaded } = useActivity();
  const [pos, setPos] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const fade = useState(() => new Animated.Value(1))[0];
  const count = recent.length;
  // Step through the latest real chats, one at a time.
  useEffect(() => {
    if (count < 2) return;
    const t = setInterval(() => {
      Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: false }).start(() => {
        setPos((p) => p + 1);
        setNow(Date.now());
        Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: false }).start();
      });
    }, 4000);
    return () => clearInterval(t);
  }, [fade, count]);
  // Keep "x min ago" fresh even when there is nothing to rotate.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const perRow = width >= 1280 ? 2 : 1;
  const shown = Array.from({ length: Math.min(perRow, count) }, (_, i) => recent[(pos + i) % count]);
  return (
    <Container>
      <View style={styles.ticker}>
        <View style={styles.tickerTag}>
          <PulseDot size={7} />
          <AppText size={12} weight="extrabold" color={colors.primaryDark}>
            LIVE
          </AppText>
        </View>
        <Animated.View style={{ flex: 1, flexDirection: 'row', gap: 22, opacity: fade, overflow: 'hidden' }}>
          {!loaded ? (
            <AppText size={13} color={colors.muted}>
              Loading the latest chats…
            </AppText>
          ) : count === 0 ? (
            <AppText size={13} color={colors.text} numberOfLines={1} style={{ flexShrink: 1 }}>
              No chats in the last 24 hours yet. Be the first to start one!
            </AppText>
          ) : (
            shown.map((e, i) => (
              <View key={e.at + e.handle + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: i === 0 ? 1 : 0.6, flexShrink: 1, minWidth: 0 }}>
                <Feather name={MODE_META[e.mode].icon} size={14} color={colors.primary} />
                <AppText size={13} color={colors.text} numberOfLines={1} style={{ flexShrink: 1 }}>
                  <AppText size={13} weight="bold" color={colors.ink}>
                    {width < 640 || !e.handle ? 'Someone' : '@' + e.handle}
                  </AppText>
                  {e.state ? ` from ${e.state}` : ''} started a {MODE_META[e.mode].label.toLowerCase()}
                  <AppText size={13} color={colors.muted}>
                    {' · '}
                    {timeAgo(e.at, now)}
                  </AppText>
                </AppText>
              </View>
            ))
          )}
        </Animated.View>
      </View>
    </Container>
  );
}

// ---------------------------------------------------------------- Bento features

function Tile({ children, style, dark }: { children: React.ReactNode; style?: any; dark?: boolean }) {
  return <View style={[styles.tile, dark && styles.tileDark, style]}>{children}</View>;
}

function TileHead({ icon, title, text, dark }: { icon: Icon; title: string; text: string; dark?: boolean }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.tileIcon, dark && { backgroundColor: 'rgba(52,211,153,0.14)' }]}>
        <Feather name={icon} size={18} color={dark ? '#6EE7B7' : colors.primary} />
      </View>
      <AppText variant="title" color={dark ? colors.white : undefined}>
        {title}
      </AppText>
      <AppText variant="body" color={dark ? 'rgba(255,255,255,0.7)' : undefined}>
        {text}
      </AppText>
    </View>
  );
}

export function FeatureBento() {
  const { isMobile, isDesktop } = useBreakpoint();
  const row = { flexDirection: isDesktop ? 'row' : 'column', gap: 16 } as const;
  return (
    <Section>
      <SectionTitle eyebrow="Why people stay" title="Built for quick, easy conversations" subtitle="Everything you need to meet someone new, and nothing you don’t." />
      <View style={{ gap: 16 }}>
        <View style={row}>
          <Tile dark style={isDesktop ? { flex: 1.4 } : null}>
            <TileHead dark icon="eye-off" title="Anonymous by default" text="You get a fun guest name like masala_chai_panda. No email, no number, no photo. It disappears when you leave." />
            <View style={styles.handleRow}>
              {['filmy_dosa_otter', 'chill_jalebi_koala', 'desi_monsoon_fox'].map((h) => (
                <View key={h} style={styles.handleChip}>
                  <AppText size={12} weight="bold" color="#A7F3D0">
                    @{h}
                  </AppText>
                </View>
              ))}
            </View>
          </Tile>
          <Tile style={isDesktop ? { flex: 1 } : null}>
            <TileHead icon="shuffle" title="One tap to the next person" text="Not clicking? Hit Next or press Esc and you’re talking to someone new in seconds." />
          </Tile>
        </View>
        <View style={row}>
          <Tile style={isDesktop ? { flex: 1 } : null}>
            <TileHead icon="shield" title="Moderated around the clock" text="Real-time checks plus one-tap reporting and blocking keep chats respectful." />
          </Tile>
          <Tile style={isDesktop ? { flex: 1 } : null}>
            <TileHead icon="map" title="Made for India" text="Match across the country, or go Premium to meet people from your state or in your language." />
          </Tile>
          <Tile style={[isDesktop ? { flex: 1 } : null, { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft2 }]}>
            <TileHead icon="smartphone" title="Works in your browser" text="Chrome, Safari, any phone. No app to install, no storage used." />
          </Tile>
        </View>
      </View>
      <View style={[styles.steps, isMobile && { flexDirection: 'column' }]}>
        {HOW_IT_WORKS.map((s, i) => (
          <View key={s.title} style={styles.step}>
            <View style={styles.stepNum}>
              <AppText weight="extrabold" size={14} color={colors.white}>
                {i + 1}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppText weight="bold" color={colors.ink} size={15}>
                {s.title}
              </AppText>
              <AppText variant="small">{s.text}</AppText>
            </View>
          </View>
        ))}
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------- Safety split

export function SafetySplit() {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const points = [
    'Your number, name and exact location are never shown',
    'Report or block anyone in one tap, mid-chat',
    'Strictly 18+, with an age check before every first chat',
    'Content that breaks our guidelines is removed fast',
  ];
  return (
    <Section dark>
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 36, alignItems: isDesktop ? 'center' : 'stretch' }}>
        <View style={{ flex: 1 }}>
          <SectionTitle light eyebrow="Safety first" title="Talk freely. We’ve got your back." subtitle="Strangers should feel like a fun surprise, not a risk. Here is how Talkiee protects you." />
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Button label="Community guidelines" variant="white" icon="book-open" onPress={() => router.push('/legal/guidelines' as any)} />
            <Button label="Safety help" variant="outlineWhite" onPress={() => router.push('/help')} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 12 }}>
          {points.map((p) => (
            <View key={p} style={styles.safeRow}>
              <View style={styles.safeCheck}>
                <Feather name="check" size={15} color={colors.stage} />
              </View>
              <AppText size={15} weight="semibold" color={colors.white} style={{ flex: 1 }}>
                {p}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------- Free vs Premium

const COMPARE: { label: string; free: boolean | string; premium: boolean | string }[] = [
  { label: 'Text, voice & video chat', free: true, premium: true },
  { label: 'Unlimited Next', free: true, premium: true },
  { label: 'Gender filter', free: false, premium: true },
  { label: 'State & nearby matching', free: false, premium: true },
  { label: 'Language & interest matching', free: false, premium: true },
  { label: 'See stranger details', free: 'Interests only', premium: 'Gender, state, languages' },
  { label: 'Photos & voice notes', free: false, premium: true },
  { label: 'Ads', free: 'Some', premium: 'None' },
];

function Cell({ v, strong }: { v: boolean | string; strong?: boolean }) {
  if (typeof v === 'string')
    return (
      <AppText size={13} weight={strong ? 'bold' : 'medium'} color={strong ? colors.primaryDark : colors.muted} align="center">
        {v}
      </AppText>
    );
  return v ? <Feather name="check-circle" size={18} color={strong ? colors.primary : colors.success} /> : <Feather name="minus" size={18} color={colors.faint} />;
}

export function PremiumCompare() {
  const { isMobile, isDesktop } = useBreakpoint();
  const openPremium = useAppStore((s) => s.openPremium);
  const plans = usePlans();
  const cheapest = plans.reduce((a, b) => (a.price < b.price ? a : b), plans[0]);
  return (
    <Section tint>
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 36 }}>
        <View style={{ flex: isDesktop ? 0.8 : undefined }}>
          <SectionTitle eyebrow="Talkiee Premium" title="Free forever. Better with filters." subtitle="Chatting is always free. Premium lets you choose who you meet." />
          <View style={styles.priceCard}>
            <AppText variant="small">Plans start at</AppText>
            <AppText variant="h1" color={colors.ink}>
              {formatINR(cheapest.price)}
              <AppText variant="body"> / {cheapest.period}</AppText>
            </AppText>
            <AppText variant="small" style={{ marginBottom: 14 }}>
              Pay with UPI, cards or net banking. No auto-renew.
            </AppText>
            <Button label="See Premium plans" icon="star" variant="gold" onPress={() => openPremium('general')} full />
          </View>
        </View>
        <View style={[styles.table, { flex: isDesktop ? 1.2 : undefined }]}>
          <View style={[styles.tr, { borderTopWidth: 0, backgroundColor: colors.surfaceAlt }]}>
            <AppText weight="bold" size={13} color={colors.muted} style={{ flex: 1.6 }}>
              Feature
            </AppText>
            <AppText weight="bold" size={13} color={colors.muted} align="center" style={{ flex: 1 }}>
              Free
            </AppText>
            <AppText weight="extrabold" size={13} color={colors.primary} align="center" style={{ flex: 1 }}>
              Premium
            </AppText>
          </View>
          {COMPARE.map((r) => (
            <View key={r.label} style={styles.tr}>
              <AppText size={isMobile ? 13 : 14} weight="semibold" color={colors.ink} style={{ flex: 1.6 }}>
                {r.label}
              </AppText>
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Cell v={r.free} />
              </View>
              <View style={{ flex: 1, alignItems: 'center' }}>
                <Cell v={r.premium} strong />
              </View>
            </View>
          ))}
        </View>
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------- Blog

export function BlogCard({ post }: { post: (typeof BLOG_POSTS)[number] }) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(`/blog/${post.slug}` as any)} style={(s: any) => [styles.blogCard, hoverLift, s.hovered && { transform: [{ translateY: -3 }], ...shadow(2) }]}>
      <LinearGradient colors={post.cover} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.blogCover}>
        <AppText size={48}>{post.emoji}</AppText>
        <View style={styles.blogTag}>
          <AppText size={11} weight="bold" color={colors.white}>
            {post.tag}
          </AppText>
        </View>
      </LinearGradient>
      <View style={{ padding: 18, gap: 8, flex: 1 }}>
        <AppText variant="title" numberOfLines={2}>
          {post.title}
        </AppText>
        <AppText variant="small" numberOfLines={2}>
          {post.excerpt}
        </AppText>
        <AppText size={12} color={colors.faint} style={{ marginTop: 'auto', paddingTop: 6 }}>
          {post.date} · {post.readMins} min read
        </AppText>
      </View>
    </Pressable>
  );
}

export function BlogPreview() {
  const router = useRouter();
  const { isMobile, isTablet } = useBreakpoint();
  return (
    <Section>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <SectionTitle eyebrow="Read" title="Guides & stories" />
        <View style={{ marginBottom: isMobile ? 24 : 36 }}>
          <Button label="All posts" variant="outline" size="sm" iconRight="arrow-right" onPress={() => router.push('/blog')} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8 }}>
        {BLOG_POSTS.slice(0, 3).map((p) => (
          <View key={p.slug} style={{ width: isMobile ? '100%' : isTablet ? '50%' : '33.33%', padding: 8 }}>
            <BlogCard post={p} />
          </View>
        ))}
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------- FAQ

export function FAQList({ items = FAQS }: { items?: typeof FAQS }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <View style={styles.faqWrap}>
      {items.map((f, i) => {
        const isOpen = open === i;
        return (
          <Pressable key={f.q} onPress={() => setOpen(isOpen ? null : i)} style={[styles.faq, i === 0 && { borderTopWidth: 0 }]} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <AppText weight="bold" size={15} color={isOpen ? colors.primaryDark : colors.ink} style={{ flex: 1 }}>
                {f.q}
              </AppText>
              <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={isOpen ? colors.primary : colors.muted} />
            </View>
            {isOpen ? (
              <AppText variant="body" style={{ marginTop: 8 }}>
                {f.a}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function FAQSection() {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  return (
    <Section tint>
      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: isDesktop ? 48 : 8 }}>
        <View style={{ flex: isDesktop ? 0.7 : undefined }}>
          <SectionTitle eyebrow="Questions" title="Good to know" subtitle="Quick answers about Talkiee, Premium and staying safe." />
          <Button label="Visit help centre" variant="outline" icon="help-circle" onPress={() => router.push('/help')} style={{ alignSelf: 'flex-start', marginBottom: 20 }} />
        </View>
        <View style={{ flex: isDesktop ? 1.3 : undefined }}>
          <FAQList items={FAQS.slice(0, 6)} />
        </View>
      </View>
    </Section>
  );
}

// ---------------------------------------------------------------- Closing CTA

export function CTABand({ onStart }: { onStart: (m: ChatMode) => void }) {
  const { isMobile } = useBreakpoint();
  return (
    <Section tight>
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.cta, isMobile && { padding: 24, flexDirection: 'column', alignItems: 'flex-start' }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <AppText variant={isMobile ? 'h2' : 'h1'} color={colors.white}>
            Someone’s waiting to say hi.
          </AppText>
          <AppText variant="bodyLg" color="rgba(255,255,255,0.85)">
            Jump in. It takes about three seconds.
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {MODE_ORDER.map((m) => (
            <Button key={m} label={MODE_META[m].label.replace(' chat', '')} icon={MODE_META[m].icon} variant={m === 'text' ? 'white' : 'outlineWhite'} onPress={() => onStart(m)} />
          ))}
        </View>
      </LinearGradient>
    </Section>
  );
}

const styles = StyleSheet.create({
  heroBand: { borderRadius: 32, padding: 48, overflow: 'hidden' },
  heroGlow: { position: 'absolute', width: 520, height: 520, borderRadius: 260, right: -160, top: -220, backgroundColor: 'rgba(16,185,129,0.18)' },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(52,211,153,0.12)', borderWidth: 1, borderColor: 'rgba(52,211,153,0.25)' },
  modeCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 16, gap: 14, ...shadow(1) },
  modeIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  modeArrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  ticker: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  idleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted, opacity: 0.5 },
  tickerTag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  tile: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 24, borderWidth: 1, borderColor: colors.border, gap: 16 },
  tileDark: { backgroundColor: colors.stage, borderColor: colors.stage },
  tileIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  handleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  handleChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(52,211,153,0.12)' },
  steps: { flexDirection: 'row', gap: 16, marginTop: 28 },
  step: { flex: 1, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNum: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  safeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  safeCheck: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#6EE7B7', alignItems: 'center', justifyContent: 'center' },
  priceCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 22, borderWidth: 1, borderColor: colors.border, gap: 2, ...shadow(1) },
  table: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 16, borderTopWidth: 1, borderColor: colors.border },
  blogCard: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', height: '100%' },
  blogCover: { height: 140, alignItems: 'center', justifyContent: 'center' },
  blogTag: { position: 'absolute', left: 12, top: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.25)' },
  faqWrap: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  faq: { paddingVertical: 16, paddingHorizontal: 18, borderTopWidth: 1, borderColor: colors.border },
  cta: { borderRadius: 28, padding: 40, flexDirection: 'row', alignItems: 'center', gap: 24 },
});
