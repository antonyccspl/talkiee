import React, { useCallback, useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { PremiumButton, ScreenHeader, useImmersive } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { IconButton } from '@/components/ui/Button';
import { MatchLobby } from '@/components/chat/MatchSetup';
import { SearchingView } from '@/components/chat/Searching';
import { ReportSheet } from '@/components/chat/ReportSheet';
import { StrangerDetails, StrangerProfileSheet } from '@/components/chat/StrangerDetails';
import { useAgeGate } from '@/components/chat/AgeGate';
import { PermissionHelp, RemoteAudio, useLocalMedia } from '@/components/chat/media';
import { useCallConnection } from '@/components/chat/rtc';
import { CallChatPanel, CallDock, CallQualityBadge, useCallChat, useCallRecovery } from '@/components/chat/call';
import { colors, glass, gradients, radius, shadow } from '@/theme';
import { useBreakpoint, useElapsed, useMatchSession } from '@/hooks';
import { useAppStore } from '@/store/useAppStore';

/** Animated equaliser bars between the two callers. */
function SoundWave({ active, bars = 13, height = 46 }: { active: boolean; bars?: number; height?: number }) {
  const vals = useState(() => Array.from({ length: bars }, () => new Animated.Value(0.2)))[0];
  useEffect(() => {
    if (!active) {
      vals.forEach((v) => v.setValue(0.15));
      return;
    }
    const loops = vals.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 0.35 + Math.random() * 0.65, duration: 260 + ((i * 53) % 220), easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
          Animated.timing(v, { toValue: 0.12 + Math.random() * 0.2, duration: 240 + ((i * 37) % 200), easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, vals]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height }}>
      {vals.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: 4,
            borderRadius: 2,
            backgroundColor: i % 3 === 1 ? colors.accent : colors.primaryLight,
            height: v.interpolate({ inputRange: [0, 1], outputRange: [4, height] }),
          }}
        />
      ))}
    </View>
  );
}

function CallerAvatar({ name, label, size, color, muted }: { name: string; label: string; size: number; color?: string; muted?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, width: size + 36 }}>
      <View>
        <View style={[styles.ring, { width: size + 16, height: size + 16, borderRadius: (size + 16) / 2 }]}>
          <LinearGradient
            colors={color ? [color, colors.stageAlt] : gradients.brand}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppText weight="extrabold" color={colors.white} size={size * 0.4}>
              {name[0]?.toUpperCase()}
            </AppText>
          </LinearGradient>
        </View>
        {muted ? (
          <View style={styles.mutedBadge}>
            <Feather name="mic-off" size={12} color={colors.white} />
          </View>
        ) : null}
      </View>
      <AppText size={13} weight="bold" color={colors.white} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

