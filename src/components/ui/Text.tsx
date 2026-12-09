import React from 'react';
import { StyleSheet, Text as RNText, TextProps, TextStyle } from 'react-native';
import { colors, FontWeight, fonts } from '@/theme';

type Variant = 'display' | 'h1' | 'h2' | 'h3' | 'title' | 'body' | 'bodyLg' | 'small' | 'tiny' | 'label';

export interface AppTextProps extends TextProps {
  variant?: Variant;
  weight?: FontWeight;
  color?: string;
  align?: TextStyle['textAlign'];
  size?: number;
}

const VARIANTS: Record<Variant, TextStyle & { weight: FontWeight }> = {
  display: { fontSize: 56, lineHeight: 64, letterSpacing: -1.6, weight: 'extrabold', color: colors.ink },
  h1: { fontSize: 40, lineHeight: 48, letterSpacing: -1, weight: 'extrabold', color: colors.ink },
  h2: { fontSize: 30, lineHeight: 38, letterSpacing: -0.6, weight: 'extrabold', color: colors.ink },
  h3: { fontSize: 22, lineHeight: 30, letterSpacing: -0.3, weight: 'bold', color: colors.ink },
  title: { fontSize: 17, lineHeight: 24, weight: 'bold', color: colors.ink },
  bodyLg: { fontSize: 18, lineHeight: 28, weight: 'regular', color: colors.text },
  body: { fontSize: 15, lineHeight: 23, weight: 'regular', color: colors.text },
  small: { fontSize: 13, lineHeight: 19, weight: 'medium', color: colors.muted },
  tiny: { fontSize: 11, lineHeight: 15, weight: 'semibold', color: colors.muted },
  label: { fontSize: 12, lineHeight: 16, weight: 'bold', color: colors.muted, letterSpacing: 0.8, textTransform: 'uppercase' },
};

export function AppText({ variant = 'body', weight, color, align, size, style, ...rest }: AppTextProps) {
  const { weight: vw, ...v } = VARIANTS[variant];
  return (
    <RNText
      {...rest}
      style={[
        v,
        { fontFamily: fonts[weight ?? vw] },
        color ? { color } : null,
        align ? { textAlign: align } : null,
        size ? { fontSize: size, lineHeight: Math.round(size * 1.35) } : null,
        style,
      ]}
    />
  );
}

export const textStyles = StyleSheet.create({
  link: { color: colors.primary, fontFamily: fonts.semibold },
});
