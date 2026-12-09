import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/Modal';
import { colors, gradients, radius, shadow } from '@/theme';
import { useAppStore, useIsPremium } from '@/store/useAppStore';
import { ChatMode, GenderPreference } from '@/services/types';
import { INTERESTS, LANGUAGES, STATE_NAMES } from '@/data/india';
import { useBreakpoint, useOnlineCount } from '@/hooks';

type Icon = keyof typeof Feather.glyphMap;

export const MODE_META: Record<ChatMode, { icon: Icon; label: string; cta: string; share: number; blurb: string }> = {
  text: { icon: 'message-circle', label: 'Text chat', cta: 'Find a match', share: 0.46, blurb: 'Type it out — no camera or mic needed.' },
  voice: { icon: 'mic', label: 'Voice chat', cta: 'Find a match', share: 0.21, blurb: 'Just voices. Your camera stays off.' },
  video: { icon: 'video', label: 'Video chat', cta: 'Find a match', share: 0.33, blurb: 'Face-to-face with someone new.' },
};

const GENDERS: { id: GenderPreference; label: string }[] = [
  { id: 'everyone', label: 'Anyone' },
  { id: 'female', label: 'Women' },
  { id: 'male', label: 'Men' },
];

export function StatePicker({ visible, onClose, onPick, current }: { visible: boolean; onClose: () => void; onPick: (s: string) => void; current?: string }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Select your state" maxWidth={460}>
      <AppText variant="small" style={{ marginBottom: 14 }}>
        We only use the state you pick (never GPS) to find people near you.
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STATE_NAMES.map((s) => (
          <Chip key={s} label={s} size="sm" selected={s === current} onPress={() => onPick(s)} />
        ))}
      </View>
    </Sheet>
  );
}

