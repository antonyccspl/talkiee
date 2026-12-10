import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { joinRoom, Signal } from '@/services/room';
import { Stranger } from '@/services/types';

export type CallState = 'idle' | 'connecting' | 'connected' | 'failed';

// STUN finds a direct route. Many mobile/corporate networks need a TURN relay as well: set the
// EXPO_PUBLIC_TURN_* vars (e.g. Cloudflare Calls TURN or Twilio Network Traversal).
function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const turnUrl: string | undefined = process.env.EXPO_PUBLIC_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(',').map((u: string) => u.trim()),
      username: process.env.EXPO_PUBLIC_TURN_USERNAME,
      credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}

const rtcSupported = () => Platform.OS === 'web' && typeof (globalThis as any).RTCPeerConnection === 'function';

/**
 * Peer-to-peer call with the matched stranger (web only for now; native needs react-native-webrtc).
 * Signalling goes over the room's Realtime channel:
 *   both sides send "hello" when ready -> the initiator answers a hello with an offer ->
 *   the other side answers -> ICE candidates flow both ways.
 * Starts once local media has settled (`mediaReady`), so the offer includes our tracks.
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
  const streamRef = useRef(localStream);
  useEffect(() => {
    streamRef.current = localStream;
  }, [localStream]);

  const roomId = stranger?.roomId;
  const initiator = !!stranger?.initiator;

  useEffect(() => {
    if (!roomId || !mediaReady || !rtcSupported()) return;
    const RTC = (globalThis as any).RTCPeerConnection;
    const pc: RTCPeerConnection = new RTC({ iceServers: iceServers() });
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t: MediaStreamTrack) => pc.addTrack(t, stream));
    } else {
      // No camera/mic permission: still receive the stranger.
      pc.addTransceiver('audio', { direction: 'recvonly' });
      if (video) pc.addTransceiver('video', { direction: 'recvonly' });
    }

    let offered = false;
    let closed = false;
    const pendingIce: RTCIceCandidateInit[] = [];

    pc.ontrack = (e) => {
      if (e.streams[0]) setRemoteStream(e.streams[0]);
    };
    pc.onconnectionstatechange = () => {
      if (closed) return;
      const s = pc.connectionState;
      if (s === 'connected') setState('connected');
      else if (s === 'failed') setState('failed');
      else if (s === 'connecting' || s === 'new') setState('connecting');
    };

    const flushIce = async () => {
      while (pendingIce.length) await pc.addIceCandidate(pendingIce.shift()!).catch(() => {});
    };

    const onSignal = async (s: Signal) => {
      if (closed) return;
      try {
        if (s.type === 'hello') {
          if (initiator && !offered) {
            offered = true;
            await pc.setLocalDescription(await pc.createOffer());
            room.signal({ type: 'sdp', sdp: { type: 'offer', sdp: pc.localDescription!.sdp } });
          } else if (!initiator) {
            room.signal({ type: 'hello' }); // the initiator may have joined after our first hello
          }
        } else if (s.type === 'sdp') {
          if (s.sdp.type === 'offer' && !initiator) {
            await pc.setRemoteDescription(s.sdp);
            await flushIce();
            await pc.setLocalDescription(await pc.createAnswer());
            room.signal({ type: 'sdp', sdp: { type: 'answer', sdp: pc.localDescription!.sdp } });
          } else if (s.sdp.type === 'answer' && initiator && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(s.sdp);
            await flushIce();
          }
        } else if (s.type === 'ice') {
          const c = s.candidate as RTCIceCandidateInit;
          if (pc.remoteDescription) await pc.addIceCandidate(c).catch(() => {});
          else pendingIce.push(c);
        }
      } catch (e) {
        if (__DEV__) console.warn('[rtc] signalling error', e);
      }
    };

    const room = joinRoom(roomId, { onSignal });
    pc.onicecandidate = (e) => {
      if (e.candidate) room.signal({ type: 'ice', candidate: e.candidate.toJSON() as Record<string, unknown> });
    };
    room.signal({ type: 'hello' });

    return () => {
      closed = true;
      room.dispose();
      pc.close();
      setRemoteStream(null);
      setState('idle');
    };
  }, [roomId, initiator, mediaReady, video]);

  return { remoteStream, state, supported: rtcSupported() };
}
