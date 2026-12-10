import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PremiumButton, ScreenHeader, useImmersive } from '@/components/layout/SiteChrome';
import { AppText } from '@/components/ui/Text';
import { IconButton } from '@/components/ui/Button';
import { MatchLobby } from '@/components/chat/MatchSetup';
import { SearchingView } from '@/components/chat/Searching';
import { ReportSheet } from '@/components/chat/ReportSheet';
import { StrangerDetails, StrangerProfileSheet } from '@/components/chat/StrangerDetails';
import { useAgeGate } from '@/components/chat/AgeGate';
import { PermissionHelp, SelfTile, StrangerTile, useLocalMedia } from '@/components/chat/media';
import { useCallConnection } from '@/components/chat/rtc';
import { CallChatPanel, CallDock, CallQualityBadge, useCallChat, useCallRecovery } from '@/components/chat/call';
import { colors, glass, radius, shadow } from '@/theme';
import { useBreakpoint, useElapsed, useMatchSession } from '@/hooks';
import { useAppStore } from '@/store/useAppStore';

export default function VideoChatScreen() {
  const { isMobile, isDesktop, width } = useBreakpoint();
  const session = useMatchSession('video');
  const { status, stranger } = session;
  const media = useLocalMedia({ video: true, audio: true, askFirst: true });
  const { guard, modal: ageModal } = useAgeGate();
  const toast = useAppStore((s) => s.toast);
  const [reportOpen, setReportOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const chat = useCallChat(status === 'connected' ? stranger : null, chatOpen);
  const timer = useElapsed(status === 'connected');
  useImmersive(status !== 'idle');
  const call = useCallConnection({
    stranger: status === 'connected' ? stranger : null,
    localStream: media.stream,
    mediaReady: media.status !== 'requesting' && media.status !== 'idle',
    video: true,
  });

  // Mock matches only: strangers sometimes move on. Requeue automatically.
  useEffect(() => {
    if (status !== 'connected' || stranger?.roomId) return;
    const t = setTimeout(() => {
      toast('They moved on. Finding your next match…');
      session.next();
    }, 25000 + Math.random() * 60000);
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

  // Pressing Start is a clear yes to the camera, even if the explainer button wasn't tapped.
  const start = () =>
    guard(() => {
      media.allow();
      session.start();
    });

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
        <ScreenHeader icon="video" title="Video chat" subtitle="Face-to-face with a random person" right={<PremiumButton />} />
        <ScrollView contentContainerStyle={[styles.lobby, { flexDirection: isDesktop ? 'row' : 'column' }]}>
          <View style={[isDesktop ? { flex: 1.2 } : { width: '100%' }, { gap: 12 }]}>
            <View>
              <SelfTile media={media} style={{ aspectRatio: isMobile ? 3 / 4 : 16 / 11, width: '100%', borderRadius: radius.xxl }} />
              <View style={styles.previewTop}>
                <View style={[styles.glassPill, glass(true)]}>
                  <View style={[styles.liveDot, { backgroundColor: media.status === 'ready' ? colors.successDot : colors.accent }]} />
                  <AppText size={12} weight="bold" color={colors.white}>
                    {media.status === 'ready' ? 'Camera ready' : media.status === 'requesting' ? 'Connecting camera…' : media.status === 'consent' ? 'Camera off' : 'Camera unavailable'}
                  </AppText>
                </View>
              </View>
              <View style={styles.previewDock}>
                <View style={[styles.miniDock, glass(true)]}>
                  <IconButton icon={media.micOn ? 'mic' : 'mic-off'} variant={media.micOn ? 'glass' : 'danger'} label="Toggle mic" size={44} onPress={media.toggleMic} />
                  <IconButton icon={media.camOn ? 'video' : 'video-off'} variant={media.camOn ? 'glass' : 'danger'} label="Toggle camera" size={44} onPress={media.toggleCam} />
                </View>
              </View>
            </View>
            {media.status === 'denied' ? (
              <PermissionHelp what="camera" onRetry={media.retry} />
            ) : (
              <AppText variant="small">Check your lighting and framing. Only you can see this preview until you match.</AppText>
            )}
          </View>
          <View style={[styles.card, isDesktop ? { flex: 1, maxWidth: 460 } : { width: '100%' }, isMobile && { padding: 18 }]}>
            <MatchLobby mode="video" onStart={start} />
          </View>
        </ScrollView>
        {ageModal}
      </View>
    );
  }

  // ---------- Stage ----------
  const pipW = isMobile ? Math.round(Math.min(120, width * 0.28)) : 220;
  const pipH = isMobile ? Math.round(pipW * 1.35) : 140;
  const showSideChat = chatOpen && !isMobile && stranger && status === 'connected';

  return (
    <View style={[styles.root, { backgroundColor: colors.stage }]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1 }}>
          {status === 'connected' && stranger ? (
            <StrangerTile stranger={stranger} style={{ flex: 1, borderRadius: 0 }} remoteStream={call.remoteStream} callState={call.state} />
          ) : (
            <View style={styles.searchStage}>
              <SearchingView dark title="Finding your next face-to-face…" />
            </View>
          )}

          {/* Top overlay */}
          <View style={styles.topOverlay}>
            {status === 'connected' && stranger ? (
              <Pressable onPress={() => setProfileOpen(true)} style={[styles.whoCard, glass(true)]}>
                <View style={styles.liveDot} />
                <View style={{ minWidth: 0, flexShrink: 1 }}>
                  <AppText weight="bold" color={colors.white} size={14} numberOfLines={1}>
                    @{stranger.handle}
                  </AppText>
                  <StrangerDetails stranger={stranger} dark />
                </View>
                <View style={styles.timer}>
                  <AppText size={12} weight="bold" color="#6EE7B7">
                    {timer.label}
                  </AppText>
                </View>
              </Pressable>
            ) : (
              <View style={[styles.whoCard, glass(true)]}>
                <View style={[styles.liveDot, { backgroundColor: colors.accent }]} />
                <AppText size={12} weight="bold" color={colors.white}>
                  Searching
                </AppText>
              </View>
            )}
            {status === 'connected' ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                {stranger?.roomId && !isMobile ? <CallQualityBadge state={call.state} quality={call.quality} /> : null}
                <IconButton icon="info" variant="glass" size={42} label="Stranger info" onPress={() => setProfileOpen(true)} />
                <IconButton icon="flag" variant="glass" size={42} label="Report" onPress={() => setReportOpen(true)} />
              </View>
            ) : null}
          </View>

          {status === 'connected' && stranger?.roomId && isMobile ? (
            <View style={styles.qualityMobile}>
              <CallQualityBadge state={call.state} quality={call.quality} compact />
            </View>
          ) : null}

          {/* Self view */}
          <View style={[styles.pip, { width: pipW, height: pipH, bottom: isMobile ? 104 : 112 }]}>
            <SelfTile media={media} small style={{ flex: 1, borderRadius: 16 }} />
          </View>

          {/* Mobile chat overlay */}
          {chatOpen && isMobile && stranger && status === 'connected' ? (
            <View style={styles.mobileChat}>
              <CallChatPanel stranger={stranger} chat={chat} onClose={() => setChatOpen(false)} />
            </View>
          ) : null}

          {/* Dock */}
          <View style={styles.dockWrap}>
            <CallDock
              status={status === 'connected' ? 'connected' : 'searching'}
              micOn={media.micOn}
              camOn={media.camOn}
              onMic={media.toggleMic}
              onCam={media.toggleCam}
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
        </View>

        {showSideChat ? (
          <View style={styles.sideChat}>
            <CallChatPanel stranger={stranger!} chat={chat} onClose={() => setChatOpen(false)} />
          </View>
        ) : null}
      </View>

      <StrangerProfileSheet stranger={stranger} visible={profileOpen} onClose={() => setProfileOpen(false)} onReport={() => setReportOpen(true)} />
      <ReportSheet visible={reportOpen} onClose={() => setReportOpen(false)} stranger={stranger} mode="video" onDone={next} />
      {ageModal}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  lobby: { padding: 20, gap: 24, maxWidth: 1200, width: '100%', alignSelf: 'center', alignItems: 'flex-start' },
  card: { backgroundColor: colors.surface, borderRadius: radius.xxl, padding: 28, borderWidth: 1, borderColor: colors.border, ...shadow(1) },
  previewTop: { position: 'absolute', top: 14, left: 14 },
  previewDock: { position: 'absolute', bottom: 16, left: 0, right: 0, alignItems: 'center' },
  miniDock: { flexDirection: 'row', gap: 10, padding: 8, borderRadius: 20 },
  glassPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.successDot },
  searchStage: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.stage },
  topOverlay: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  whoCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg, flexShrink: 1, maxWidth: 440 },
  timer: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(52,211,153,0.14)' },
  qualityMobile: { position: 'absolute', top: 72, left: 14 },
  pip: { position: 'absolute', right: 16, borderRadius: 18, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', overflow: 'hidden', ...shadow(3) },
  dockWrap: { position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' },
  mobileChat: { position: 'absolute', left: 10, right: 10, bottom: 96, height: 300 },
  sideChat: { width: 360, padding: 12, backgroundColor: colors.stageAlt },
});
