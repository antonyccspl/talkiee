import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { colors, gradients, radius, shadow } from '@/theme';
import { ChatMessage, Stranger } from '@/services/types';
import { ICEBREAKERS, STICKERS } from '@/data/chatContent';
import { useAppStore } from '@/store/useAppStore';
import { useBreakpoint } from '@/hooks';
import { chatMediaUrl } from '@/services/chatMedia';

/** 75 -> "1:15" */
export const fmtDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export const fmtTime = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function MessageBubble({ m, showTime }: { m: ChatMessage; showTime?: boolean }) {
  const me = m.from === 'me';
  if (m.kind === 'sticker') {
    return (
      <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', alignItems: me ? 'flex-end' : 'flex-start' }}>
        <AppText size={48} style={{ lineHeight: 60 }}>
          {m.sticker}
        </AppText>
        {showTime ? <AppText variant="tiny">{fmtTime(m.createdAt)}</AppText> : null}
      </View>
    );
  }
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '78%', alignItems: me ? 'flex-end' : 'flex-start', gap: 3 }}>
      <View style={[styles.bubble, me ? styles.me : styles.them]}>
        {m.kind === 'image' && (m.mediaPath || m.localUrl) ? (
          <ChatImage m={m} />
        ) : m.kind === 'voice' && (m.mediaPath || m.localUrl) ? (
          <VoiceNote m={m} />
        ) : m.kind === 'image' ? (
          <LinearGradient colors={['#34D399', '#0D9488']} style={styles.image}>
            <Feather name="image" size={28} color={colors.white} />
            <AppText size={12} color={colors.white} weight="semibold">
              Photo
            </AppText>
          </LinearGradient>
        ) : m.kind === 'voice' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 }}>
            <View style={[styles.play, { backgroundColor: me ? 'rgba(255,255,255,0.2)' : colors.primarySoft }]}>
              <Feather name="play" size={14} color={me ? colors.white : colors.primary} />
            </View>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24 }}>
              {Array.from({ length: 22 }).map((_, i) => (
                <View key={i} style={{ flex: 1, height: 4 + ((i * 7) % 18), borderRadius: 2, backgroundColor: me ? 'rgba(255,255,255,0.7)' : colors.primaryLight }} />
              ))}
            </View>
            <AppText size={12} weight="semibold" color={me ? colors.white : colors.muted}>
              {fmtDuration(m.durationSec ?? 0)}
            </AppText>
          </View>
        ) : (
          <AppText size={15} weight="medium" color={me ? colors.white : colors.ink} style={{ lineHeight: 21 }}>
            {m.text}
          </AppText>
        )}
      </View>
      {showTime ? (
        <AppText variant="tiny">
          {fmtTime(m.createdAt)}
          {me ? ' · Sent' : ''}
        </AppText>
      ) : null}
    </View>
  );
}

/**
 * A real photo. Photos from strangers stay hidden until tapped (safety: no unsolicited images).
 * Web only for now; the native app shows a note instead.
 */
function ChatImage({ m }: { m: ChatMessage }) {
  const me = m.from === 'me';
  const [url, setUrl] = useState<string | null>(me ? (m.localUrl ?? null) : null);
  const [state, setState] = useState<'hidden' | 'loading' | 'shown' | 'error'>(me && m.localUrl ? 'shown' : 'hidden');

  const reveal = () => {
    if (!m.mediaPath || state === 'loading') return;
    setState('loading');
    chatMediaUrl(m.mediaPath).then(
      (u) => {
        setUrl(u);
        setState('shown');
      },
      () => setState('error'),
    );
  };

  if (state === 'shown' && url && Platform.OS === 'web') {
    return React.createElement('img', {
      src: url,
      alt: 'Photo',
      style: { display: 'block', maxWidth: 240, maxHeight: 320, borderRadius: 12, margin: -4, objectFit: 'cover' },
    });
  }
  return (
    <Pressable onPress={reveal} accessibilityLabel="Show photo">
      <LinearGradient colors={['#475569', '#1E293B']} style={styles.image}>
        <Feather name={state === 'error' ? 'alert-circle' : 'eye-off'} size={26} color={colors.white} />
        <AppText size={12} color={colors.white} weight="semibold" align="center">
          {Platform.OS !== 'web'
            ? 'Photo (open on the website)'
            : state === 'loading'
              ? 'Loading…'
              : state === 'error'
                ? 'Photo unavailable'
                : 'Photo · Tap to view'}
        </AppText>
      </LinearGradient>
    </Pressable>
  );
}

