import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { colors, gradients, radius, shadow } from '@/theme';
import { AppText } from './Text';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'white' | 'outlineWhite' | 'gold' | 'danger' | 'dark';
type Size = 'sm' | 'md' | 'lg' | 'xl';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Feather.glyphMap;
  iconRight?: keyof typeof Feather.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const SIZES: Record<Size, { h: number; px: number; fs: number; ic: number }> = {
  sm: { h: 36, px: 14, fs: 13, ic: 15 },
  md: { h: 46, px: 18, fs: 15, ic: 17 },
  lg: { h: 56, px: 24, fs: 17, ic: 19 },
  xl: { h: 68, px: 32, fs: 20, ic: 22 },
};

const FG: Record<Variant, string> = {
  primary: colors.white,
  secondary: colors.primary,
  outline: colors.ink,
  ghost: colors.text,
  white: colors.primary,
  outlineWhite: colors.white,
  gold: colors.gold,
  danger: colors.white,
  dark: colors.white,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading,
  disabled,
  full,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const s = SIZES[size];
  const fg = FG[variant];
  const isDisabled = disabled || loading;

  const content = (
    <View style={[styles.row, { height: s.h, paddingHorizontal: s.px }]}>
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <>
          {icon ? <Feather name={icon} size={s.ic} color={fg} /> : null}
          <AppText weight="bold" color={fg} style={{ fontSize: s.fs, lineHeight: s.fs * 1.3 }} numberOfLines={1}>
            {label}
          </AppText>
          {iconRight ? <Feather name={iconRight} size={s.ic} color={fg} /> : null}
        </>
      )}
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={isDisabled}
      style={(state: any) => [
        styles.base,
        { borderRadius: radius.pill },
        full && { alignSelf: 'stretch' },
        variantStyle(variant, state.hovered, state.pressed),
        isDisabled && { opacity: 0.55 },
        Platform.OS === 'web' && ({ cursor: isDisabled ? 'not-allowed' : 'pointer', transition: 'all 150ms ease' } as any),
        state.pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {variant === 'primary' ? (
        <LinearGradient
          colors={gradients.brand}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
      ) : null}
      {content}
    </Pressable>
  );
}

function variantStyle(v: Variant, hovered?: boolean, pressed?: boolean): ViewStyle {
  const active = hovered || pressed;
  switch (v) {
    case 'primary':
      return { ...shadow(active ? 3 : 2), opacity: active ? 0.94 : 1 };
    case 'secondary':
      return { backgroundColor: active ? colors.primarySoft2 : colors.primarySoft };
    case 'outline':
      return { backgroundColor: active ? colors.surfaceAlt : colors.surface, borderWidth: 1, borderColor: colors.border };
    case 'ghost':
      return { backgroundColor: active ? colors.surfaceAlt : 'transparent' };
    case 'white':
      return { backgroundColor: colors.white, ...shadow(active ? 3 : 2) };
    case 'outlineWhite':
      return { backgroundColor: active ? 'rgba(255,255,255,0.12)' : 'transparent', borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' };
    case 'gold':
      return { backgroundColor: active ? '#FDEFC3' : colors.goldSoft, borderWidth: 1, borderColor: colors.goldBorder };
    case 'danger':
      return { backgroundColor: active ? '#BE123C' : colors.danger };
    case 'dark':
      return { backgroundColor: active ? '#2A2645' : colors.ink };
  }
}

export interface IconButtonProps {
  icon: keyof typeof Feather.glyphMap;
  onPress?: () => void;
  size?: number;
  variant?: 'soft' | 'dark' | 'ghost' | 'danger' | 'active' | 'glass';
  label: string;
  style?: StyleProp<ViewStyle>;
  badge?: boolean;
}

export function IconButton({ icon, onPress, size = 48, variant = 'soft', label, style, badge }: IconButtonProps) {
  const bg = {
    soft: colors.surfaceAlt,
    dark: colors.ink,
    ghost: 'transparent',
    danger: colors.danger,
    active: colors.primary,
    glass: 'rgba(255,255,255,0.16)',
  }[variant];
  const fg = variant === 'soft' || variant === 'ghost' ? colors.ink : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={(state: any) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2.6,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: variant === 'soft' ? 1 : 0,
          borderColor: colors.border,
          opacity: state.pressed ? 0.8 : state.hovered ? 0.9 : 1,
        },
        Platform.OS === 'web' && ({ cursor: 'pointer' } as any),
        style,
      ]}
    >
      <Feather name={icon} size={Math.round(size * 0.42)} color={fg} />
      {badge ? <View style={styles.badge} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  badge: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
