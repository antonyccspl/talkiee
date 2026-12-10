import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AppText } from '@/components/ui/Text';
import { colors, fonts, glass, radius, shadow } from '@/theme';
import { ChatMessage, Stranger } from '@/services/types';
import { ChatConnection, connectChat } from '@/services/chat';
import { uid } from '@/data/names';
import { filterMessage } from '@/services/safetyFilter';
import { useAppStore } from '@/store/useAppStore';
import { useBreakpoint } from '@/hooks';
import { MessageBubble, TypingIndicator } from './TextChatParts';
import { CallQuality, CallState, prefetchIceServers } from './rtc';

/** Floating glass dock used on video & voice calls. */
export function CallDock({
  status,
  micOn,
  camOn,
  onMic,
  onCam,
  onNext,
  onEnd,
  onChat,
  chatOpen,
  unread,
  dark = true,
}: {
  status: 'searching' | 'connected';
  micOn: boolean;
  camOn?: boolean;
  onMic: () => void;
  onCam?: () => void;
  onNext: () => void;
  onEnd: () => void;
  onChat?: () => void;
  chatOpen?: boolean;
  unread?: boolean;
  dark?: boolean;
}) {
  const { isMobile, width } = useBreakpoint();
  const tiny = width < 360;
  const btn = (icon: keyof typeof Feather.glyphMap, label: string, on: () => void, state: 'idle' | 'off' | 'active' = 'idle', badge?: boolean) => (
    <Pressable
      key={label}
      onPress={on}
      accessibilityLabel={label}
      style={(s: any) => [
        styles.dockBtn,
        tiny && { width: 44, height: 44, borderRadius: 14 },
        { backgroundColor: state === 'off' ? colors.white : state === 'active' ? colors.primary : dark ? 'rgba(255,255,255,0.12)' : colors.surfaceAlt },
        s.hovered && state === 'idle' && { backgroundColor: dark ? 'rgba(255,255,255,0.2)' : colors.border },
      ]}
    >
      <Feather name={icon} size={20} color={state === 'off' ? colors.ink : state === 'active' ? colors.white : dark ? colors.white : colors.ink} />
      {badge ? <View style={styles.badge} /> : null}
    </Pressable>
  );
  return (
    <View style={[styles.dock, tiny && { gap: 6, padding: 6 }, glass(dark), !dark && { borderColor: colors.border, ...shadow(2) }]}>
      {btn(micOn ? 'mic' : 'mic-off', micOn ? 'Mute' : 'Unmute', onMic, micOn ? 'idle' : 'off')}
      {onCam ? btn(camOn ? 'video' : 'video-off', camOn ? 'Camera off' : 'Camera on', onCam, camOn ? 'idle' : 'off') : null}
      {onChat && status === 'connected' ? btn('message-square', 'Chat', onChat, chatOpen ? 'active' : 'idle', unread && !chatOpen) : null}
      <View style={[styles.dockSep, !dark && { backgroundColor: colors.border }]} />
      {status === 'connected' ? (
        <Pressable onPress={onNext} style={(s: any) => [styles.dockNext, tiny && { height: 44, paddingHorizontal: 14 }, s.hovered && { backgroundColor: colors.primaryHover }]} accessibilityLabel="Next person">
          <Feather name="shuffle" size={18} color={colors.white} />
          {!isMobile ? (
            <AppText weight="bold" color={colors.white} size={15}>
              Next
            </AppText>
          ) : null}
          {Platform.OS === 'web' && !isMobile ? (
            <View style={styles.kbd}>
              <AppText size={10} weight="bold" color="rgba(255,255,255,0.85)">
                Esc
              </AppText>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      <Pressable onPress={onEnd} style={[styles.dockEnd, tiny && { width: 48, height: 44 }]} accessibilityLabel={status === 'searching' ? 'Cancel search' : 'End call'}>
        <Feather name="phone-off" size={19} color={colors.white} />
      </Pressable>
    </View>
  );
}

/** In-call text chat state. Lives in the screen so toggling the panel never loses messages. */
export function useCallChat(stranger: Stranger | null, open: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [unread, setUnread] = useState(false);
  const bot = useRef<ChatConnection | null>(null);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // Start fresh for each new stranger, and mark messages read when the panel opens.
  // Both are adjusted during render instead of in an effect.
  const strangerId = stranger?.id;
  const [prev, setPrev] = useState({ strangerId, open });
  if (prev.strangerId !== strangerId || prev.open !== open) {
    setPrev({ strangerId, open });
    if (prev.strangerId !== strangerId) {
      setMessages([]);
      setTyping(false);
      setUnread(false);
    }
    if (open) setUnread(false);
  }

  useEffect(() => {
    if (!stranger) return;
    bot.current = connectChat(
      stranger,
      {
        onTyping: setTyping,
        onMessage: (m) => {
          setMessages((p) => [...p, m]);
          if (!openRef.current) setUnread(true);
        },
        onLeave: () => {},
      },
      { canLeave: false },
    );
    return () => bot.current?.dispose();
    // The bot is per stranger, so it restarts only when the stranger's id changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strangerId]);

  const send = (text: string) => {
    const t = text.trim();
    if (!t) return;
    const f = filterMessage(t);
    if (f.hidContact) useAppStore.getState().toast('Links, numbers and contact IDs are hidden to keep chats anonymous and safe.');
    const m: ChatMessage = { id: uid('m_'), from: 'me', kind: 'text', text: f.text, createdAt: Date.now() };
    setMessages((p) => [...p, m]);
    bot.current?.onUserMessage(m);
  };

  return { messages, typing, unread, send };
}

/** Small text chat alongside a video/voice call. */
export function CallChatPanel({ stranger, chat, onClose }: { stranger: Stranger; chat: ReturnType<typeof useCallChat>; onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const { messages, typing } = chat;
  const send = () => {
    chat.send(draft);
    setDraft('');
  };

  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <AppText weight="bold" color={colors.ink}>
          Chat with @{stranger.handle}
        </AppText>
        <Pressable onPress={onClose} accessibilityLabel="Close chat">
          <Feather name="x" size={18} color={colors.muted} />
        </Pressable>
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {messages.length === 0 ? (
          <AppText variant="small" align="center" style={{ marginTop: 12 }}>
            Messages are visible only during this call.
          </AppText>
        ) : null}
        {messages.map((m) => (
          <MessageBubble key={m.id} m={m} />
        ))}
        {typing ? <TypingIndicator /> : null}
      </ScrollView>
      <View style={styles.panelInput}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={send}
          submitBehavior="submit"
          placeholder="Type a message…"
          placeholderTextColor={colors.faint}
          style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
        />
        <Pressable onPress={send} style={styles.send} accessibilityLabel="Send">
          <Feather name="send" size={16} color={colors.white} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', alignSelf: 'center' },
  dockBtn: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dockSep: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.18)', marginHorizontal: 2 },
  dockNext: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 18, borderRadius: 16, backgroundColor: colors.primary },
  dockEnd: { width: 56, height: 48, borderRadius: 16, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  kbd: { paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  badge: { position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  panel: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', flex: 1 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 1, borderColor: colors.border },
  panelInput: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: 1, borderColor: colors.border },
  input: { flex: 1, height: 42, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 14, color: colors.ink, minWidth: 0 },
  quality: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  send: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});

/**
 * Real calls only: fetch relay credentials while searching, and when a call can't connect (or drops
 * for good) tell the user and move on to someone new instead of leaving a black screen.
 */
export function useCallRecovery({ status, stranger, state, onNext }: { status: string; stranger: Stranger | null; state: CallState; onNext: () => void }) {
  const toast = useAppStore((s) => s.toast);
  const nextRef = useRef(onNext);
  useEffect(() => {
    nextRef.current = onNext;
  }, [onNext]);
  useEffect(() => {
    if (status === 'searching') prefetchIceServers();
  }, [status]);
  const roomId = stranger?.roomId;
  useEffect(() => {
    if (state !== 'failed' || !roomId) return;
    toast('Couldn’t connect to this person (their network may be blocking calls). Finding someone new…');
    const t = setTimeout(() => nextRef.current(), 2500);
    return () => clearTimeout(t);
  }, [state, roomId, toast]);
}

const QUALITY: Record<'good' | 'weak' | 'poor', { label: string; color: string; bars: number }> = {
  good: { label: 'Good connection', color: '#6EE7B7', bars: 3 },
  weak: { label: 'Weak connection', color: '#FCD34D', bars: 2 },
  poor: { label: 'Poor connection', color: '#FCA5A5', bars: 1 },
};

/** Small signal-bars pill shown during real calls. */
export function CallQualityBadge({ state, quality, compact }: { state: CallState; quality: CallQuality; compact?: boolean }) {
  if (state === 'idle' || state === 'failed') return null;
  const q = state === 'reconnecting' ? QUALITY.poor : quality ? QUALITY[quality] : null;
  const label = state === 'connecting' ? 'Connecting…' : state === 'reconnecting' ? 'Reconnecting…' : q?.label ?? 'Connected';
  const color = q?.color ?? 'rgba(255,255,255,0.7)';
  return (
    <View style={[styles.quality, glass(true)]} accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 }}>
        {[1, 2, 3].map((b) => (
          <View key={b} style={{ width: 3, height: 4 + b * 3, borderRadius: 1, backgroundColor: q && b <= q.bars && state === 'connected' ? color : 'rgba(255,255,255,0.25)' }} />
        ))}
      </View>
      {!compact || state !== 'connected' || quality !== 'good' ? (
        <AppText size={11} weight="bold" color={color}>
          {label}
        </AppText>
      ) : null}
    </View>
  );
}
