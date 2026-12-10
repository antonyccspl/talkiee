import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, TextInput, TextInputInstance, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { PremiumButton, ScreenHeader, useImmersive } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { Button, IconButton } from '@/components/ui/Button';
import { MatchLobby } from '@/components/chat/MatchSetup';
import { SearchingView } from '@/components/chat/Searching';
import { ReportSheet } from '@/components/chat/ReportSheet';
import { StrangerDetails, StrangerProfileSheet } from '@/components/chat/StrangerDetails';
import { useAgeGate } from '@/components/chat/AgeGate';
import { AttachMenu, GradientAvatar, MatchBanner, MessageBubble, NotifyBanner, StickerTray, SuggestionGrid, SystemNote, TypingIndicator, fmtDuration, fmtTime } from '@/components/chat/TextChatParts';
import { colors, fonts, radius, shadow } from '@/theme';
import { useBreakpoint, useElapsed, useMatchSession } from '@/hooks';
import { ChatConnection, connectChat } from '@/services/chat';
import { uploadChatMedia } from '@/services/chatMedia';
import { VoiceRecorder, canCaptureMedia, pickImage, startVoiceRecording } from '@/components/chat/capture';
import { ChatMessage } from '@/services/types';
import { ICEBREAKERS } from '@/data/chatContent';
import { uid } from '@/data/names';
import { filterMessage } from '@/services/safetyFilter';
import { useAppStore, useIsPremium } from '@/store/useAppStore';

