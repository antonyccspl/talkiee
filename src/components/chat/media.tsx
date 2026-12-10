import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/Text';
import { LogoMark } from '@/components/ui/Logo';
import { colors } from '@/theme';
import { Stranger } from '@/services/types';
import type { CallState } from './rtc';

/** consent = waiting for the user to tap "Allow" on our explainer before the browser asks. */
type MediaStatus = 'idle' | 'consent' | 'requesting' | 'ready' | 'denied' | 'unsupported';

/** Has this site already been given camera (and mic) access? Unknown/unsupported counts as no. */
async function alreadyAllowed(video: boolean, audio: boolean): Promise<boolean> {
  const perms = (globalThis as any).navigator?.permissions;
  if (!perms?.query) return false;
  try {
    const names = [video && 'camera', audio && 'microphone'].filter(Boolean) as string[];
    const results = await Promise.all(names.map((name) => perms.query({ name })));
    return results.every((r: any) => r.state === 'granted');
  } catch {
    return false; // e.g. Firefox doesn't support querying camera permission
  }
}

/**
 * Local camera/mic (web: getUserMedia), attached to the call's RTCPeerConnection.
 * Only held while the screen is focused: the router keeps screens mounted in the background when
 * another page is opened, so the camera/mic would otherwise stay on (browser's red dot) after leaving.
 */
export function useLocalMedia({ video, audio, enabled: wanted = true, askFirst = false }: { video: boolean; audio: boolean; enabled?: boolean; askFirst?: boolean }) {
  const focused = useIsFocused();
  // askFirst: explain why we need the camera before the browser's own prompt appears (a cold
  // browser prompt gets denied far more often). Skipped when access was already granted.
  const [consent, setConsent] = useState<'unknown' | 'needed' | 'given'>(askFirst ? 'unknown' : 'given');
  const enabled = wanted && focused && consent === 'given';
  const [stream, setStream] = useState<any>(null);
  const [status, setStatus] = useState<MediaStatus>('idle');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(video);
  const streamRef = useRef<any>(null);
  // Latest toggle state, applied to a fresh stream when the screen is reopened.
  const wantMic = useRef(true);
  const wantCam = useRef(video);
  const supported = Platform.OS === 'web' && !!(globalThis as any).navigator?.mediaDevices?.getUserMedia;

  /**
   * Asks for camera/mic and stores the result. State is only set inside the promise callbacks.
   * `isCancelled` lets the caller drop a stream that arrives after unmount.
   */
  const acquire = useCallback(
    (isCancelled: () => boolean = () => false) =>
      (globalThis as any).navigator.mediaDevices
        .getUserMedia({ video: video ? { facingMode: 'user', width: { ideal: 1280 } } : false, audio })
        .then(
          (s: any) => {
            if (isCancelled()) {
              s.getTracks().forEach((t: any) => t.stop());
              return;
            }
            s.getAudioTracks().forEach((t: any) => (t.enabled = wantMic.current));
            s.getVideoTracks().forEach((t: any) => (t.enabled = wantCam.current));
            streamRef.current = s;
            setStream(s);
            setStatus('ready');
          },
          () => {
            if (!isCancelled()) setStatus('denied');
          },
        ),
    [video, audio],
  );

  // Retry button: an event handler, so setting state up front is fine.
  const retry = useCallback(() => {
    if (!supported) return;
    setStatus('requesting');
    acquire();
  }, [supported, acquire]);

  useEffect(() => {
    if (!enabled || !supported) return;
    let cancelled = false;
    acquire(() => cancelled);
    return () => {
      cancelled = true;
      streamRef.current?.getTracks?.().forEach((t: any) => t.stop());
      streamRef.current = null;
      setStream(null);
      setStatus('idle');
    };
  }, [acquire, enabled, supported]);

  useEffect(() => {
    if (consent !== 'unknown' || !supported) return;
    let cancelled = false;
    alreadyAllowed(video, audio).then((ok) => {
      if (!cancelled) setConsent(ok ? 'given' : 'needed');
    });
    return () => {
      cancelled = true;
    };
  }, [consent, supported, video, audio]);

  /** The user agreed on our explainer (or pressed Start): now let the browser ask. */
  const allow = useCallback(() => setConsent('given'), []);

  // 'idle' while enabled means the request in the effect above is still pending.
  const shownStatus: MediaStatus = !supported
    ? 'unsupported'
    : consent === 'needed'
      ? 'consent'
      : consent === 'unknown' && wanted
        ? 'requesting'
        : enabled && status === 'idle'
          ? 'requesting'
          : status;

  const toggleMic = () => {
    const next = !micOn;
    wantMic.current = next;
    streamRef.current?.getAudioTracks?.().forEach((t: any) => (t.enabled = next));
    setMicOn(next);
  };
  const toggleCam = () => {
    const next = !camOn;
    wantCam.current = next;
    streamRef.current?.getVideoTracks?.().forEach((t: any) => (t.enabled = next));
    setCamOn(next);
  };

  return { stream, status: shownStatus, micOn, camOn, toggleMic, toggleCam, retry, allow };
}

