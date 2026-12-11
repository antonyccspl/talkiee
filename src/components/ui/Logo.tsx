import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { colors, fonts } from '@/theme';
import { AppText } from './Text';

/** Talkiee mark: the gradient speech bubble with voice bars and a saffron dot (same as talkiee-logo.svg). */
// Decorative: hidden from screen readers (the wordmark or a label says "Talkiee").
const HIDDEN = Platform.OS === 'web' ? ({ 'aria-hidden': true } as object) : { accessibilityElementsHidden: true, importantForAccessibility: 'no' as const };

export function LogoMark({ size = 40 }: { size?: number }) {
  // Unique per instance: several marks can be on one page and SVG ids are document-wide on web.
  const id = 'tlk-brand-' + React.useId().replace(/[^A-Za-z0-9_-]/g, '');
  return (
    <Svg width={size} height={size} viewBox="26 14 232 232" {...HIDDEN}>
      <Defs>
        <LinearGradient id={id} x1="20" y1="20" x2="220" y2="230" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#34D399" />
          <Stop offset="1" stopColor="#087F5B" />
        </LinearGradient>
      </Defs>
      <Path d="M30 42C30 29.297 40.297 19 53 19H187C199.703 19 210 29.297 210 42V168C210 180.703 199.703 191 187 191H67L30 223V42Z" fill={`url(#${id})`} />
      <Rect x="76" y="99" width="23" height="48" rx="11.5" fill="#FFFFFF" />
      <Rect x="108" y="73" width="23" height="74" rx="11.5" fill="#FFFFFF" />
      <Rect x="140" y="87" width="23" height="60" rx="11.5" fill="#FFFFFF" />
      <Circle cx="208" cy="194" r="39" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="14" />
    </Svg>
  );
}

export function Logo({ size = 34, light, link = true }: { size?: number; light?: boolean; link?: boolean }) {
  const router = useRouter();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <LogoMark size={size} />
      <AppText style={{ fontFamily: fonts.extrabold, fontSize: size * 0.72, lineHeight: size, letterSpacing: -0.8 }} color={light ? colors.white : '#16352A'}>
        talki<AppText style={{ fontFamily: fonts.extrabold, fontSize: size * 0.72, lineHeight: size }} color={light ? '#6EE7B7' : colors.primary}>ee</AppText>
      </AppText>
    </View>
  );
  if (!link) return body;
  return (
    <Pressable onPress={() => router.navigate('/')} accessibilityRole="link" accessibilityLabel="Talkiee home">
      {body}
    </Pressable>
  );
}
