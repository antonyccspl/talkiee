import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { presenceService } from '@/services/presence';
import { findMatch, MatchRefusedError } from '@/services/match';
import { joinRoom } from '@/services/room';
import { ChatMode, Stranger } from '@/services/types';
import { selectIsPremium, useAppStore } from '@/store/useAppStore';

export function useOnlineCount() {
  const [count, setCount] = useState(presenceService.current());
  useEffect(() => presenceService.subscribe(setCount), []);
  return count;
}

export function useBreakpoint() {
  const { width, height } = useWindowDimensions();
  return { width, height, isMobile: width < 640, isTablet: width >= 640 && width < 1024, isDesktop: width >= 1024 };
}

/** Seconds since `running` became true. Keeps the last value after it stops, so "ended" screens can show the duration. */
export function useElapsed(running: boolean) {
  const [sec, setSec] = useState(0);
  const [wasRunning, setWasRunning] = useState(running);
  // Reset during render when a new run starts (https://react.dev/learn/you-might-not-need-an-effect).
  if (running !== wasRunning) {
    setWasRunning(running);
    if (running) setSec(0);
  }
  useEffect(() => {
    if (!running) return;
    const start = Date.now();
    const t = setInterval(() => setSec(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(t);
  }, [running]);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return { sec, label: `${mm}:${ss}` };
}

export type MatchStatus = 'idle' | 'searching' | 'connected' | 'ended';

/**
 * Shared matchmaking state machine for all three modes.
 * idle -> searching -> connected -> (ended | searching via next) -> idle via stop
 */
export function useMatchSession(mode: ChatMode) {
  const [status, setStatus] = useState<MatchStatus>('idle');
  const [stranger, setStranger] = useState<Stranger | null>(null);
  const [endedBy, setEndedBy] = useState<'me' | 'stranger' | 'moderation' | null>(null);
  const searchRef = useRef<ReturnType<typeof findMatch> | null>(null);
  const connectedAt = useRef<number>(0);

  const cancelSearch = () => {
    searchRef.current?.cancel();
    searchRef.current = null;
  };

  const finishChat = () => {
    if (connectedAt.current) {
      const minutes = Math.max(1, Math.round((Date.now() - connectedAt.current) / 60000));
      useAppStore.getState().recordChat(minutes);
      connectedAt.current = 0;
    }
  };

  const search = useCallback(() => {
    cancelSearch();
    setStranger(null);
    setEndedBy(null);
    setStatus('searching');
    const run = () => {
      const s = useAppStore.getState();
      const premium = selectIsPremium(s);
      const handle = findMatch({
        mode,
        prefs: s.prefs,
        premium,
        myState: s.user?.state,
        handle: s.user?.displayName || s.guest.handle,
        blocked: s.blockedHandles,
      });
      searchRef.current = handle;
      handle.promise
        .then((str) => {
          if (searchRef.current !== handle) return;
          // Never pair with someone this user has blocked: keep searching.
          if (useAppStore.getState().blockedHandles.includes(str.handle)) return run();
          searchRef.current = null;
          connectedAt.current = Date.now();
          setStranger(str);
          setStatus('connected');
        })
        .catch((e) => {
          if (searchRef.current !== handle || !(e instanceof MatchRefusedError)) return;
          searchRef.current = null;
          setStatus('idle');
          useAppStore.getState().toast(e.message, 'error');
        });
    };
    run();
  }, [mode]);

  const next = useCallback(() => {
    finishChat();
    search();
  }, [search]);

  const stop = useCallback(() => {
    cancelSearch();
    finishChat();
    setStranger(null);
    setStatus('idle');
  }, []);

  const end = useCallback((by: 'me' | 'stranger' | 'moderation') => {
    cancelSearch();
    finishChat();
    setEndedBy(by);
    setStatus('ended');
  }, []);

  useEffect(() => () => cancelSearch(), []);

  // The router keeps chat screens alive in the background when another page is opened, so
  // unmounting alone isn't enough: leaving the page (blur) ends the search or chat too.
  useFocusEffect(useCallback(() => () => stop(), [stop]));

  // Real rooms: end the chat when the other person leaves, and say bye whenever we leave
  // (Next, Stop, End, or navigating away all move status off 'connected' and run the cleanup).
  const roomId = status === 'connected' ? stranger?.roomId : undefined;
  useEffect(() => {
    if (!roomId) return;
    const room = joinRoom(roomId, { onLeave: () => end('stranger') });
    return () => {
      room.bye();
      room.dispose();
    };
  }, [roomId, end]);

  return { status, stranger, endedBy, start: search, next, stop, end };
}
