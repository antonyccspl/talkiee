import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, layout, radius, shadow } from '@/theme';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Logo, LogoMark } from '@/components/ui/Logo';
import { Container, PulseDot } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/Modal';
import { useBreakpoint, useOnlineCount } from '@/hooks';
import { useAppStore, useIsPremium } from '@/store/useAppStore';
import { maskPhone } from '@/services/auth';
import { UI_LANGUAGES } from '@/data/india';
import { formatINR } from '@/data/plans';
import { useCheapestPlan } from '@/services/plans';
import { useSupportUnread } from '@/services/support';

type Icon = keyof typeof Feather.glyphMap;
const CHAT_NAV: { label: string; href: string; icon: Icon; short: string }[] = [
  { label: 'Home', short: 'Home', href: '/', icon: 'home' },
  { label: 'Text chat', short: 'Text', href: '/text', icon: 'message-circle' },
  { label: 'Voice chat', short: 'Voice', href: '/voice', icon: 'mic' },
  { label: 'Video chat', short: 'Video', href: '/video', icon: 'video' },
];
const EXPLORE_NAV: { label: string; href: string; icon: Icon }[] = [
  { label: 'Premium', href: '/premium', icon: 'award' },
  { label: 'Invite friends', href: '/invite', icon: 'gift' },
  { label: 'Blog', href: '/blog', icon: 'book-open' },
  { label: 'Help & safety', href: '/help', icon: 'life-buoy' },
];
const FULLSCREEN = ['/login', '/checkout'];

const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));

/** Screens call this to hide navigation while a chat/call is running. */
export function useImmersive(on: boolean) {
  const set = useAppStore((s) => s.setImmersive);
  useEffect(() => {
    set(on);
    return () => set(false);
  }, [on, set]);
}

