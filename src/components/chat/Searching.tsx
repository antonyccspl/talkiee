import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { OnlinePill } from '@/components/ui/primitives';
import { colors, gradients } from '@/theme';
import { SEARCH_TAGLINES } from '@/data/chatContent';
import { MatchPrefsBar } from './MatchSetup';
import { QuietCard } from '@/components/growth/Reminder';

const QUIET_AFTER_MS = 15000;

const native = Platform.OS !== 'web';

export function PulseOrb({ icon = 'loader', spinning = true, size = 140, label, dark }: { icon?: keyof typeof Feather.glyphMap; spinning?: boolean; size?: number; label?: string; dark?: boolean }) {
  const pulse = useState(() => new Animated.Value(0))[0];
  const spin = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    const p = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: native }));
    p.start();
    let s: Animated.CompositeAnimation | null = null;
    if (spinning) {
      s = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: native }));
      s.start();
    }
    return () => {
      p.stop();
      s?.stop();
    };
  }, [pulse, spin, spinning]);

  const ring = (delay: number) => ({
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5 - delay * 0.2, 0] }),
    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6 + delay * 0.3] }) }],
  });

  return (
    <View style={{ width: size * 1.8, height: size * 1.8, alignItems: 'center', justifyContent: 'center' }}>
      {[0, 1].map((d) => (
        <Animated.View
          key={d}
          style={[
            { position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: dark ? 'rgba(167,139,250,0.5)' : colors.primarySoft2 },
            ring(d),
          ]}
        />
      ))}
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size, alignItems: 'center', justifyContent: 'center' }}>
        {label ? (
          <AppText weight="extrabold" color={colors.white} size={size * 0.36}>
            {label}
          </AppText>
        ) : (
          <Animated.View style={spinning ? { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] } : undefined}>
            <Feather name={icon} size={size * 0.3} color={colors.white} />
          </Animated.View>
        )}
      </LinearGradient>
    </View>
  );
}

export function SearchingView({ dark, title = 'Finding someone to talk to…' }: { dark?: boolean; title?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % SEARCH_TAGLINES.length), 2400);
    return () => clearInterval(t);
  }, []);
  // Searching this long usually means it's a quiet hour: offer the 9 pm reminder.
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQuiet(true), QUIET_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={styles.wrap}>
      <PulseOrb size={110} dark={dark} />
      <AppText variant="h3" align="center" color={dark ? colors.white : colors.ink}>
        {title}
      </AppText>
      <AppText variant="body" align="center" color={dark ? 'rgba(255,255,255,0.7)' : colors.muted}>
        {SEARCH_TAGLINES[i]}
      </AppText>
      <OnlinePill suffix="people talking now" style={{ alignSelf: 'center' }} />
      <MatchPrefsBar dark={dark} />
      {quiet ? <QuietCard dark={dark} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
});