/** A real voice note: plays the recording (web). */
function VoiceNote({ m }: { m: ChatMessage }) {
  const me = m.from === 'me';
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const audioRef = useRef<any>(null);
  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = async () => {
    if (Platform.OS !== 'web') return;
    if (playing) {
      audioRef.current?.pause();
      setPlaying(false);
      return;
    }
    try {
      if (!audioRef.current) {
        const src = m.localUrl ?? (await chatMediaUrl(m.mediaPath!));
        const AudioCtor = (globalThis as any).Audio;
        audioRef.current = new AudioCtor(src);
        audioRef.current.onended = () => setPlaying(false);
      }
      await audioRef.current.play();
      setPlaying(true);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Pressable onPress={toggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 }} accessibilityLabel={playing ? 'Pause voice note' : 'Play voice note'}>
      <View style={[styles.play, { backgroundColor: me ? 'rgba(255,255,255,0.2)' : colors.primarySoft }]}>
        <Feather name={failed ? 'alert-circle' : playing ? 'pause' : 'play'} size={14} color={me ? colors.white : colors.primary} />
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24 }}>
        {Array.from({ length: 22 }).map((_, i) => (
          <View key={i} style={{ flex: 1, height: 4 + ((i * 7) % 18), borderRadius: 2, backgroundColor: me ? 'rgba(255,255,255,0.7)' : colors.primaryLight, opacity: playing ? 1 : 0.8 }} />
        ))}
      </View>
      <AppText size={12} weight="semibold" color={me ? colors.white : colors.muted}>
        {failed ? 'Unavailable' : fmtDuration(m.durationSec ?? 0)}
      </AppText>
    </Pressable>
  );
}

export function TypingIndicator() {
  const a = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 3, duration: 1100, useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={[styles.bubble, styles.them, { flexDirection: 'row', gap: 5, alignSelf: 'flex-start', paddingVertical: 14 }]}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={{
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: colors.primary,
            opacity: a.interpolate({ inputRange: [i, i + 0.5, i + 1, 3], outputRange: [0.25, 1, 0.25, 0.25], extrapolate: 'clamp' }),
          }}
        />
      ))}
    </View>
  );
}

/** Compact banner at the top of a new conversation. */
export function MatchBanner({ stranger }: { stranger: Stranger }) {
  return (
    <View style={styles.banner}>
      <Feather name="zap" size={14} color={colors.primary} />
      <AppText size={13} weight="semibold" color={colors.text} style={{ flex: 1 }}>
        Matched with <AppText size={13} weight="bold" color={colors.ink}>@{stranger.handle}</AppText>
        {stranger.interests.length ? ` · into ${stranger.interests.slice(0, 2).join(' & ')}` : ''}
      </AppText>
      <View style={styles.safePill}>
        <Feather name="shield" size={11} color={colors.success} />
        <AppText size={11} weight="bold" color={colors.success}>
          Moderated
        </AppText>
      </View>
    </View>
  );
}

export function SystemNote({ text }: { text: string }) {
  return (
    <View style={{ alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4 }}>
      <AppText variant="tiny">{text}</AppText>
    </View>
  );
}

