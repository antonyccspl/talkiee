import React from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { colors, fonts, gradients } from '@/theme';
import { AppText } from './Text';

/** Talkiee mark: a gradient speech bubble with a saffron "spark" — two voices meeting. */
export function LogoMark({ size = 40 }: { size?: number }) {
  const r = size * 0.32;
  return (
    <View style={{ width: size, height: size }}>
      <LinearGradient
        colors={gradients.brand}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size * 0.86,
          borderRadius: r,
          borderBottomLeftRadius: size * 0.08,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: size * 0.09,
        }}
      >
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              width: size * 0.12,
              height: size * (i === 1 ? 0.34 : 0.2),
              borderRadius: size,
              backgroundColor: colors.white,
            }}
          />
        ))}
      </LinearGradient>
      <View
        style={{
          position: 'absolute',
          right: -size * 0.06,
          bottom: 0,
          width: size * 0.3,
          height: size * 0.3,
          borderRadius: size,
          backgroundColor: colors.accent,
          borderWidth: Math.max(2, size * 0.06),
          borderColor: colors.white,
        }}
      />
    </View>
  );
}

export function Logo({ size = 34, light, link = true }: { size?: number; light?: boolean; link?: boolean }) {
  const router = useRouter();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <LogoMark size={size} />
      <AppText style={{ fontFamily: fonts.extrabold, fontSize: size * 0.72, lineHeight: size, letterSpacing: -0.8 }} color={light ? colors.white : colors.ink}>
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
