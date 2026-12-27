import { io } from 'socket.io-client';

const WS_BASE_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.PROD ? 'https://krikbuzz-live-wf9r.onrender.com' : undefined);

/**
 * Create a Socket.IO client targeting the required /ws endpoint.
 * Always use autoConnect: false so consumers register listeners BEFORE connecting.
 */
export function createMatchSocket({ matchId = 'demo', since = null } = {}) {
  const query = { matchId };
  if (since !== null && since !== undefined) {
    query.since = String(since);
  }

  return io(WS_BASE_URL, {
    path: '/ws',
    query,
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}