export default function TextChatScreen() {
  const { isMobile, isDesktop, width } = useBreakpoint();
  const session = useMatchSession('text');
  const { status, stranger, endedBy } = session;
  const { guard, modal: ageModal } = useAgeGate();
  const premium = useIsPremium();
  const openPremium = useAppStore((s) => s.openPremium);
  const setFiltersOpen = useAppStore((s) => s.setFiltersOpen);
  useImmersive(status !== 'idle');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [recording, setRecording] = useState<number | null>(null);
  const botRef = useRef<ChatConnection | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const elapsed = useElapsed(status === 'connected');

  // Messages and typing are cleared in resetChat() before every new search, so this only starts the bot.
  useEffect(() => {
    if (status !== 'connected' || !stranger) return;
    const bot = connectChat(stranger, {
      onTyping: setTyping,
      onMessage: (m) => setMessages((prev) => [...prev, m]),
      onLeave: () => {
        setTyping(false);
        session.end('stranger');
      },
    });
    botRef.current = bot;
    setTimeout(() => inputRef.current?.focus(), 50);
    return () => bot.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, stranger?.id]);

  // A chat that ends mid-recording (Next, stranger left, page closed) drops the recording bar too.
  if (status !== 'connected' && recording !== null) setRecording(null);
  const isRecording = recording !== null;
  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => setRecording((r) => (r === null ? r : r + 1)), 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  const send = (partial: Omit<ChatMessage, 'id' | 'from' | 'createdAt'>) => {
    if (status !== 'connected') return;
    const m: ChatMessage = { id: uid('m_'), from: 'me', createdAt: Date.now(), ...partial };
    setMessages((prev) => [...prev, m]);
    botRef.current?.onUserMessage(m);
  };

  const sendText = (text = draft) => {
    const t = text.trim();
    if (!t) return;
    const f = filterMessage(t);
    if (f.hidContact) toast('Links, numbers and contact IDs are hidden to keep chats anonymous and safe.');
    send({ kind: 'text', text: f.text });
    setDraft('');
    botRef.current?.setTyping(false);
  };

  // ----- Photos & voice notes (Premium) -----
  // Real chats upload to Supabase Storage; mock chats just send a placeholder bubble.
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const isReal = !!stranger?.roomId;
  const toast = useAppStore((s) => s.toast);

  const sendMedia = async (kind: 'image' | 'voice', blob: Blob, durationSec?: number) => {
    if (!stranger?.roomId) return;
    setMediaBusy(true);
    try {
      const mediaPath = await uploadChatMedia(stranger.roomId, blob);
      send({ kind, mediaPath, durationSec, localUrl: URL.createObjectURL(blob) });
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send that file.', 'error');
    } finally {
      setMediaBusy(false);
    }
  };

  const onPhoto = async () => {
    if (!premium) return openPremium('media');
    if (!isReal) return send({ kind: 'image' });
    if (!canCaptureMedia()) return toast('Photos work on the website for now.');
    const blob = await pickImage();
    if (blob) await sendMedia('image', blob);
  };

  const onVoice = async () => {
    if (!premium) return openPremium('media');
    if (!isReal) return setRecording(0);
    if (!canCaptureMedia()) return toast('Voice notes work on the website for now.');
    try {
      recorderRef.current = await startVoiceRecording();
      setRecording(0);
    } catch {
      toast('Allow microphone access in your browser to record a voice note.', 'error');
    }
  };

  const discardRecording = () => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(null);
  };

  const sendRecording = async () => {
    const seconds = Math.max(1, recording ?? 1);
    setRecording(null);
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (!rec) return send({ kind: 'voice', durationSec: seconds }); // mock chat
    const blob = await rec.stop();
    if (blob) await sendMedia('voice', blob, seconds);
  };

  // Release the microphone if the chat ends (or the screen closes) mid-recording.
  useEffect(() => {
    if (status === 'connected') return;
    recorderRef.current?.cancel();
    recorderRef.current = null;
  }, [status]);
  useEffect(() => () => recorderRef.current?.cancel(), []);

  const endChat = () => {
    botRef.current?.dispose();
    session.end('me');
  };

  const resetChat = () => {
    botRef.current?.dispose();
    discardRecording();
    setMessages([]);
    setTyping(false);
  };

  const findNext = () => {
    resetChat();
    session.next();
  };

  const startFirst = () =>
    guard(() => {
      resetChat();
      session.start();
    });

  // Keyboard: Enter starts from the lobby, Esc moves on to the next person.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: any) => {
      const typingInField = e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA';
      if (e.key === 'Enter' && status === 'idle' && !typingInField) startFirst();
      if (e.key === 'Escape' && (status === 'connected' || status === 'ended')) findNext();
    };
    (globalThis as any).addEventListener?.('keydown', onKey);
    return () => (globalThis as any).removeEventListener?.('keydown', onKey);
  });

  // ---------- Lobby ----------
  if (status === 'idle') {
    return (
      <View style={styles.root}>
        <ScreenHeader icon="message-circle" title="Text chat" subtitle="Anonymous one-on-one messaging" right={<PremiumButton />} />
        <ScrollView contentContainerStyle={[styles.lobby, { flexDirection: isDesktop ? 'row' : 'column' }]}>
          <View style={[styles.card, isDesktop ? { flex: 1.1 } : { width: '100%' }, isMobile && { padding: 18 }]}>
            <MatchLobby mode="text" onStart={startFirst}>
              <NotifyBanner />
            </MatchLobby>
          </View>
          <View style={[{ gap: 16 }, isDesktop ? { flex: 0.9 } : { width: '100%' }]}>
            <View style={styles.sideCard}>
              <AppText variant="label">Conversation starters</AppText>
              {ICEBREAKERS.slice(0, 4).map((i) => (
                <View key={i.text} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <AppText size={18}>{i.emoji}</AppText>
                  <AppText size={14} weight="medium" color={colors.ink}>
                    {i.text}
                  </AppText>
                </View>
              ))}
            </View>
            <View style={[styles.sideCard, { backgroundColor: colors.sidebar, borderColor: colors.sidebar }]}>
              <AppText variant="label" color="#6EE7B7">
                Stay safe
              </AppText>
              {['Never share your number, OTP or UPI PIN', 'Money requests are scams — report them', 'Press Esc any time to move on'].map((t) => (
                <View key={t} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Feather name="check" size={15} color="#6EE7B7" />
                  <AppText size={14} color="rgba(255,255,255,0.85)">
                    {t}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
        {ageModal}
      </View>
    );
  }

  // ---------- Searching ----------
  if (status === 'searching') {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center', gap: 20 }]}>
        <SearchingView title="Finding someone to chat with…" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Cancel" variant="outline" icon="x" onPress={session.stop} />
          <Button label="Filters" variant="secondary" icon="sliders" onPress={() => setFiltersOpen(true)} />
        </View>
      </View>
    );
  }

  // ---------- Conversation / ended ----------
  const mine = messages.filter((m) => m.from === 'me').length;
  return (
    <View style={styles.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.column}>
        {stranger ? (
          <View style={styles.chatHeader}>
            <IconButton icon="x" variant="ghost" size={40} label="Leave chat" onPress={session.stop} />
            <Pressable onPress={() => setProfileOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
              <GradientAvatar name={stranger.handle} size={40} online={status === 'connected'} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText weight="bold" color={colors.ink} size={15} numberOfLines={1}>
                  @{stranger.handle}
                </AppText>
                {status === 'connected' && typing ? (
                  <AppText size={12} weight="semibold" color={colors.primary}>
                    typing…
                  </AppText>
                ) : status === 'ended' ? (
                  <AppText size={12} weight="semibold" color={colors.muted}>
                    Offline
                  </AppText>
                ) : (
                  <StrangerDetails stranger={stranger} />
                )}
              </View>
            </Pressable>
            {width >= 360 ? <IconButton icon="info" variant="ghost" size={40} label="Stranger info" onPress={() => setProfileOpen(true)} /> : null}
            {status === 'connected' ? (
              <Pressable onPress={findNext} style={(s: any) => [styles.nextBtn, s.hovered && { backgroundColor: colors.primaryHover }]} accessibilityLabel="Next person">
                <AppText weight="bold" color={colors.white} size={14}>
                  Next
                </AppText>
                <Feather name="chevrons-right" size={16} color={colors.white} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}>
          {stranger ? <MatchBanner stranger={stranger} /> : null}
          {messages.length ? <SystemNote text={`Today · ${fmtTime(messages[0].createdAt)}`} /> : null}
          {messages.map((m, i) => (
            <MessageBubble key={m.id} m={m} showTime={i === messages.length - 1 || messages[i + 1]?.from !== m.from} />
          ))}
          {typing && status === 'connected' ? <TypingIndicator /> : null}
          {status === 'connected' && mine === 0 && !typing ? <SuggestionGrid onPick={(t) => sendText(t)} /> : null}

          {status === 'ended' ? (
            <View style={styles.endCard}>
              <View style={styles.endIcon}>
                <Feather name={endedBy === 'me' ? 'log-out' : 'user-x'} size={22} color={colors.primary} />
              </View>
              <AppText variant="h3" align="center">
                {endedBy === 'me' ? 'You ended the chat' : `@${stranger?.handle} left`}
              </AppText>
              <View style={styles.statsRow}>
                <Stat v={elapsed.label} l="duration" />
                <Stat v={String(messages.length)} l="messages" />
              </View>
              <Button label="Find next match" icon="shuffle" size="lg" full onPress={findNext} />
              <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
                <Button label="Filters" icon="sliders" variant="outline" style={{ flex: 1 }} onPress={() => setFiltersOpen(true)} />
                <Button label="Report" icon="flag" variant="outline" style={{ flex: 1 }} onPress={() => setReportOpen(true)} />
              </View>
              <AppText variant="tiny" align="center">
                Press Esc to jump to the next person
              </AppText>
            </View>
          ) : null}
        </ScrollView>

        {status === 'connected' ? (
          <View>
            {attachOpen ? (
              <AttachMenu
                premium={premium}
                onClose={() => setAttachOpen(false)}
                onSticker={() => setStickers(true)}
                onPhoto={onPhoto}
                onVoice={onVoice}
              />
            ) : null}
            {stickers ? (
              <StickerTray
                onPick={(s) => {
                  send({ kind: 'sticker', sticker: s });
                  setStickers(false);
                }}
                onClose={() => setStickers(false)}
              />
            ) : null}
            <View style={styles.composer}>
              <Pressable onPress={() => setAttachOpen((v) => !v)} style={[styles.plus, attachOpen && { backgroundColor: colors.primary }]} accessibilityLabel="Attach">
                <Feather name={attachOpen ? 'x' : 'plus'} size={20} color={attachOpen ? colors.white : colors.ink} />
              </Pressable>
              {recording !== null ? (
                <View style={[styles.inputWrap, { justifyContent: 'space-between' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger }} />
                    <AppText weight="semibold" color={colors.ink}>
                      Recording {fmtDuration(recording)}
                    </AppText>
                  </View>
                  <Pressable onPress={discardRecording}>
                    <AppText weight="bold" color={colors.muted} size={14}>
                      Discard
                    </AppText>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.inputWrap}>
                  <TextInput
                    ref={inputRef}
                    value={draft}
                    onChangeText={(t) => {
                      setDraft(t);
                      if (t) botRef.current?.setTyping(true);
                    }}
                    placeholder={`Message @${stranger?.handle ?? ''}`}
                    placeholderTextColor={colors.faint}
                    onSubmitEditing={() => sendText()}
                    submitBehavior="submit"
                    returnKeyType="send"
                    maxLength={1000}
                    style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
                  />
                </View>
              )}
              <Pressable
                disabled={mediaBusy}
                onPress={() => {
                  if (recording !== null) sendRecording();
                  else sendText();
                }}
                style={[styles.sendBtn, !draft.trim() && recording === null && { backgroundColor: colors.borderStrong }]}
                accessibilityLabel="Send"
              >
                <Feather name="arrow-up" size={20} color={colors.white} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <StrangerProfileSheet stranger={stranger} visible={profileOpen} onClose={() => setProfileOpen(false)} onReport={() => setReportOpen(true)} />
      <ReportSheet
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        stranger={stranger}
        mode="text"
        onDone={() => {
          if (status === 'connected') endChat();
        }}
      />
      {ageModal}
    </View>
  );
}

function Stat({ v, l }: { v: string; l: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceAlt }}>
      <AppText weight="extrabold" color={colors.ink} size={18}>
        {v}
      </AppText>
      <AppText variant="tiny">{l}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  lobby: { padding: 20, gap: 20, maxWidth: 1100, width: '100%', alignSelf: 'center', alignItems: 'flex-start' },
  card: { backgroundColor: colors.surface, borderRadius: radius.xxl, padding: 28, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  sideCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 20, gap: 12, borderWidth: 1, borderColor: colors.border },
  column: { flex: 1, width: '100%', maxWidth: 860, alignSelf: 'center', backgroundColor: colors.bg },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 10, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border },
  nextBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.primary },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  plus: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, paddingHorizontal: 14, backgroundColor: colors.surfaceAlt },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink, minWidth: 0, height: '100%' },
  sendBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  endCard: { alignSelf: 'center', alignItems: 'center', gap: 12, backgroundColor: colors.surface, padding: 22, borderRadius: radius.xxl, borderWidth: 1, borderColor: colors.border, maxWidth: 400, width: '100%', marginTop: 16, ...shadow(2) },
  endIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  statsRow: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
});
