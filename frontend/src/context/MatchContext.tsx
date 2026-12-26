import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  extractErrorMessage,
  fetchChatHistory,
  fetchLeaderboard,
  fetchMatchDetail,
  fetchMatches,
} from '../services/api';
import { buildMatchWebSocketUrl } from '../services/ws';
import { playCricketEventSound } from '../utils/soundFx';
import type {
  BallEvent,
  ChatMessageItem,
  LeaderboardRow,
  MatchDetailResponse,
  MatchSummary,
} from '../types/cricket';

export type WsConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface BallFlashEvent {
  key: number;
  kind: 'four' | 'six' | 'wicket';
  ball: BallEvent;
}

interface MatchContextValue {
  matchId: string;
  allMatches: MatchSummary[];
  detail: MatchDetailResponse | null;
  balls: BallEvent[];
  leaderboard: LeaderboardRow[];
  chatMessages: ChatMessageItem[];
  wsState: WsConnectionState;
  lastSeq: number;
  loading: boolean;
  error: string | null;
  isOfflineCache: boolean;
  wicketAlertsEnabled: boolean;
  soundEnabled: boolean;
  wicketBanner: BallEvent | null;
  latestEventFlash: BallFlashEvent | null;
  toggleWicketAlerts: () => Promise<void>;
  toggleSound: () => void;
  dismissWicketBanner: () => void;
  refreshMatch: () => Promise<void>;
}

const MatchContext = createContext<MatchContextValue | undefined>(undefined);

function cacheKey(matchId: string) {
  return `krikbuzz_offline_cache_${matchId}`;
}

