import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { joinRoom, Signal } from '@/services/room';
import { Stranger } from '@/services/types';
import { ensureSession, supabase } from '@/lib/supabase';
import { logError } from '@/services/errorLog';

export type CallState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed';
/** good = smooth; weak = noticeable lag/loss; poor = barely usable. null until measured. */
export type CallQuality = 'good' | 'weak' | 'poor' | null;

/** How long a call may take to connect before we give up and move on. */
const CONNECT_TIMEOUT_MS = 20000;
/** How long a dropped call may try to recover before it counts as failed. */
const RECONNECT_TIMEOUT_MS = 12000;

const STUN: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

// ICE servers: STUN finds a direct route; TURN (relay) is needed on many mobile networks, offices and
// hostels. Short-lived TURN credentials come from the turn-credentials Edge Function, cached until
// shortly before they expire. EXPO_PUBLIC_TURN_* is a manual fallback.
let cached: { servers: RTCIceServer[]; until: number } | null = null;
let inflight: Promise<RTCIceServer[]> | null = null;

function envServers(): RTCIceServer[] {
  const turnUrl: string | undefined = process.env.EXPO_PUBLIC_TURN_URL;
  if (!turnUrl) return STUN;
  return [
    ...STUN,
    {
      urls: turnUrl.split(',').map((u: string) => u.trim()),
      username: process.env.EXPO_PUBLIC_TURN_USERNAME,
      credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL,
    },
  ];
}