export function LocalVideo({ stream, mirrored = true, style }: { stream: any; mirrored?: boolean; style?: any }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  if (Platform.OS !== 'web') return null;
  return React.createElement('video', {
    ref,
    autoPlay: true,
    muted: true,
    playsInline: true,
    style: { width: '100%', height: '100%', objectFit: 'cover', transform: mirrored ? 'scaleX(-1)' : undefined, ...style },
  });
}

/** The stranger's video with sound (web). */
export function RemoteVideo({ stream }: { stream: any }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  if (Platform.OS !== 'web') return null;
  return React.createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', background: '#000' },
  });
}

/** Plays the stranger's audio in a voice call (web). Renders nothing visible. */
export function RemoteAudio({ stream }: { stream: any }) {
  const ref = useRef<any>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  if (Platform.OS !== 'web' || !stream) return null;
  return React.createElement('audio', { ref, autoPlay: true });
}

export function TileLabel({ text, dot }: { text: string; dot?: boolean }) {
  return (
    <View style={styles.label}>
      {dot ? <View style={styles.dot} /> : null}
      <AppText size={13} weight="bold" color={colors.white} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

/** "You" tile: live camera preview or an off/denied placeholder. */
export function SelfTile({ media, style, small }: { media: ReturnType<typeof useLocalMedia>; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const showVideo = media.status === 'ready' && media.camOn;
  let msg = 'Camera off';
  let icon: keyof typeof Feather.glyphMap = 'video-off';
  if (media.status === 'requesting') {
    msg = 'Starting camera…';
    icon = 'video';
  } else if (media.status === 'consent') {
    msg = 'Camera not started yet';
    icon = 'video';
  } else if (media.status === 'denied') {
    msg = 'Camera blocked: see the steps below';
    icon = 'alert-circle';
  } else if (media.status === 'unsupported') {
    msg = 'Camera not available on this device';
    icon = 'video-off';
  }

  if (media.status === 'consent' && !small) {
    return (
      <View style={[styles.tile, style]}>
        <View style={styles.center}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(52,211,153,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="video" size={28} color="#6EE7B7" />
          </View>
          <AppText weight="extrabold" size={17} color={colors.white} align="center" style={{ marginTop: 14 }}>
            Turn on your camera
          </AppText>
          <AppText size={13} color="rgba(255,255,255,0.7)" align="center" style={{ marginTop: 6, maxWidth: 300 }}>
            So the person you match with can see and hear you. Your browser will ask next: tap Allow. Nothing is recorded.
          </AppText>
          <Pressable onPress={media.allow} style={styles.allowBtn} accessibilityRole="button">
            <Feather name="check" size={16} color={colors.white} />
            <AppText weight="bold" color={colors.white} size={14}>
              Allow camera & mic
            </AppText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.tile, style]}>
      {showVideo ? (
        <LocalVideo stream={media.stream} />
      ) : (
        <View style={styles.center}>
          <Feather name={icon} size={small ? 20 : 28} color="rgba(255,255,255,0.6)" />
          {!small ? (
            <AppText size={14} color="rgba(255,255,255,0.65)" align="center" style={{ marginTop: 10, maxWidth: 260 }}>
              {msg}
            </AppText>
          ) : null}
        </View>
      )}
      <View style={styles.bl}>
        <TileLabel text={!media.micOn ? 'You · muted' : 'You'} />
      </View>
    </View>
  );
}

/**
 * The stranger's tile: their live video once the WebRTC call connects, otherwise an animated
 * placeholder (mock matches always use the placeholder).
 */
export function StrangerTile({
  stranger,
  style,
  speaking = true,
  remoteStream,
  callState,
}: {
  stranger: Stranger;
  style?: StyleProp<ViewStyle>;
  speaking?: boolean;
  remoteStream?: any;
  callState?: CallState;
}) {
  const breathe = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(breathe, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breathe]);

  return (
    <View style={[styles.tile, style]}>
      <LinearGradient colors={[stranger.avatarColor, colors.stage]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.center}>
        <Animated.View
          style={{
            width: 130,
            height: 130,
            borderRadius: 65,
            backgroundColor: 'rgba(255,255,255,0.14)',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: speaking ? breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) : 1 }],
          }}
        >
          <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
            <AppText weight="extrabold" color={colors.white} size={42}>
              {stranger.handle[0].toUpperCase()}
            </AppText>
          </View>
        </Animated.View>
        <AppText size={12} color="rgba(255,255,255,0.55)" style={{ marginTop: 16 }}>
          {!stranger.roomId
            ? 'Live video (demo feed)'
            : callState === 'failed'
              ? 'Couldn’t connect. Finding someone new…'
              : callState === 'reconnecting'
                ? 'Connection dropped. Reconnecting…'
              : Platform.OS !== 'web'
                ? 'Video calls work on the website for now'
                : 'Connecting video…'}
        </AppText>
      </View>
      {remoteStream ? <RemoteVideo stream={remoteStream} /> : null}
      <View style={styles.watermark}>
        <LogoMark size={18} />
        <AppText size={12} weight="bold" color="rgba(255,255,255,0.6)">
          talkiee
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  help: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  allowBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 999, backgroundColor: colors.primary },
  tile: { backgroundColor: colors.stage, borderRadius: 20, overflow: 'hidden', position: 'relative' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 16 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, maxWidth: 260 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.successDot },
  bl: { position: 'absolute', left: 12, bottom: 12 },
  watermark: { position: 'absolute', left: 18, bottom: 26, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.8 },
  tl: { position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: 0.85 },
  tr: { position: 'absolute', right: 14, top: 14, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
});