function Segmented<T extends string>({ options, value, onChange, lockedIds = [] }: { options: { id: T; label: string; icon?: Icon }[]; value: T; onChange: (v: T) => void; lockedIds?: T[] }) {
  return (
    <View style={styles.seg}>
      {options.map((o) => {
        const active = o.id === value;
        const locked = lockedIds.includes(o.id);
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} style={[styles.segItem, active && styles.segActive]} accessibilityRole="radio" accessibilityState={{ checked: active }}>
            {locked ? <Feather name="lock" size={12} color={colors.faint} /> : o.icon ? <Feather name={o.icon} size={14} color={active ? colors.primary : colors.muted} /> : null}
            <AppText weight={active ? 'bold' : 'semibold'} size={14} color={active ? colors.ink : locked ? colors.faint : colors.text}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bottom sheet / dialog with all match filters. Free users see locked options that open the upsell. */
export function FiltersSheet() {
  const open = useAppStore((s) => s.filtersOpen);
  const setOpen = useAppStore((s) => s.setFiltersOpen);
  const premium = useIsPremium();
  const prefs = useAppStore((s) => s.prefs);
  const setPrefs = useAppStore((s) => s.setPrefs);
  const reset = useAppStore((s) => s.resetPremiumPrefs);
  const openPremium = useAppStore((s) => s.openPremium);
  const user = useAppStore((s) => s.user);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const [statePicker, setStatePicker] = useState(false);

  const gate = (reason: Parameters<typeof openPremium>[0], fn: () => void) => {
    if (premium) return fn();
    setOpen(false);
    openPremium(reason);
  };
  const toggle = (list: string[], v: string, max: number) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v].slice(-max));

  return (
    <>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Match filters" maxWidth={520}>
        {!premium ? (
          <Pressable onPress={() => gate('general', () => {})} style={styles.lockBanner}>
            <Feather name="award" size={18} color={colors.gold} />
            <AppText size={13} weight="semibold" color={colors.gold} style={{ flex: 1 }}>
              Filters are part of Premium. Free chats match you with anyone in India.
            </AppText>
            <Feather name="chevron-right" size={18} color={colors.gold} />
          </Pressable>
        ) : null}

        <View style={styles.block}>
          <AppText variant="label">Who</AppText>
          <Segmented
            options={GENDERS}
            value={premium ? prefs.gender : 'everyone'}
            lockedIds={premium ? [] : ['female', 'male']}
            onChange={(g) => (g === 'everyone' ? setPrefs({ gender: g }) : gate('gender', () => setPrefs({ gender: g })))}
          />
        </View>

        <View style={styles.block}>
          <AppText variant="label">Where</AppText>
          <Segmented
            options={[
              { id: 'india', label: 'All of India', icon: 'globe' },
              { id: 'nearby', label: premium && user?.state ? user.state : 'My state', icon: 'map-pin' },
            ]}
            value={premium ? prefs.location : 'india'}
            lockedIds={premium ? [] : ['nearby']}
            onChange={(l) =>
              l === 'india'
                ? setPrefs({ location: l })
                : gate('location', () => (user?.state ? setPrefs({ location: 'nearby' }) : setStatePicker(true)))
            }
          />
          {premium && user?.state ? (
            <AppText variant="small" color={colors.primary} weight="semibold" onPress={() => setStatePicker(true)}>
              Change state
            </AppText>
          ) : null}
        </View>

        <View style={styles.block}>
          <AppText variant="label">Speaks (up to 3)</AppText>
          <View style={styles.wrap}>
            {LANGUAGES.map((l) => (
              <Chip key={l} label={l} size="sm" locked={!premium} selected={premium && prefs.languages.includes(l)} onPress={() => gate('language', () => setPrefs({ languages: toggle(prefs.languages, l, 3) }))} />
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <AppText variant="label">Into (up to 5)</AppText>
          <View style={styles.wrap}>
            {INTERESTS.map((i) => (
              <Chip key={i} label={i} size="sm" locked={!premium} selected={premium && prefs.interests.includes(i)} onPress={() => gate('interests', () => setPrefs({ interests: toggle(prefs.interests, i, 5) }))} />
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Button label="Reset" variant="outline" onPress={reset} style={{ flex: 1 }} />
          <Button label="Apply filters" onPress={() => setOpen(false)} style={{ flex: 2 }} />
        </View>
      </Sheet>
      <StatePicker
        visible={statePicker}
        current={user?.state}
        onClose={() => setStatePicker(false)}
        onPick={(s) => {
          updateProfile({ state: s });
          setPrefs({ location: 'nearby' });
          setStatePicker(false);
        }}
      />
    </>
  );
}

/** Row of tokens describing the active filters + a Filters button. */
export function FilterSummary({ dark, compact }: { dark?: boolean; compact?: boolean }) {
  const premium = useIsPremium();
  const prefs = useAppStore((s) => s.prefs);
  const user = useAppStore((s) => s.user);
  const setOpen = useAppStore((s) => s.setFiltersOpen);

  const p = premium ? prefs : { gender: 'everyone', location: 'india', languages: [], interests: [] };
  const tokens: { icon: Icon; text: string }[] = [
    { icon: 'users', text: p.gender === 'everyone' ? 'Anyone' : p.gender === 'female' ? 'Women' : 'Men' },
    { icon: 'map-pin', text: p.location === 'nearby' && user?.state ? user.state : 'All India' },
    { icon: 'globe', text: p.languages.length ? p.languages.join(', ') : 'Any language' },
  ];
  if (p.interests.length && !compact) tokens.push({ icon: 'hash', text: p.interests.slice(0, 2).join(', ') + (p.interests.length > 2 ? ` +${p.interests.length - 2}` : '') });

  const fg = dark ? 'rgba(255,255,255,0.85)' : colors.text;
  return (
    <View style={styles.summary}>
      {tokens.map((t) => (
        <View key={t.icon} style={[styles.token, dark && { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.14)' }]}>
          <Feather name={t.icon} size={13} color={dark ? '#6EE7B7' : colors.primary} />
          <AppText size={13} weight="semibold" color={fg} numberOfLines={1}>
            {t.text}
          </AppText>
        </View>
      ))}
      <Pressable onPress={() => setOpen(true)} style={(s: any) => [styles.filterBtn, s.hovered && { backgroundColor: colors.primarySoft2 }]} accessibilityLabel="Edit filters">
        <Feather name="sliders" size={14} color={colors.primaryDark} />
        <AppText size={13} weight="bold" color={colors.primaryDark}>
          Filters
        </AppText>
        {!premium ? <Feather name="lock" size={11} color={colors.gold} /> : null}
      </Pressable>
    </View>
  );
}

/** Kept for in-call strips. */
export function MatchPrefsBar({ dark }: { dark?: boolean }) {
  return <FilterSummary dark={dark} compact />;
}

/** The lobby card for every mode: title, filters, a big match button and identity. */
export function MatchLobby({ mode, onStart, children }: { mode: ChatMode; onStart: () => void; children?: React.ReactNode }) {
  const online = useOnlineCount();
  const guest = useAppStore((s) => s.guest);
  const user = useAppStore((s) => s.user);
  const regenerate = useAppStore((s) => s.regenerateGuest);
  const { width, isDesktop } = useBreakpoint();
  const narrow = width < 420;
  const meta = MODE_META[mode];
  const inMode = Math.round(online * meta.share);

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 6 }}>
        <View style={styles.modeTag}>
          <Feather name={meta.icon} size={13} color={colors.primary} />
          <AppText size={12} weight="bold" color={colors.primary}>
            {inMode.toLocaleString('en-IN')} in {meta.label.toLowerCase()} now
          </AppText>
        </View>
        <AppText variant="h2">Who’s next?</AppText>
        <AppText variant="body">{meta.blurb}</AppText>
      </View>

      <View style={{ gap: 10 }}>
        <AppText variant="label">Matching with</AppText>
        <FilterSummary />
      </View>

      {children}

      <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel={meta.cta} style={(s: any) => [{ borderRadius: radius.xl, overflow: 'hidden' }, s.pressed && { transform: [{ scale: 0.99 }] }, shadow(2)]}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.matchBtn}>
          <View style={styles.matchIcon}>
            <Feather name="shuffle" size={20} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText weight="extrabold" color={colors.white} size={18}>
              {meta.cta}
            </AppText>
            <AppText size={12} color="rgba(255,255,255,0.85)">
              Usually under 3 seconds{Platform.OS === 'web' && isDesktop ? ' · press Enter' : ''}
            </AppText>
          </View>
          <Feather name="arrow-right" size={22} color={colors.white} />
        </LinearGradient>
      </Pressable>

      <View style={styles.identity}>
        <View style={styles.idAvatar}>
          <AppText weight="extrabold" color={colors.primary} size={14}>
            {(user?.displayName || guest.handle)[0].toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText size={12} color={colors.muted}>
            Strangers will see you as
          </AppText>
          <AppText weight="bold" color={colors.ink} size={14} numberOfLines={1}>
            @{user?.displayName || guest.handle}
          </AppText>
        </View>
        {!user ? (
          <Pressable onPress={regenerate} style={styles.reroll} accessibilityLabel="New random name">
            <Feather name="refresh-cw" size={14} color={colors.text} />
            {narrow ? null : (
              <AppText size={12} weight="bold" color={colors.text}>
                New name
              </AppText>
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.rules}>
        {[
          ['eye-off', 'Anonymous'],
          ['shield', 'AI moderated'],
          ['user-check', '18+ only'],
        ].map(([i, t]) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name={i as Icon} size={13} color={colors.muted} />
            <AppText size={12} weight="semibold" color={colors.muted}>
              {t}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 4, gap: 4, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: radius.sm },
  segActive: { backgroundColor: colors.surface, ...shadow(1) },
  block: { gap: 10, marginBottom: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lockBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldBorder, marginBottom: 18 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  token: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, maxWidth: 220 },
  filterBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 32, borderRadius: radius.sm, backgroundColor: colors.primarySoft },
  modeTag: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  matchBtn: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 16 },
  matchIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border },
  idAvatar: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  reroll: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32, borderRadius: radius.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  rules: { flexDirection: 'row', justifyContent: 'center', gap: 16, flexWrap: 'wrap' },
});