export function getIceServers(): Promise<RTCIceServer[]> {
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.servers);
  if (!supabase) return Promise.resolve(envServers());
  inflight ??= (async () => {
    try {
      await ensureSession();
      const { data, error } = await supabase!.functions.invoke('turn-credentials', { body: {} });
      if (error || !Array.isArray(data?.iceServers) || !data.iceServers.length) throw error ?? new Error('no servers');
      const ttl = Math.max(60, Number(data.ttl) || 300);
      const servers = data.relay ? (data.iceServers as RTCIceServer[]) : envServers();
      cached = { servers, until: Date.now() + (ttl - 60) * 1000 };
      return servers;
    } catch {
      cached = { servers: envServers(), until: Date.now() + 60000 };
      return cached.servers;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Fetch TURN credentials early (e.g. while searching), so connecting a match isn't delayed. */
export const prefetchIceServers = () => {
  if (rtcSupported()) void getIceServers();
};

const rtcSupported = () => Platform.OS === 'web' && typeof (globalThis as any).RTCPeerConnection === 'function';

/** Round-trip time and packet loss of the active connection, turned into a simple rating. */
async function measure(pc: RTCPeerConnection, prev: { lost: number; recv: number }) {
  const stats = await pc.getStats();
  let rtt: number | undefined;
  let lost = 0;
  let recv = 0;
  let relay = false;
  stats.forEach((s: any) => {
    if (s.type === 'candidate-pair' && s.state === 'succeeded' && (s.nominated || s.selected)) {
      if (typeof s.currentRoundTripTime === 'number') rtt = s.currentRoundTripTime;
      const local = stats.get(s.localCandidateId) as any;
      const remote = stats.get(s.remoteCandidateId) as any;
      relay = local?.candidateType === 'relay' || remote?.candidateType === 'relay';
    }
    if (s.type === 'inbound-rtp') {
      lost += s.packetsLost ?? 0;
      recv += s.packetsReceived ?? 0;
    }
  });
  const dLost = Math.max(0, lost - prev.lost);
  const dRecv = Math.max(0, recv - prev.recv);
  const loss = dLost + dRecv > 0 ? dLost / (dLost + dRecv) : 0;
  let quality: CallQuality = 'good';
  if ((rtt ?? 0) > 0.8 || loss > 0.1) quality = 'poor';
  else if ((rtt ?? 0) > 0.35 || loss > 0.03) quality = 'weak';
  return { quality, totals: { lost, recv }, rtt, loss, relay };
}

/**
 * Peer-to-peer call with the matched stranger (web only for now; native needs react-native-webrtc).
 * Signalling goes over the room's Realtime channel:
 *   both sides send "hello" when ready -> the initiator answers a hello with an offer ->
 *   the other side answers -> ICE candidates flow both ways.
 * Starts once local media has settled (`mediaReady`), so the offer includes our tracks.
 * A call that can't connect within 20s, or drops and doesn't recover within 12s, becomes 'failed'.
 */
export function useCallConnection({
  stranger,
  localStream,
  mediaReady,
  video,
}: {
  stranger: Stranger | null;
  localStream: any;
  mediaReady: boolean;
  video: boolean;
}) {
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [state, setState] = useState<CallState>('idle');
  const [quality, setQuality] = useState<CallQuality>(null);
  const streamRef = useRef(localStream);
  useEffect(() => {
    streamRef.current = localStream;
  }, [localStream]);

  const roomId = stranger?.roomId;
  const initiator = !!stranger?.initiator;

  useEffect(() => {
    if (!roomId || !mediaReady || !rtcSupported()) return;
    let closed = false;
    let pc: RTCPeerConnection | null = null;
    let room: ReturnType<typeof joinRoom> | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let statsTimer: ReturnType<typeof setInterval> | null = null;
    let everConnected = false;
    let lastRelay = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const fail = (reason: string) => {
      if (closed) return;
      setState('failed');
      logError('call_failed', reason, { mode: video ? 'video' : 'voice', initiator, everConnected, relay: lastRelay, turn: cached?.servers.some((s) => s.username) ?? false });
    };

    void getIceServers().then((iceServers) => {
      if (closed) return;
      const RTC = (globalThis as any).RTCPeerConnection;
      const conn: RTCPeerConnection = new RTC({ iceServers });
      pc = conn;
      const stream = streamRef.current;
      if (stream) {
        stream.getTracks().forEach((t: MediaStreamTrack) => conn.addTrack(t, stream));
      } else {
        // No camera/mic permission: still receive the stranger.
        conn.addTransceiver('audio', { direction: 'recvonly' });
        if (video) conn.addTransceiver('video', { direction: 'recvonly' });
      }

      let offered = false;
      const pendingIce: RTCIceCandidateInit[] = [];

      conn.ontrack = (e) => {
        if (e.streams[0]) setRemoteStream(e.streams[0]);
      };

      let totals = { lost: 0, recv: 0 };
      const startStats = () => {
        if (statsTimer) return;
        statsTimer = setInterval(() => {
          if (closed || conn.connectionState !== 'connected') return;
          measure(conn, totals).then(
            (m) => {
              if (closed) return;
              totals = m.totals;
              lastRelay = m.relay;
              setQuality(m.quality);
            },
            () => {},
          );
        }, 3000);
      };

      conn.onconnectionstatechange = () => {
        if (closed) return;
        const s = conn.connectionState;
        if (s === 'connected') {
          everConnected = true;
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = null;
          setState('connected');
          startStats();
        } else if (s === 'disconnected') {
          // Often a short network blip (switching Wi-Fi/mobile data). Ask for a fresh route and wait.
          setState('reconnecting');
          setQuality('poor');
          if (initiator) conn.restartIce?.();
          reconnectTimer ??= setTimeout(() => fail('dropped and did not recover'), RECONNECT_TIMEOUT_MS);
        } else if (s === 'failed') {
          fail(everConnected ? 'connection lost' : 'could not connect');
        } else if (s === 'connecting' || s === 'new') {
          setState(everConnected ? 'reconnecting' : 'connecting');
        }
      };

      // Never connected in time (both sides behind strict networks, other side's tab froze, ...).
      timers.push(setTimeout(() => !everConnected && fail('connect timeout'), CONNECT_TIMEOUT_MS));

      const flushIce = async () => {
        while (pendingIce.length) await conn.addIceCandidate(pendingIce.shift()!).catch(() => {});
      };

      const sendOffer = async (iceRestart = false) => {
        await conn.setLocalDescription(await conn.createOffer({ iceRestart }));
        room?.signal({ type: 'sdp', sdp: { type: 'offer', sdp: conn.localDescription!.sdp } });
      };

      // restartIce() fires negotiationneeded; only the initiator offers, so offers never collide.
      conn.onnegotiationneeded = () => {
        if (closed || !initiator || !offered || conn.signalingState !== 'stable') return;
        sendOffer(true).catch(() => {});
      };

      const onSignal = async (s: Signal) => {
        if (closed) return;
        try {
          if (s.type === 'hello') {
            if (initiator && !offered) {
              offered = true;
              await sendOffer();
            } else if (!initiator) {
              room?.signal({ type: 'hello' }); // the initiator may have joined after our first hello
            }
          } else if (s.type === 'sdp') {
            if (s.sdp.type === 'offer' && !initiator) {
              await conn.setRemoteDescription(s.sdp);
              await flushIce();
              await conn.setLocalDescription(await conn.createAnswer());
              room?.signal({ type: 'sdp', sdp: { type: 'answer', sdp: conn.localDescription!.sdp } });
            } else if (s.sdp.type === 'answer' && initiator && conn.signalingState === 'have-local-offer') {
              await conn.setRemoteDescription(s.sdp);
              await flushIce();
            }
          } else if (s.type === 'ice') {
            const c = s.candidate as RTCIceCandidateInit;
            if (conn.remoteDescription) await conn.addIceCandidate(c).catch(() => {});
            else pendingIce.push(c);
          }
        } catch (e) {
          if (__DEV__) console.warn('[rtc] signalling error', e);
        }
      };

      room = joinRoom(roomId, { onSignal });
      conn.onicecandidate = (e) => {
        if (e.candidate) room?.signal({ type: 'ice', candidate: e.candidate.toJSON() as Record<string, unknown> });
      };
      setState('connecting');
      room.signal({ type: 'hello' });
    });

    return () => {
      closed = true;
      timers.forEach(clearTimeout);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (statsTimer) clearInterval(statsTimer);
      room?.dispose();
      pc?.close();
      setRemoteStream(null);
      setState('idle');
      setQuality(null);
    };
  }, [roomId, initiator, mediaReady, video]);

  return { remoteStream, state, quality, supported: rtcSupported() };
}