/** Steps to turn camera/mic access back on, for the browser the person is actually using. */
export function permissionSteps(what: 'camera' | 'mic'): string[] {
  const ua = String((globalThis as any).navigator?.userAgent ?? '');
  const thing = what === 'camera' ? 'Camera and Microphone' : 'Microphone';
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return [
      'Tap “aA” (or the page icon) at the left of the address bar.',
      `Choose Website Settings and set ${thing} to Allow.`,
      'Reload this page. Still blocked? Settings app → Safari → ' + (what === 'camera' ? 'Camera / Microphone' : 'Microphone') + ' → Allow.',
    ];
  }
  if (/Android/i.test(ua)) {
    return [
      'Tap the settings icon (or lock) at the left of the address bar.',
      `Tap Permissions and turn on ${thing}.`,
      'Reload this page. Still blocked? Phone Settings → Apps → your browser → Permissions.',
    ];
  }
  if (/Firefox/i.test(ua)) {
    return ['Click the crossed-out camera/mic icon in the address bar.', 'Remove the “Blocked” setting.', 'Reload the page and choose Allow.'];
  }
  return [
    'Click the lock / settings icon at the left of the address bar.',
    `Set ${thing} to Allow.`,
    'Reload the page. Also check that no other app (Zoom, Teams, Meet) is using the ' + (what === 'camera' ? 'camera.' : 'mic.'),
  ];
}

export function PermissionHelp({ what, onRetry, dark }: { what: 'camera' | 'mic'; onRetry?: () => void; dark?: boolean }) {
  const steps = permissionSteps(what);
  const ink = dark ? colors.white : colors.ink;
  const sub = dark ? 'rgba(255,255,255,0.75)' : colors.text;
  return (
    <View style={[styles.help, dark && { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.15)' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="alert-circle" size={16} color={colors.danger} />
        <AppText weight="bold" size={14} color={ink}>
          {what === 'camera' ? 'Camera / mic access is blocked' : 'Microphone access is blocked'}
        </AppText>
      </View>
      {steps.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <AppText size={13} weight="bold" color={colors.primary}>
            {i + 1}.
          </AppText>
          <AppText size={13} color={sub} style={{ flex: 1 }}>
            {s}
          </AppText>
        </View>
      ))}
      {onRetry ? (
        <AppText size={13} weight="bold" color={colors.primary} onPress={onRetry}>
          I’ve allowed it, try again
        </AppText>
      ) : null}
    </View>
  );
}
