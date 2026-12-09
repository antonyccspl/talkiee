import React, { useEffect, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, fonts, layout, radius, shadow } from '@/theme';
import { AppText } from './Text';
import { useOnlineCount } from '@/hooks';

export function Container({ children, narrow, style }: { children: React.ReactNode; narrow?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width: '100%', maxWidth: narrow ? layout.narrow : layout.maxWidth, alignSelf: 'center', paddingHorizontal: 20 }, style]}>
      {children}
    </View>
  );
}

export function Card({ children, style, padded = true }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[styles.card, padded && { padding: 24 }, style]}>{children}</View>;
}

export function PulseDot({ color = colors.successDot, size = 8 }: { color?: string; size?: number }) {
  const anim = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(anim, { toValue: 1, duration: 1600, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [anim]);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: color,
          opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
          transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
        }}
      />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
    </View>
  );
}

export function OnlinePill({ compact, suffix = 'people online in India', style }: { compact?: boolean; suffix?: string; style?: StyleProp<ViewStyle> }) {
  const count = useOnlineCount();
  const text = compact ? `${(count / 1000).toFixed(1)}k online` : `${count.toLocaleString('en-IN')} ${suffix}`;
  return (
    <View style={[styles.onlinePill, style]}>
      <PulseDot />
      <AppText variant="small" weight="semibold" color={colors.success}>
        {text}
      </AppText>
    </View>
  );
}

export function Pill({ text, icon, tone = 'primary', style }: { text: string; icon?: keyof typeof Feather.glyphMap; tone?: 'primary' | 'gold' | 'success' | 'neutral' | 'danger' | 'accent'; style?: StyleProp<ViewStyle> }) {
  const t = {
    primary: [colors.primarySoft, colors.primary],
    gold: [colors.goldSoft, colors.gold],
    success: [colors.successSoft, colors.success],
    neutral: [colors.surfaceAlt, colors.text],
    danger: [colors.dangerSoft, colors.danger],
    accent: [colors.accentSoft, colors.accent],
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t[0] }, style]}>
      {icon ? <Feather name={icon} size={12} color={t[1]} /> : null}
      <AppText variant="tiny" color={t[1]} weight="bold">
        {text}
      </AppText>
    </View>
  );
}

export interface ChipProps {
  label: string;
  selected?: boolean;
  locked?: boolean;
  icon?: keyof typeof Feather.glyphMap;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}

/** Selectable option. Locked chips render dashed + padlock and still fire onPress (to open the upsell). */
export function Chip({ label, selected, locked, icon, onPress, style, size = 'md' }: ChipProps) {
  const h = size === 'sm' ? 36 : 48;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={(state: any) => [
        styles.chip,
        { height: h, paddingHorizontal: size === 'sm' ? 12 : 16 },
        selected && styles.chipSelected,
        locked && styles.chipLocked,
        !selected && state.hovered && { borderColor: colors.primaryLight },
        Platform.OS === 'web' && ({ cursor: 'pointer', transition: 'all 120ms ease' } as any),
        style,
      ]}
    >
      {locked ? <Feather name="lock" size={13} color={colors.faint} /> : icon ? <Feather name={icon} size={15} color={selected ? colors.white : colors.text} /> : null}
      <AppText weight={selected ? 'bold' : 'semibold'} color={selected ? colors.white : locked ? colors.faint : colors.text} size={size === 'sm' ? 13 : 15} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Avatar({ name, color, size = 40, online }: { name: string; color: string; size?: number; online?: boolean }) {
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <AppText weight="extrabold" color={colors.white} size={size * 0.42}>
          {name.charAt(0).toUpperCase()}
        </AppText>
      </View>
      {online ? <View style={[styles.onlineDot, { width: size * 0.3, height: size * 0.3, borderRadius: size }]} /> : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.border, alignSelf: 'stretch' }, style]} />;
}

export function SectionLabel({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <AppText weight="semibold" color={colors.ink} size={15}>
        {children}
      </AppText>
      {right}
    </View>
  );
}

export function Field({ label, error, hint, style, left, ...props }: TextInputProps & { label?: string; error?: string; hint?: string; left?: React.ReactNode }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AppText weight="semibold" color={colors.ink} size={14}>
          {label}
        </AppText>
      ) : null}
      <View style={[styles.field, focused && { borderColor: colors.primary, ...shadow(1) }, !!error && { borderColor: colors.danger }]}>
        {left}
        <TextInput
          placeholderTextColor={colors.faint}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any), style]}
        />
      </View>
      {error ? (
        <AppText variant="small" color={colors.danger}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="small">{hint}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
  },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLocked: { borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: colors.surfaceAlt },
  onlineDot: { position: 'absolute', right: -1, bottom: -1, backgroundColor: colors.successDot, borderWidth: 2, borderColor: colors.white },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, color: colors.ink, paddingVertical: 12, minWidth: 0 },
});