export function OnlineBadge({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  const count = useOnlineCount();
  return (
    <View style={[styles.online, dark && { backgroundColor: 'rgba(52,211,153,0.12)', borderColor: 'rgba(52,211,153,0.25)' }]}>
      <PulseDot />
      <AppText size={12} weight="bold" color={dark ? '#6EE7B7' : colors.success}>
        {compact && count >= 1000 ? `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k` : count.toLocaleString('en-IN')} online
      </AppText>
    </View>
  );
}

function SidebarItem({ label, icon, active, collapsed, onPress, badge, dense }: { label: string; icon: Icon; active: boolean; collapsed: boolean; onPress: () => void; badge?: number; dense?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={(s: any) => [
        styles.sideItem,
        dense && { height: 38 },
        collapsed && { justifyContent: 'center', paddingHorizontal: 0 },
        (s.hovered || active) && { backgroundColor: active ? 'rgba(52,211,153,0.14)' : 'rgba(255,255,255,0.05)' },
        Platform.OS === 'web' && ({ transition: 'background-color 120ms ease' } as any),
      ]}
    >
      {active && !collapsed ? <View style={styles.sideActiveBar} /> : null}
      <View>
        <Feather name={icon} size={19} color={active ? '#6EE7B7' : 'rgba(255,255,255,0.7)'} />
        {badge && collapsed ? <View style={styles.dotBadge} /> : null}
      </View>
      {!collapsed ? (
        <AppText weight={active ? 'bold' : 'semibold'} size={14} color={active ? colors.white : 'rgba(255,255,255,0.75)'} style={{ flex: 1 }}>
          {label}
        </AppText>
      ) : null}
      {badge && !collapsed ? (
        <View style={styles.countBadge}>
          <AppText size={11} weight="extrabold" color={colors.white}>
            {badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

function Sidebar({ collapsed }: { collapsed: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAppStore((s) => s.user);
  const guest = useAppStore((s) => s.guest);
  const openPremium = useAppStore((s) => s.openPremium);
  const premium = useIsPremium();
  const cheapest = useCheapestPlan();
  const unread = useSupportUnread();
  // Short windows: drop the Premium promo card (Premium is still in the menu) so the account row never falls off-screen.
  const { height } = useWindowDimensions();
  const showUpsell = !premium && height >= 820;
  const dense = height < 760;

  return (
    <View style={[styles.sidebar, { width: collapsed ? layout.sidebarCollapsed : layout.sidebar }]}>
      <View style={{ paddingHorizontal: collapsed ? 0 : 10, alignItems: collapsed ? 'center' : 'flex-start', marginBottom: 22 }}>
        {collapsed ? (
          <Pressable onPress={() => router.navigate('/')} accessibilityLabel="Home">
            <LogoMark size={36} />
          </Pressable>
        ) : (
          <Logo light />
        )}
      </View>

      <ScrollView style={styles.sideScroll} contentContainerStyle={{ paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
      {!collapsed ? (
        <AppText variant="label" color="rgba(255,255,255,0.4)" style={styles.sideLabel}>
          Start talking
        </AppText>
      ) : null}
      <View style={{ gap: 2 }}>
        {CHAT_NAV.map((n) => (
          <SidebarItem key={n.href} label={n.label} icon={n.icon} collapsed={collapsed} dense={dense} active={isActive(pathname, n.href)} onPress={() => router.navigate(n.href as any)} />
        ))}
      </View>

      {!collapsed ? (
        <AppText variant="label" color="rgba(255,255,255,0.4)" style={[styles.sideLabel, { marginTop: 22 }]}>
          Explore
        </AppText>
      ) : (
        <View style={{ height: 18 }} />
      )}
      <View style={{ gap: 2 }}>
        {EXPLORE_NAV.map((n) => (
          <SidebarItem key={n.href} label={n.label} icon={n.icon} collapsed={collapsed} dense={dense} active={isActive(pathname, n.href)} onPress={() => router.navigate(n.href as any)} />
        ))}
        <SidebarItem label={unread ? 'Support replied' : 'Support'} icon="inbox" collapsed={collapsed} dense={dense} active={isActive(pathname, '/support')} badge={unread} onPress={() => router.navigate('/support')} />
      </View>
      </ScrollView>

      {!collapsed ? (
        <View style={styles.sideBottom}>
          <OnlineBadge dark />
          {showUpsell ? (
            <Pressable onPress={() => openPremium('general')}>
              <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.upsell}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name="award" size={16} color="#FDE68A" />
                  <AppText weight="extrabold" color={colors.white} size={14}>
                    Talkiee Premium
                  </AppText>
                </View>
                <AppText size={12} color="rgba(255,255,255,0.85)">
                  Filters by gender, state & language.{cheapest ? ` From ${formatINR(cheapest.price)}.` : ''}
                </AppText>
              </LinearGradient>
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.navigate(user ? '/account' : '/login')} style={(s: any) => [styles.acctRow, s.hovered && { backgroundColor: 'rgba(255,255,255,0.06)' }]}>
            <View style={styles.acctAvatar}>
              <Feather name={user ? 'user' : 'smartphone'} size={15} color="#6EE7B7" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText weight="bold" color={colors.white} size={13} numberOfLines={1}>
                {user ? user.displayName || 'My account' : 'Sign in'}
              </AppText>
              <AppText size={11} color="rgba(255,255,255,0.5)" numberOfLines={1}>
                {user ? maskPhone(user.phone) : `Guest · @${guest.handle}`}
              </AppText>
            </View>
            {premium ? <Feather name="award" size={15} color="#FCD34D" /> : <Feather name="chevron-right" size={16} color="rgba(255,255,255,0.4)" />}
          </Pressable>
        </View>
      ) : (
        <View style={[styles.sideBottom, { alignItems: 'center' }]}>
          <SidebarItem label="Account" icon="user" collapsed active={pathname === '/account'} onPress={() => router.navigate(user ? '/account' : '/login')} />
        </View>
      )}
    </View>
  );
}

function MobileTopBar() {
  const router = useRouter();
  const premium = useIsPremium();
  const openPremium = useAppStore((s) => s.openPremium);
  const unread = useSupportUnread();
  return (
    <View style={styles.topBar}>
      <Logo size={28} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <OnlineBadge compact />
        {unread ? (
          <Pressable onPress={() => router.navigate('/support')} style={[styles.topIcon, { backgroundColor: colors.primarySoft }]} accessibilityLabel={`${unread} new support ${unread === 1 ? 'reply' : 'replies'}`}>
            <Feather name="inbox" size={18} color={colors.primary} />
            <View style={styles.dotBadge} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => (premium ? router.navigate('/account') : openPremium('general'))} style={styles.topIcon} accessibilityLabel="Premium">
          <Feather name="award" size={18} color={colors.gold} />
        </Pressable>
      </View>
    </View>
  );
}

function BottomTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const user = useAppStore((s) => s.user);
  const moreActive = !CHAT_NAV.some((n) => isActive(pathname, n.href));
  const unread = useSupportUnread();

  const moreLinks: { label: string; href: string; icon: Icon }[] = [
    { label: user ? 'My account' : 'Sign in with mobile', href: user ? '/account' : '/login', icon: user ? 'user' : 'smartphone' },
    ...EXPLORE_NAV,
    { label: unread ? `Support · ${unread} new ${unread === 1 ? 'reply' : 'replies'}` : 'Contact support', href: '/support', icon: unread ? 'inbox' : 'life-buoy' },
    { label: 'Invite friends · free Premium', href: '/invite', icon: 'gift' },
    { label: 'Send feedback', href: '/feedback', icon: 'message-square' },
    { label: 'Terms & privacy', href: '/legal/terms', icon: 'file-text' },
  ];

  return (
    <>
      <View style={styles.tabs}>
        {CHAT_NAV.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Pressable key={n.href} onPress={() => router.navigate(n.href as any)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={n.label}>
              <View style={[styles.tabIcon, active && { backgroundColor: colors.primarySoft }]}>
                <Feather name={n.icon} size={19} color={active ? colors.primary : colors.muted} />
              </View>
              <AppText size={11} weight={active ? 'bold' : 'semibold'} color={active ? colors.primary : colors.muted}>
                {n.short}
              </AppText>
            </Pressable>
          );
        })}
        <Pressable onPress={() => setMore(true)} style={styles.tab} accessibilityLabel="More">
          <View style={[styles.tabIcon, moreActive && { backgroundColor: colors.primarySoft }]}>
            <Feather name="grid" size={19} color={moreActive ? colors.primary : colors.muted} />
            {unread ? <View style={styles.dotBadge} /> : null}
          </View>
          <AppText size={11} weight={moreActive ? 'bold' : 'semibold'} color={moreActive ? colors.primary : colors.muted}>
            More
          </AppText>
        </Pressable>
      </View>
      <Sheet visible={more} onClose={() => setMore(false)} title="More">
        <View style={{ gap: 4 }}>
          {moreLinks.map((l) => (
            <Pressable
              key={l.href}
              onPress={() => {
                setMore(false);
                router.navigate(l.href as any);
              }}
              style={styles.moreItem}
            >
              <View style={styles.moreIcon}>
                <Feather name={l.icon} size={17} color={colors.primary} />
              </View>
              <AppText weight="semibold" color={colors.ink} style={{ flex: 1 }}>
                {l.label}
              </AppText>
              <Feather name="chevron-right" size={18} color={colors.faint} />
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}

/** Persistent app navigation. Wraps every route from the root layout. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const immersive = useAppStore((s) => s.immersive);
  const { isDesktop, width } = useBreakpoint();
  const fullscreen = FULLSCREEN.some((p) => pathname.startsWith(p));

  if (fullscreen) return <View style={{ flex: 1 }}>{children}</View>;

  if (isDesktop) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <Sidebar collapsed={immersive || width < 1200} />
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {!immersive ? <MobileTopBar /> : null}
      <View style={{ flex: 1, minHeight: 0 }}>{children}</View>
      {!immersive ? <BottomTabs /> : null}
    </View>
  );
}

/** In-content header used on the chat lobbies. */
export function ScreenHeader({ title, subtitle, icon, right }: { title: string; subtitle?: string; icon: Icon; right?: React.ReactNode }) {
  const { isMobile, isDesktop } = useBreakpoint();
  return (
    <View style={[styles.screenHeader, isMobile && { paddingHorizontal: 16, paddingVertical: 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 }}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.headerIcon}>
          <Feather name={icon} size={18} color={colors.white} />
        </LinearGradient>
        <View style={{ flexShrink: 1 }}>
          <AppText variant="title" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="small" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
      {isDesktop ? right : null}
    </View>
  );
}

export function SiteFooter() {
  const router = useRouter();
  const { isDesktop } = useBreakpoint();
  const uiLanguage = useAppStore((s) => s.uiLanguage);
  const setUiLanguage = useAppStore((s) => s.setUiLanguage);
  const toast = useAppStore((s) => s.toast);
  const links = [
    { label: 'Premium', href: '/premium' },
    { label: 'Invite friends', href: '/invite' },
    { label: 'Blog', href: '/blog' },
    { label: 'Help', href: '/help' },
    { label: 'Contact support', href: '/support' },
    { label: 'Feedback', href: '/feedback' },
    { label: 'Privacy', href: '/legal/privacy' },
    { label: 'Terms', href: '/legal/terms' },
    { label: 'Refunds', href: '/legal/refund' },
    { label: 'Child safety', href: '/legal/child-safety' },
    { label: 'Guidelines', href: '/legal/guidelines' },
  ];
  return (
    <View style={{ backgroundColor: colors.sidebar, paddingVertical: 40 }}>
      <Container style={{ gap: 24 }}>
        <View style={{ flexDirection: isDesktop ? 'row' : 'column', justifyContent: 'space-between', gap: 20 }}>
          <View style={{ gap: 10, maxWidth: 360, flexShrink: 1 }}>
            <Logo light />
            <AppText size={14} color="rgba(255,255,255,0.6)">
              Anonymous text, voice & video conversations for India. Free, moderated, 18+.
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, maxWidth: 520, flexShrink: 1, alignContent: 'flex-start' }}>
            {links.map((l) => (
              <Pressable key={l.href} onPress={() => router.navigate(l.href as any)}>
                {(s: any) => (
                  <AppText size={14} weight="semibold" color={s.hovered ? '#6EE7B7' : 'rgba(255,255,255,0.8)'}>
                    {l.label}
                  </AppText>
                )}
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {UI_LANGUAGES.map((l) => (
            <Pressable
              key={l.code}
              onPress={() => {
                setUiLanguage(l.code);
                if (l.code !== 'en') toast(`${l.label} translation coming soon`);
              }}
              style={[styles.langChip, uiLanguage === l.code && { backgroundColor: 'rgba(52,211,153,0.16)', borderColor: 'rgba(52,211,153,0.4)' }]}
            >
              <AppText size={13} weight="semibold" color={uiLanguage === l.code ? '#6EE7B7' : 'rgba(255,255,255,0.7)'}>
                {l.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        <View style={{ borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.1)', paddingTop: 18 }}>
          <AppText size={12} color="rgba(255,255,255,0.45)">
            © 2026 Talkiee · Made in India · Not affiliated with any other chat service.
          </AppText>
        </View>
      </Container>
    </View>
  );
}

/** Scrollable page body (navigation comes from AppShell). */
export function PageShell({ children, footer = false, tint }: { children: React.ReactNode; footer?: boolean; tint?: boolean }) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: tint ? colors.bgTint : colors.bg }} contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ flexGrow: 1 }}>{children}</View>
      {footer ? <SiteFooter /> : null}
    </ScrollView>
  );
}

export function PageHero({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) {
  const { isMobile } = useBreakpoint();
  return (
    <View style={{ paddingTop: isMobile ? 28 : 48, paddingBottom: isMobile ? 24 : 36 }}>
      <Container style={{ gap: 10 }}>
        {eyebrow ? (
          <View style={styles.eyebrow}>
            <AppText variant="label" color={colors.primary}>
              {eyebrow}
            </AppText>
          </View>
        ) : null}
        <AppText variant={isMobile ? 'h2' : 'h1'}>{title}</AppText>
        {subtitle ? (
          <AppText variant="bodyLg" style={{ maxWidth: 640 }}>
            {subtitle}
          </AppText>
        ) : null}
      </Container>
    </View>
  );
}

export function PremiumButton() {
  const premium = useIsPremium();
  const openPremium = useAppStore((s) => s.openPremium);
  const router = useRouter();
  if (premium) return <Button label="Premium" icon="award" variant="gold" size="sm" onPress={() => router.navigate('/account')} />;
  return <Button label="Unlock filters" icon="award" variant="gold" size="sm" onPress={() => openPremium('general')} />;
}

const styles = StyleSheet.create({
  sidebar: { backgroundColor: colors.sidebar, paddingVertical: 20, paddingHorizontal: 12, height: '100%' },
  sideLabel: { paddingHorizontal: 12, marginBottom: 8 },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 12, borderRadius: radius.md },
  sideActiveBar: { position: 'absolute', left: -12, top: 10, bottom: 10, width: 3, borderRadius: 2, backgroundColor: '#34D399' },
  upsell: { borderRadius: radius.lg, padding: 14, gap: 4 },
  sideScroll: { flex: 1, minHeight: 0, marginHorizontal: -12, paddingHorizontal: 12 },
  sideBottom: { gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  acctRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: radius.md },
  acctAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(52,211,153,0.14)', alignItems: 'center', justifyContent: 'center' },
  online: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.successSoft, borderWidth: 1, borderColor: colors.successBorder },
  topBar: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border },
  dotBadge: { position: 'absolute', top: -2, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.white },
  countBadge: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  topIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', height: 66, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, paddingHorizontal: 6, ...shadow(2) },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabIcon: { width: 48, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  moreItem: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  moreIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  screenHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  headerIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  langChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  eyebrow: { alignSelf: 'flex-start', backgroundColor: colors.primarySoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
});
