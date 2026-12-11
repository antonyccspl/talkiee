import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { PulseDot } from '@/components/ui/primitives';
import { colors, gradients, radius } from '@/theme';
import { useAppStore } from '@/store/useAppStore';
import { disableReminder, enableReminder, ReminderState, useReminder, useTalkieeHour } from '@/services/growth';

const DISMISS_KEY = 'talkiee-hour-banner-dismissed';

function hint(state: ReminderState) {
  if (state === 'ios-install') return 'On iPhone, add Talkiee to your Home Screen first (Share → Add to Home Screen), then open it from there.';
  if (state === 'denied') return 'Notifications are blocked for this site. Allow them in your browser’s site settings to get the reminder.';
  if (state === 'unsupported') return 'This browser can’t show reminders. Try Chrome or Edge.';
  return null;
}

/** Turns the 9 pm reminder on or off, with a friendly result. */
function useReminderToggle() {
  const toast = useAppStore((s) => s.toast);
  const state = useReminder();
  const turnOn = async () => {
    try {
      const s = await enableReminder();
      if (s === 'on') toast('Done! We’ll remind you at 9 pm when everyone’s online.', 'success');
      else if (hint(s)) toast(hint(s)!);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not turn on reminders.', 'error');
    }
  };
  const turnOff = async () => {
    await disableReminder();
    toast('Reminder turned off.');
  };
  return { state, turnOn, turnOff };
}

/** Shown while searching takes a while: explains it's a quiet time and offers the 9 pm reminder. */
export function QuietCard({ dark }: { dark?: boolean }) {
  const { state, turnOn } = useReminderToggle();
  if (Platform.OS !== 'web') return null;
  const fg = dark ? colors.white : colors.ink;
  const sub = dark ? 'rgba(255,255,255,0.72)' : colors.text;
  const tip = hint(state);
  return (
    <View style={[styles.quiet, dark ? styles.quietDark : null]}>
      <View style={[styles.quietIcon, { backgroundColor: dark ? 'rgba(255,255,255,0.1)' : colors.accentSoft }]}>
        <Feather name="moon" size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        <AppText weight="bold" size={14} color={fg}>
          {state === 'on' ? 'You’re on the 9 pm list' : 'It’s a little quiet right now'}
        </AppText>
        <AppText size={13} color={sub}>
          {state === 'on'
            ? 'We’ll send you a reminder at 9 pm, Talkiee Hour, when the most people are online. Keep searching meanwhile!'
            : 'Keep searching, someone may join any moment. Talkiee is busiest from 9 to 11 pm. Want a reminder tonight?'}
        </AppText>
        {tip && state !== 'on' ? (
          <AppText size={12} color={dark ? 'rgba(255,255,255,0.6)' : colors.muted}>
            {tip}
          </AppText>
        ) : null}
      </View>
      {state === 'on' ? (
        <Feather name="check-circle" size={22} color={colors.successDot} />
      ) : state === 'off' || state === 'busy' ? (
        <Button label="Remind me" icon="bell" size="sm" variant={dark ? 'white' : 'primary'} loading={state === 'busy'} onPress={turnOn} />
      ) : null}
    </View>
  );
}

function dismissedToday() {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(DISMISS_KEY) === new Date().toDateString();
  } catch {
    return false;
  }
}

/** Home page banner: "Talkiee Hour is live" from 9-11 pm IST, otherwise an invitation to it. */
export function TalkieeHourBanner({ onStart }: { onStart: () => void }) {
  const live = useTalkieeHour();
  const { state, turnOn, turnOff } = useReminderToggle();
  const [hidden, setHidden] = useState(dismissedToday);
  if (Platform.OS !== 'web' || hidden) return null;
  // Outside the hour, only invite people who can actually get the reminder and don't have it yet.
  if (!live && state !== 'off' && state !== 'busy' && state !== 'ios-install') return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, new Date().toDateString());
    } catch {
      // ignore
    }
    setHidden(true);
  };

  return (
    <LinearGradient colors={live ? gradients.deep : ['#FFF6E0', '#FFFBF0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.banner, !live && styles.bannerCalm]}>
      <View style={[styles.bannerIcon, { backgroundColor: live ? 'rgba(52,211,153,0.16)' : colors.surface }]}>
        {live ? <PulseDot size={10} /> : <Feather name="trending-up" size={20} color={colors.accent} />}
      </View>
      <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
        <AppText weight="extrabold" size={16} color={live ? colors.white : colors.ink}>
          {live ? 'Talkiee Hour is live 🎉' : 'Open 24/7 · busiest from 9 to 11 pm'}
        </AppText>
        <AppText size={13} color={live ? 'rgba(255,255,255,0.75)' : colors.text}>
          {live
            ? 'This is the busiest time of the day. Most people are online until 11 pm.'
            : state === 'ios-install'
              ? 'Chat any time you like. To get a reminder when it’s busiest, add Talkiee to your Home Screen.'
              : 'Chat any time you like. Want more people to talk to? We can remind you at 9 pm. Just one a day, no spam.'}
        </AppText>
      </View>
      <View style={styles.bannerActions}>
        {live ? (
          <Button label="Start chatting" icon="zap" size="sm" variant="white" onPress={onStart} />
        ) : state === 'off' || state === 'busy' ? (
          <Button label="Remind me at 9 pm" icon="bell" size="sm" loading={state === 'busy'} onPress={turnOn} />
        ) : null}
        {live && state === 'off' ? (
          <Pressable onPress={turnOn} accessibilityRole="button" style={styles.textBtn}>
            <Feather name="bell" size={14} color="rgba(255,255,255,0.8)" />
            <AppText size={13} weight="semibold" color="rgba(255,255,255,0.8)">
              Remind me daily
            </AppText>
          </Pressable>
        ) : null}
        {state === 'on' && live ? (
          <Pressable onPress={turnOff} accessibilityRole="button" style={styles.textBtn}>
            <AppText size={12} color="rgba(255,255,255,0.6)">
              Reminder on · turn off
            </AppText>
          </Pressable>
        ) : null}
        <Pressable onPress={dismiss} accessibilityLabel="Hide for today" hitSlop={10} style={styles.close}>
          <Feather name="x" size={16} color={live ? 'rgba(255,255,255,0.6)' : colors.muted} />
        </Pressable>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 520,
    width: '100%',
    flexWrap: 'wrap',
  },
  quietDark: { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)' },
  quietIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radius.xl,
  },
  bannerCalm: { borderWidth: 1, borderColor: colors.goldBorder },
  bannerIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  bannerActions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginLeft: 'auto' },
  textBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  close: { padding: 6 },
});