export default function VoiceChatScreen() {
  const { isMobile, isDesktop, width } = useBreakpoint();
  const session = useMatchSession('voice');
  const { status, stranger } = session;
  const inCall = status !== 'idle';
  const media = useLocalMedia({ video: false, audio: true, enabled: inCall });
  const { guard, modal: ageModal } = useAgeGate();
  const toast = useAppStore((s) => s.toast);
  const me = useAppStore((s) => s.user?.displayName || s.guest.handle);
  const [reportOpen, setReportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const chat = useCallChat(status === 'connected' ? stranger : null, chatOpen);
  const timer = useElapsed(status === 'connected');
  useImmersive(inCall);
  const call = useCallConnection({
    stranger: status === 'connected' ? stranger : null,
    localStream: media.stream,
    mediaReady: media.status !== 'requesting' && media.status !== 'idle',
    video: false,
  });

  // Mock matches only: strangers sometimes hang up.
  useEffect(() => {
    if (status !== 'connected' || stranger?.roomId) return;
    const t = setTimeout(() => {
      toast('They hung up. Finding someone new…');
      session.next();
    }, 40000 + Math.random() * 80000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, stranger?.id]);

  useEffect(() => {
    if (status === 'ended') session.next();
  }, [status, session]);

  const next = useCallback(() => {
    setChatOpen(false);
    session.next();
  }, [session]);

  useCallRecovery({ status, stranger, state: call.state, onNext: next });

  const start = () => guard(() => session.start());

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: any) => {
      const inField = e.target?.tagName === 'INPUT';
      if (e.key === 'Escape' && status === 'connected') next();
      if (e.key === 'Enter' && status === 'idle' && !inField) start();
    };
    (globalThis as any).addEventListener?.('keydown', onKey);
    return () => (globalThis as any).removeEventListener?.('keydown', onKey);
  });

  // ---------- Lobby ----------
  if (status === 'idle') {
    return (
      <View style={styles.root}>
        <ScreenHeader icon="mic" title="Voice chat" subtitle="Just voices. No camera, no pressure." right={<PremiumButton />} />
        <ScrollView contentContainerStyle={[styles.lobby, { flexDirection: isDesktop ? 'row' : 'column' }]}>
          <View style={[styles.card, isDesktop ? { flex: 1, maxWidth: 520 } : { width: '100%' }, isMobile && { padding: 18 }]}>
            <MatchLobby mode="voice" onStart={start} />
          </View>
          <View style={[isDesktop ? { flex: 1 } : { width: '100%' }, { gap: 16 }]}>
            <LinearGradient colors={[colors.stage, colors.stageAlt]} style={styles.preview}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: isMobile ? 14 : 22 }}>
                <CallerAvatar name={me} label="You" size={isMobile ? 64 : 80} />
                <SoundWave active bars={isMobile ? 7 : 11} height={36} />
                <View style={[styles.ghost, { width: isMobile ? 64 : 80, height: isMobile ? 64 : 80, borderRadius: 40 }]}>
                  <Feather name="help-circle" size={isMobile ? 26 : 30} color="rgba(255,255,255,0.5)" />
                </View>
              </View>
              <AppText size={13} color="rgba(255,255,255,0.7)" align="center" style={{ marginTop: 18 }}>
                Your next voice is a tap away
              </AppText>
            </LinearGradient>
            <View style={styles.tips}>
              {[
                { icon: 'headphones' as const, t: 'Use earphones', d: 'Cuts echo and keeps the call private.' },
                { icon: 'mic' as const, t: 'Mic only', d: 'When you tap Start, your browser asks for the microphone. Tap Allow. We never use the camera here.' },
                { icon: 'message-square' as const, t: 'Type too', d: 'Open the side chat any time during the call.' },
              ].map((x) => (
                <View key={x.t} style={styles.tip}>
                  <View style={styles.tipIcon}>
                    <Feather name={x.icon} size={16} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText weight="bold" size={14} color={colors.ink}>
                      {x.t}
                    </AppText>
                    <AppText variant="small">{x.d}</AppText>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
        {ageModal}
      </View>
    );
  }

  // ---------- Call room ----------
  const connected = status === 'connected' && !!stranger;
  const avatar = isMobile ? Math.round(Math.max(60, Math.min(84, (width - 150) / 2.4))) : 128;
  const showSideChat = chatOpen && !isMobile && connected;

  return (
    <View style={[styles.root, { backgroundColor: colors.stage }]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <LinearGradient colors={[colors.stage, colors.stageAlt, colors.stage]} style={{ flex: 1 }}>
          <View style={styles.topOverlay}>
            <View style={[styles.statusPill, glass(true)]}>
              <View style={[styles.liveDot, !connected && { backgroundColor: colors.accent }]} />
              <AppText size={12} weight="bold" color={colors.white}>
                {connected ? `On call · ${timer.label}` : 'Searching'}
              </AppText>
            </View>
            {connected ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <IconButton icon="info" variant="glass" size={42} label="Stranger info" onPress={() => setProfileOpen(true)} />
                <IconButton icon="flag" variant="glass" size={42} label="Report" onPress={() => setReportOpen(true)} />
              </View>
            ) : null}
          </View>

          <View style={styles.center}>
            {connected ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: isMobile ? 8 : 28, maxWidth: '100%' }}>
                  <CallerAvatar name={me} label="You" size={avatar} muted={!media.micOn} />
                  <SoundWave active bars={width < 360 ? 5 : isMobile ? 7 : 15} height={isMobile ? 40 : 56} />
                  <Pressable onPress={() => setProfileOpen(true)} accessibilityLabel="Stranger profile">
                    <CallerAvatar name={stranger!.handle} label={`@${stranger!.handle}`} size={avatar} color={stranger!.avatarColor} />
                  </Pressable>
                </View>
                <View style={{ alignItems: 'center', gap: 6, marginTop: 28 }}>
                  <AppText variant="h2" color={colors.white} align="center">
                    {timer.label}
                  </AppText>
                  <StrangerDetails stranger={stranger!} dark />
                  {stranger!.roomId ? (
                    <View style={{ marginTop: 8 }}>
                      <CallQualityBadge state={call.state} quality={call.quality} />
                    </View>
                  ) : null}
                  {media.status === 'denied' ? (
                    <View style={{ marginTop: 10, maxWidth: 420, width: '100%' }}>
                      <PermissionHelp what="mic" onRetry={media.retry} dark />
                    </View>
                  ) : null}
                </View>
              </>
            ) : (
              <SearchingView dark title="Looking for someone to talk to…" />
            )}
          </View>

          {chatOpen && isMobile && connected ? (
            <View style={styles.mobileChat}>
              <CallChatPanel stranger={stranger!} chat={chat} onClose={() => setChatOpen(false)} />
            </View>
          ) : null}

          <View style={styles.dockWrap}>
            <CallDock
              status={connected ? 'connected' : 'searching'}
              micOn={media.micOn}
              onMic={media.toggleMic}
              onNext={next}
              onEnd={() => {
                setChatOpen(false);
                session.stop();
              }}
              onChat={() => setChatOpen((v) => !v)}
              chatOpen={chatOpen}
              unread={chat.unread}
            />
          </View>
        </LinearGradient>

        {showSideChat ? (
          <View style={styles.sideChat}>
            <CallChatPanel stranger={stranger!} chat={chat} onClose={() => setChatOpen(false)} />
          </View>
        ) : null}
      </View>

      <StrangerProfileSheet stranger={stranger} visible={profileOpen} onClose={() => setProfileOpen(false)} onReport={() => setReportOpen(true)} />
      <ReportSheet visible={reportOpen} onClose={() => setReportOpen(false)} stranger={stranger} mode="voice" onDone={next} />
      {ageModal}
      <RemoteAudio stream={call.remoteStream} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  lobby: { padding: 20, gap: 24, maxWidth: 1200, width: '100%', alignSelf: 'center', alignItems: 'flex-start' },
  card: { backgroundColor: colors.surface, borderRadius: radius.xxl, padding: 28, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  preview: { borderRadius: radius.xxl, paddingVertical: 40, paddingHorizontal: 20, alignItems: 'center', overflow: 'hidden' },
  ghost: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  tips: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: 8 },
  tip: { flexDirection: 'row', gap: 12, padding: 12, alignItems: 'flex-start' },
  tipIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 2, borderColor: 'rgba(52,211,153,0.35)', alignItems: 'center', justifyContent: 'center' },
  mutedBadge: { position: 'absolute', right: 4, bottom: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.stage },
  topOverlay: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, maxWidth: '100%' },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.successDot },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, paddingBottom: 110 },
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' },
  mobileChat: { position: 'absolute', left: 10, right: 10, bottom: 96, height: 300 },
  sideChat: { width: 360, padding: 12, backgroundColor: colors.stageAlt },
});
