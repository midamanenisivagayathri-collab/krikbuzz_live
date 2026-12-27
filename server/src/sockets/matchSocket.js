const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../utils/logger');
const { getDb } = require('../db');
const pubsub = require('../services/pubsubService');
const { calculateMatchScoreboard, formatBallBadge } = require('../services/scoreService');

let ioInstance = null;
let pubsubUnsubscribe = null;

// Per-socket replay synchronization state to prevent race conditions & duplicates
const clientStates = new Map();

function buildBallPayload(ball) {
  return {
    type: 'ball',
    id: ball.id,
    seq: ball.seq,
    matchId: ball.matchId,
    innings: ball.innings,
    overNumber: ball.overNumber,
    ballNumber: ball.ballNumber,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    wickets: ball.wickets,
    isLegal: ball.isLegal,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    commentary: ball.commentary,
    commentarySource: ball.commentarySource,
    badge: formatBallBadge(ball),
    createdAt: ball.createdAt,
  };
}

function sendBallIfNew(socket, state, ballEvent) {
  const seq = Number(ballEvent.seq);
  if (seq <= state.lastSentSeq) return false;
  state.lastSentSeq = seq;
  socket.emit('ball', ballEvent);
  return true;
}

async function performReplayAndSync(socket, matchId, rawSince) {
  const parsedSince = rawSince !== undefined && rawSince !== null && rawSince !== ''
    ? Math.max(0, Math.floor(Number(rawSince) || 0))
    : null;

  const state = {
    matchId,
    replaying: true,
    buffer: [],
    lastSentSeq: parsedSince !== null ? parsedSince : 0,
  };
  clientStates.set(socket.id, state);

  // Join room immediately so incoming live events are buffered during DB fetch
  const room = `match:${matchId}`;
  await socket.join(room);

  try {
    const db = getDb();
    const match = await db.getMatchById(matchId);
    if (!match) {
      socket.emit('error_event', { message: `Match "${matchId}" not found.` });
      state.replaying = false;
      state.buffer = [];
      return;
    }

    // If client explicitly provided `since`, replay all missed balls strictly in ASC order
    let replayedCount = 0;
    if (parsedSince !== null) {
      const missedBalls = await db.getBallsSince(matchId, parsedSince, 5000);
      for (const ball of missedBalls) {
        if (!socket.connected) break;
        const sent = sendBallIfNew(socket, state, buildBallPayload(ball));
        if (sent) replayedCount += 1;
      }
    } else {
      // Fresh connection without `since`: initialize lastSentSeq to latest persisted ball
      const lastBall = await db.getLastBall(matchId);
      state.lastSentSeq = lastBall ? lastBall.seq : 0;
    }

    // Flush any live balls that arrived WHILE replay was reading from the database
    if (state.buffer.length > 0) {
      state.buffer.sort((a, b) => Number(a.seq) - Number(b.seq));
      for (const liveEvent of state.buffer) {
        if (!socket.connected) break;
        sendBallIfNew(socket, state, liveEvent);
      }
      state.buffer = [];
    }

    state.replaying = false;

    if (socket.connected) {
      const allBalls = await db.getAllBalls(matchId);
      const scoreboard = calculateMatchScoreboard(match, allBalls);
      socket.emit('replay_complete', {
        matchId,
        replayedCount,
        lastSeq: state.lastSentSeq,
        scoreboard,
      });
    }
  } catch (err) {
    logger.error(`Replay error for socket ${socket.id}: ${err.message}`);
    state.replaying = false;
    state.buffer = [];
    if (socket.connected) {
      socket.emit('error_event', { message: 'Failed to synchronize match stream.' });
    }
  }
}

function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (env.CORS_ORIGIN.includes('*') || env.CORS_ORIGIN.includes(origin)) {
          return cb(null, true);
        }
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  // Subscribe once to pub/sub across all matches and route to room sockets
  pubsubUnsubscribe = pubsub.subscribeAll((event) => {
    const matchId = event.matchId;
    if (!matchId) return;
    const room = `match:${matchId}`;

    if (event.type === 'ball') {
      const roomSockets = io.sockets.adapter.rooms.get(room);
      if (!roomSockets) return;
      for (const socketId of roomSockets) {
        const socket = io.sockets.sockets.get(socketId);
        const state = clientStates.get(socketId);
        if (!socket || !state || state.matchId !== matchId) continue;

        if (state.replaying) {
          state.buffer.push(event);
        } else {
          sendBallIfNew(socket, state, event);
        }
      }
      return;
    }

    // All other real-time match events broadcast directly to the match room
    io.to(room).emit(event.type, event);
  });

  io.on('connection', async (socket) => {
    const matchId = String(socket.handshake.query?.matchId || 'demo').trim();
    const rawSince = socket.handshake.query?.since;

    logger.debug(`WS connected: ${socket.id} (match=${matchId}, since=${rawSince ?? 'live'})`);

    await performReplayAndSync(socket, matchId, rawSince);

    // Explicit client resync support after transient errors or match switching
    socket.on('sync', async (payload = {}) => {
      const nextMatchId = String(payload.matchId || matchId).trim();
      const prevState = clientStates.get(socket.id);
      if (prevState && prevState.matchId !== nextMatchId) {
        await socket.leave(`match:${prevState.matchId}`);
      }
      await performReplayAndSync(socket, nextMatchId, payload.since);
    });

    socket.on('disconnect', () => {
      clientStates.delete(socket.id);
      logger.debug(`WS disconnected: ${socket.id}`);
    });
  });

  ioInstance = io;
  return io;
}

function getIo() {
  return ioInstance;
}

async function closeSocketServer() {
  if (pubsubUnsubscribe) {
    pubsubUnsubscribe();
    pubsubUnsubscribe = null;
  }
  clientStates.clear();
  if (ioInstance) {
    await new Promise((resolve) => ioInstance.close(() => resolve()));
    ioInstance = null;
  }
}

module.exports = {
  attachSocketServer,
  getIo,
  closeSocketServer,
};