export function MatchProvider({
  matchId = 'demo',
  children,
}: {
  matchId?: string;
  children: React.ReactNode;
}) {
  const [allMatches, setAllMatches] = useState<MatchSummary[]>([]);
  const [detail, setDetail] = useState<MatchDetailResponse | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [wsState, setWsState] = useState<WsConnectionState>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineCache, setIsOfflineCache] = useState<boolean>(false);
  const [wicketBanner, setWicketBanner] = useState<BallEvent | null>(null);
  const [latestEventFlash, setLatestEventFlash] = useState<BallFlashEvent | null>(null);
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState<boolean>(
    () => localStorage.getItem('krikbuzz_wicket_alerts') === 'true'
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    () => localStorage.getItem('krikbuzz_sound_fx') === 'true'
  );

  const lastSeqRef = useRef<number>(0);
  const lastCycleRef = useRef<number | null>(null);
  const lastInningsRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const wicketTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const alertsEnabledRef = useRef<boolean>(wicketAlertsEnabled);
  alertsEnabledRef.current = wicketAlertsEnabled;
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const saveOfflineCache = useCallback(
    (nextDetail: MatchDetailResponse) => {
      try {
        localStorage.setItem(cacheKey(matchId), JSON.stringify(nextDetail));
      } catch {
        // Ignore storage quota errors
      }
    },
    [matchId]
  );

  const refreshAllMatches = useCallback(async () => {
    try {
      const list = await fetchMatches();
      setAllMatches(list);
    } catch {
      // Keep existing match list if offline
    }
  }, []);

  const refreshMatch = useCallback(async () => {
    try {
      const [matchesList, matchRes, lbRes, chatRes] = await Promise.all([
        fetchMatches(),
        fetchMatchDetail(matchId),
        fetchLeaderboard(matchId),
        fetchChatHistory(matchId),
      ]);
      setAllMatches(matchesList);
      setDetail(matchRes);
      lastCycleRef.current = matchRes.match.current_cycle;
      lastInningsRef.current = matchRes.match.current_innings;
      setBalls(matchRes.recent_balls);
      setLeaderboard(lbRes);
      setChatMessages(chatRes);
      const maxSeq = matchRes.recent_balls.reduce(
        (acc, item) => Math.max(acc, item.seq),
        matchRes.match.latest_seq || 0
      );
      lastSeqRef.current = Math.max(lastSeqRef.current, maxSeq);
      setLastSeq(lastSeqRef.current);
      setError(null);
      setIsOfflineCache(false);
      saveOfflineCache(matchRes);
    } catch (err) {
      const cachedRaw = localStorage.getItem(cacheKey(matchId));
      if (cachedRaw) {
        try {
          const cached: MatchDetailResponse = JSON.parse(cachedRaw);
          setDetail(cached);
          setBalls(cached.recent_balls || []);
          setIsOfflineCache(true);
          setError('Offline mode: showing last cached scorecard.');
        } catch {
          setError(extractErrorMessage(err, 'Unable to load match data.'));
        }
      } else {
        setError(extractErrorMessage(err, 'Unable to load match data.'));
      }
    } finally {
      setLoading(false);
    }
  }, [matchId, saveOfflineCache]);

  const toggleWicketAlerts = useCallback(async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      localStorage.setItem('krikbuzz_wicket_alerts', 'false');
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    setWicketAlertsEnabled(true);
    localStorage.setItem('krikbuzz_wicket_alerts', 'true');
  }, [wicketAlertsEnabled]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      localStorage.setItem('krikbuzz_sound_fx', String(next));
      return next;
    });
  }, []);

  const dismissWicketBanner = useCallback(() => setWicketBanner(null), []);

  useEffect(() => {
    lastSeqRef.current = 0;
    lastCycleRef.current = null;
    lastInningsRef.current = null;
    setLastSeq(0);
    setBalls([]);
    setWicketBanner(null);
    setLatestEventFlash(null);
    setLoading(true);
    refreshMatch();
  }, [matchId, refreshMatch]);

  // Keep ticker & live match cards synced cleanly across all live matches
  useEffect(() => {
    const id = window.setInterval(() => {
      if (navigator.onLine) {
        refreshAllMatches();
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [refreshAllMatches]);

  useEffect(() => {
    let cancelled = false;
    let attempt = 0;

    function connect() {
      if (cancelled) return;
      if (!navigator.onLine) {
        setWsState('offline');
        reconnectTimerRef.current = window.setTimeout(connect, 3000);
        return;
      }

      setWsState(attempt === 0 ? 'connecting' : 'reconnecting');
      const wsUrl = buildMatchWebSocketUrl(matchId, lastSeqRef.current);
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) {
          socket.close();
          return;
        }
        attempt = 0;
        setWsState('connected');
        setIsOfflineCache(false);
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball' && msg.ball) {
            const incoming: BallEvent = msg.ball;
            const prevLatestSeq = lastSeqRef.current;
            const isLiveNewBall = prevLatestSeq > 0 && incoming.seq > prevLatestSeq;
            if (incoming.seq > lastSeqRef.current) {
              lastSeqRef.current = incoming.seq;
              setLastSeq(incoming.seq);
            }

            const cycleOrInningsChanged =
              (lastCycleRef.current !== null && lastCycleRef.current !== incoming.cycle_number) ||
              (lastInningsRef.current !== null && lastInningsRef.current !== incoming.innings_number);
            lastCycleRef.current = incoming.cycle_number;
            lastInningsRef.current = incoming.innings_number;

            setBalls((prev) => {
              if (prev.some((b) => b.seq === incoming.seq)) return prev;
              const sameCycle =
                prev.length > 0 && prev[prev.length - 1].cycle_number !== incoming.cycle_number
                  ? []
                  : prev;
              return [...sameCycle, incoming].slice(-40);
            });

            if (cycleOrInningsChanged && !incoming.is_wicket) {
              setWicketBanner(null);
            }

            // Trigger distinct broadcast animations for live 4s, 6s, and Wickets
            if (isLiveNewBall) {
              const flashKind: 'four' | 'six' | 'wicket' | null = incoming.is_wicket
                ? 'wicket'
                : incoming.runs_batter === 6
                ? 'six'
                : incoming.runs_batter === 4
                ? 'four'
                : null;

              if (flashKind) {
                setLatestEventFlash({ key: incoming.seq, kind: flashKind, ball: incoming });
                if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
                flashTimerRef.current = window.setTimeout(() => {
                  setLatestEventFlash((cur) => (cur?.key === incoming.seq ? null : cur));
                }, 2600);

                if (soundEnabledRef.current) {
                  playCricketEventSound(flashKind);
                }
              }
            }

            if (incoming.is_wicket) {
              setWicketBanner(incoming);
              if (wicketTimerRef.current) clearTimeout(wicketTimerRef.current);
              wicketTimerRef.current = window.setTimeout(() => {
                setWicketBanner(null);
              }, 12000);
              if (
                alertsEnabledRef.current &&
                typeof Notification !== 'undefined' &&
                Notification.permission === 'granted'
              ) {
                new Notification(`WICKET! ${incoming.dismissed_player_name || incoming.batter_name}`, {
                  body: `${incoming.bowler_name} strikes! Score: ${incoming.score_runs}/${incoming.score_wickets} (${incoming.score_overs})`,
                  icon: '/icon.svg',
                });
              }
            }
          } else if (msg.type === 'scoreboard' && msg.detail) {
            const fresh: MatchDetailResponse = msg.detail;
            const changed =
              (lastCycleRef.current !== null && lastCycleRef.current !== fresh.match.current_cycle) ||
              (lastInningsRef.current !== null && lastInningsRef.current !== fresh.match.current_innings);
            if (changed) {
              setWicketBanner(null);
            }
            lastCycleRef.current = fresh.match.current_cycle;
            lastInningsRef.current = fresh.match.current_innings;
            setDetail(fresh);
            setAllMatches((prev) =>
              prev.map((m) => (m.id === fresh.match.id ? fresh.match : m))
            );
            saveOfflineCache(fresh);
          } else if (msg.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === msg.seq
                  ? { ...b, commentary: msg.commentary, commentary_status: msg.status }
                  : b
              )
            );
          } else if (msg.type === 'chat' && msg.message) {
            const chatMsg: ChatMessageItem = msg.message;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === chatMsg.id)) return prev;
              return [...prev, chatMsg].slice(-80);
            });
          } else if (msg.type === 'leaderboard' && Array.isArray(msg.leaderboard)) {
            setLeaderboard(msg.leaderboard);
          } else if (msg.type === 'innings_summary') {
            fetchMatchDetail(matchId)
              .then((fresh) => {
                if (!cancelled) setDetail(fresh);
              })
              .catch(() => {});
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        attempt += 1;
        setWsState(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(5000, 700 * Math.pow(1.5, Math.min(attempt, 5)));
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket.close();
      };
    }

    connect();

    const handleOnline = () => {
      refreshMatch();
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        connect();
      }
    };
    const handleOffline = () => setWsState('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wicketTimerRef.current) clearTimeout(wicketTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [matchId, refreshMatch, saveOfflineCache]);

  return (
    <MatchContext.Provider
      value={{
        matchId,
        allMatches,
        detail,
        balls,
        leaderboard,
        chatMessages,
        wsState,
        lastSeq,
        loading,
        error,
        isOfflineCache,
        wicketAlertsEnabled,
        soundEnabled,
        wicketBanner,
        latestEventFlash,
        toggleWicketAlerts,
        toggleSound,
        dismissWicketBanner,
        refreshMatch,
      }}
    >
      {children}
    </MatchContext.Provider>
  );
}

export function useMatch(): MatchContextValue {
  const ctx = useContext(MatchContext);
  if (!ctx) {
    throw new Error('useMatch must be used inside MatchProvider');
  }
  return ctx;
}
