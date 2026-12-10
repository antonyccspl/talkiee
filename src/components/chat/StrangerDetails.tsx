import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Modal';
import { colors, radius } from '@/theme';
import { Stranger } from '@/services/types';
import { useAppStore, useIsPremium } from '@/store/useAppStore';
import { GradientAvatar } from './TextChatParts';

const GENDER_LABEL = { male: 'Male', female: 'Female', other: 'Other' } as const;

/** One-line meta under a stranger's name. Free users only see shared interests. */
export function StrangerDetails({ stranger, dark }: { stranger: Stranger; dark?: boolean; compact?: boolean }) {
  const premium = useIsPremium();
  const fg = dark ? 'rgba(255,255,255,0.8)' : colors.muted;
  const premiumText = [stranger.gender ? GENDER_LABEL[stranger.gender] : null, stranger.state].filter(Boolean).join(' · ') || 'Details not shared';
  const text = premium ? premiumText : stranger.interests.length ? `Into ${stranger.interests.slice(0, 2).join(', ')}` : 'Up for a chat';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Feather name={premium ? 'map-pin' : 'hash'} size={12} color={dark ? '#6EE7B7' : colors.primary} />
      <AppText size={12} weight="semibold" color={fg} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

/** Profile sheet behind the ⓘ button: details are revealed with Premium. */
export function StrangerProfileSheet({ stranger, visible, onClose, onReport }: { stranger: Stranger | null; visible: boolean; onClose: () => void; onReport: () => void }) {
  const premium = useIsPremium();
  const openPremium = useAppStore((s) => s.openPremium);
  if (!stranger) return null;

  const rows: { icon: keyof typeof Feather.glyphMap; k: string; v: string; locked: boolean }[] = [
    { icon: 'user', k: 'Gender', v: stranger.gender ? GENDER_LABEL[stranger.gender] : 'Not shared', locked: !premium },
    { icon: 'map-pin', k: 'From', v: [stranger.city, stranger.state].filter(Boolean).join(', ') || 'Not shared', locked: !premium },
    { icon: 'globe', k: 'Speaks', v: stranger.languages.join(', ') || 'Not shared', locked: !premium },
    { icon: 'hash', k: 'Into', v: stranger.interests.join(', ') || 'Not shared', locked: false },
  ];

  return (
    <Sheet visible={visible} onClose={onClose} maxWidth={420}>
      <View style={{ alignItems: 'center', gap: 8, marginBottom: 18 }}>
        <GradientAvatar name={stranger.handle} size={72} online />
        <AppText variant="h3">@{stranger.handle}</AppText>
        <AppText variant="small">Anonymous stranger · matched just now</AppText>
      </View>
      <View style={styles.table}>
        {rows.map((r, i) => (
          <View key={r.k} style={[styles.row, i > 0 && { borderTopWidth: 1, borderColor: colors.border }]}>
            <Feather name={r.icon} size={16} color={colors.primary} />
            <AppText size={14} color={colors.muted} style={{ width: 64 }}>
              {r.k}
            </AppText>
            {r.locked ? (
              <View style={styles.lockedVal}>
                <Feather name="lock" size={12} color={colors.gold} />
                <AppText size={13} weight="semibold" color={colors.gold}>
                  Premium
                </AppText>
              </View>
            ) : (
              <AppText size={14} weight="semibold" color={colors.ink} style={{ flex: 1 }}>
                {r.v}
              </AppText>
            )}
          </View>
        ))}
      </View>
      {!premium ? (
        <Button
          label="Reveal with Premium"
          icon="award"
          full
          style={{ marginTop: 16 }}
          onPress={() => {
            onClose();
            openPremium('details');
          }}
        />
      ) : null}
      <Button
        label="Report or block"
        icon="flag"
        variant="ghost"
        full
        style={{ marginTop: 8 }}
        onPress={() => {
          onClose();
          onReport();
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  table: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  lockedVal: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
});
