import { useState, useEffect, useRef, useCallback } from 'react';
import api, { extractErrorMessage } from '../services/api';
import { createMatchSocket } from '../services/socket';

export function useMatchStream(matchId = 'demo') {
  const [scoreboard, setScoreboard] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [connectionState, setConnectionState] = useState('connecting'); // connecting | connected | reconnecting | offline
  const [replayedInfo, setReplayedInfo] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastSeq, setLastSeq] = useState(0);

  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set());
  const socketRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);

  const addBall = useCallback((ball) => {
    const seq = Number(ball.seq);
    if (!Number.isFinite(seq)) return;
    if (seenSeqsRef.current.has(seq)) return;
    seenSeqsRef.current.add(seq);
    if (seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
      setLastSeq(seq);
    }
    setBalls((prev) => {
      const next = [...prev, ball];
      next.sort((a, b) => Number(a.seq) - Number(b.seq));
      return next.slice(-120);
    });
    if (ball.scoreboard) {
      setScoreboard(ball.scoreboard);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matchRes, lbRes, chatRes] = await Promise.all([
        api.get(`/matches/${matchId}`),
        api.get(`/matches/${matchId}/leaderboard`),
        api.get(`/matches/${matchId}/chat?limit=50`),
      ]);

      const { scoreboard: sb, recentBalls = [], summaries: summs = [] } = matchRes.data;
      setScoreboard(sb);
      setSummaries(summs);
      setLeaderboard(lbRes.data.leaderboard || []);
      setChatMessages(chatRes.data.messages || []);

      seenSeqsRef.current = new Set(recentBalls.map((b) => Number(b.seq)));
      const maxSeq = recentBalls.length > 0 ? Math.max(...recentBalls.map((b) => Number(b.seq))) : (sb?.lastSeq || 0);
      lastSeqRef.current = maxSeq;
      setLastSeq(maxSeq);
      setBalls(recentBalls);
      return maxSeq;
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load match data.'));
      return 0;
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    let cancelled = false;
    hasConnectedOnceRef.current = false;

    async function bootstrap() {
      const initialSeq = await loadInitialData();
      if (cancelled) return;

      const socket = createMatchSocket({ matchId, since: initialSeq });
      socketRef.current = socket;

      socket.on('connect', () => {
        if (cancelled) return;
        setConnectionState('connected');
        // On automatic reconnect, explicitly request replay of any missed deliveries since lastSeq
        if (hasConnectedOnceRef.current) {
          socket.emit('sync', { matchId, since: lastSeqRef.current });
        }
        hasConnectedOnceRef.current = true;
      });

      socket.on('disconnect', () => {
        if (cancelled) return;
        setConnectionState('reconnecting');
      });

      socket.io.on('reconnect_attempt', () => {
        if (cancelled) return;
        setConnectionState('reconnecting');
      });

      socket.on('connect_error', () => {
        if (cancelled) return;
        setConnectionState('reconnecting');
      });

      socket.on('replay_complete', (info) => {
        if (cancelled) return;
        if (info?.scoreboard) setScoreboard(info.scoreboard);
        if (typeof info?.lastSeq === 'number' && info.lastSeq > lastSeqRef.current) {
          lastSeqRef.current = info.lastSeq;
          setLastSeq(info.lastSeq);
        }
        if (info?.replayedCount > 0) {
          setReplayedInfo(`Recovered ${info.replayedCount} missed deliver${info.replayedCount === 1 ? 'y' : 'ies'} in sequence.`);
          setTimeout(() => setReplayedInfo(null), 5000);
        }
      });

      socket.on('ball', (ballEvent) => {
        if (cancelled) return;
        addBall(ballEvent);
      });

      socket.on('commentary_update', (update) => {
        if (cancelled) return;
        setBalls((prev) =>
          prev.map((b) =>
            Number(b.seq) === Number(update.seq)
              ? { ...b, commentary: update.commentary, commentarySource: update.commentarySource || 'ai' }
              : b
          )
        );
      });

      socket.on('leaderboard_update', (event) => {
        if (cancelled) return;
        if (Array.isArray(event.leaderboard)) {
          setLeaderboard(event.leaderboard);
        }
      });

      socket.on('prediction_scored', (event) => {
        if (cancelled) return;
        setNotice(`Over ${event.over} finished (${event.actualRuns} runs, bucket ${event.actualBucket}) — ${event.scoredCount} prediction${event.scoredCount === 1 ? '' : 's'} scored!`);
        setTimeout(() => setNotice(null), 6000);
      });

      socket.on('chat_message', (event) => {
        if (cancelled || !event.message) return;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === event.message.id)) return prev;
          return [...prev, event.message].slice(-100);
        });
      });

      socket.on('innings_summary', (event) => {
        if (cancelled || !event.summary) return;
        setSummaries((prev) => {
          const filtered = prev.filter(
            (s) => !(s.innings === event.summary.innings && s.edition === event.summary.edition)
          );
          return [event.summary, ...filtered];
        });
      });

      socket.on('match_state', (event) => {
        if (cancelled) return;
        if (event.scoreboard) setScoreboard(event.scoreboard);
        if (event.event === 'reset' || event.event === 'new_edition') {
          seenSeqsRef.current = new Set();
          lastSeqRef.current = 0;
          setLastSeq(0);
          setBalls([]);
        }
        if (event.message) {
          setNotice(event.message);
          setTimeout(() => setNotice(null), 7000);
        }
      });

      socket.connect();
    }

    bootstrap();

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [matchId, loadInitialData, addBall]);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await api.get(`/matches/${matchId}/leaderboard`);
      setLeaderboard(res.data.leaderboard || []);
    } catch {
      // ignore transient error
    }
  }, [matchId]);

  return {
    scoreboard,
    balls,
    leaderboard,
    chatMessages,
    summaries,
    connectionState,
    replayedInfo,
    notice,
    loading,
    error,
    lastSeq,
    refreshLeaderboard,
    reload: loadInitialData,
  };
}