/** Empty-conversation suggestions, shown as tappable cards in the middle of the chat. */
export function SuggestionGrid({ onPick }: { onPick: (t: string) => void }) {
  const { isMobile } = useBreakpoint();
  return (
    <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
      <View style={styles.wave}>
        <AppText size={28}>👋</AppText>
      </View>
      <AppText variant="title" align="center">
        Say something first
      </AppText>
      <AppText variant="small" align="center">
        Tap a suggestion to send it, or type your own.
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', maxWidth: 560, marginTop: 6 }}>
        {ICEBREAKERS.slice(0, isMobile ? 4 : 6).map((i) => (
          <Pressable key={i.text} onPress={() => onPick(i.text)} style={(s: any) => [styles.suggest, { width: isMobile ? '47%' : '31%' }, s.hovered && { borderColor: colors.primaryLight, backgroundColor: colors.primarySoft }]}>
            <AppText size={20}>{i.emoji}</AppText>
            <AppText size={13} weight="semibold" color={colors.ink}>
              {i.text}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function StickerTray({ onPick, onClose }: { onPick: (s: string) => void; onClose: () => void }) {
  return (
    <View style={styles.tray}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <AppText variant="label">Stickers</AppText>
        <Pressable onPress={onClose} accessibilityLabel="Close stickers">
          <Feather name="x" size={18} color={colors.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {STICKERS.map((s) => (
          <Pressable key={s} onPress={() => onPick(s)} style={(st: any) => [styles.sticker, st.hovered && { backgroundColor: colors.primarySoft }]}>
            <AppText size={28} style={{ lineHeight: 36 }}>
              {s}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** "+" menu above the composer. */
export function AttachMenu({ premium, onSticker, onPhoto, onVoice, onClose }: { premium: boolean; onSticker: () => void; onPhoto: () => void; onVoice: () => void; onClose: () => void }) {
  const items: { icon: keyof typeof Feather.glyphMap; label: string; on: () => void; locked?: boolean; tint: string }[] = [
    { icon: 'smile', label: 'Sticker', on: onSticker, tint: colors.accent },
    { icon: 'image', label: 'Photo', on: onPhoto, locked: !premium, tint: colors.teal },
    { icon: 'mic', label: 'Voice note', on: onVoice, locked: !premium, tint: colors.primary },
  ];
  return (
    <View style={styles.attach}>
      {items.map((i) => (
        <Pressable
          key={i.label}
          onPress={() => {
            onClose();
            i.on();
          }}
          style={(s: any) => [styles.attachItem, s.hovered && { backgroundColor: colors.surfaceAlt }]}
        >
          <View style={[styles.attachIcon, { backgroundColor: i.tint + '1A' }]}>
            <Feather name={i.icon} size={18} color={i.tint} />
          </View>
          <AppText weight="semibold" color={colors.ink} size={14} style={{ flex: 1 }}>
            {i.label}
          </AppText>
          {i.locked ? <Feather name="lock" size={13} color={colors.gold} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

export function NotifyBanner() {
  const dismissed = useAppStore((s) => s.notifyBannerDismissed);
  const dismiss = useAppStore((s) => s.dismissNotifyBanner);
  const toast = useAppStore((s) => s.toast);
  const N: any = (globalThis as any).Notification;
  if (dismissed || Platform.OS !== 'web' || !N || N.permission !== 'default') return null;
  return (
    <View style={styles.notify}>
      <Feather name="bell" size={16} color={colors.primary} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, minWidth: 0, gap: 8, alignItems: 'flex-start' }}>
      <AppText size={13} weight="semibold" color={colors.ink}>
        Turn on alerts so you never miss a reply when this tab is in the background.
      </AppText>
      <Pressable
        style={styles.enable}
        onPress={async () => {
          const res = await N.requestPermission();
          dismiss();
          toast(res === 'granted' ? 'Alerts turned on' : 'Alerts blocked', res === 'granted' ? 'success' : 'default');
        }}
      >
        <AppText weight="bold" color={colors.white} size={12}>
          Turn on alerts
        </AppText>
      </Pressable>
      </View>
      <Pressable onPress={dismiss} accessibilityLabel="Dismiss" hitSlop={10}>
        <Feather name="x" size={16} color={colors.muted} />
      </Pressable>
    </View>
  );
}

export function GradientAvatar({ name, size = 44, online }: { name: string; size?: number; online?: boolean }) {
  return (
    <View>
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center' }}>
        <AppText weight="extrabold" color={colors.white} size={size * 0.42}>
          {name[0].toUpperCase()}
        </AppText>
      </LinearGradient>
      {online ? <View style={[styles.online, { width: size * 0.28, height: size * 0.28 }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  me: { backgroundColor: colors.primary, borderTopRightRadius: 4 },
  them: { backgroundColor: colors.surface, borderTopLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  image: { width: 200, height: 140, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 4, margin: -4 },
  play: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primarySoft2 },
  safePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface },
  wave: { width: 64, height: 64, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  suggest: { gap: 6, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  tray: { backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, padding: 14 },
  sticker: { width: 52, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  attach: { position: 'absolute', left: 12, bottom: 74, width: 220, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 6, borderWidth: 1, borderColor: colors.border, zIndex: 20, ...shadow(3) },
  attachItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md },
  attachIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notify: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.primarySoft, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.primarySoft2 },
  enable: { backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.sm },
  online: { position: 'absolute', right: -2, bottom: -2, borderRadius: 99, backgroundColor: colors.successDot, borderWidth: 2, borderColor: colors.white },
});
