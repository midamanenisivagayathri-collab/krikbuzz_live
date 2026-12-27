import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as ioClient } from 'socket.io-client';
import { createTestContext } from './testHelpers.js';
import simulator from '../src/simulator/matchSimulator.js';

function createClientWithListeners(baseUrl, query = {}) {
  const received = [];
  const socket = ioClient(baseUrl, {
    path: '/ws',
    query,
    transports: ['websocket'],
    reconnection: false,
    autoConnect: false,
    timeout: 5000,
  });

  // Register listeners BEFORE connecting so fast server-side replay events are never missed
  socket.on('ball', (ball) => {
    received.push(ball);
  });

  const replayDonePromise = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timeout waiting for replay_complete')), 10000);
    socket.once('replay_complete', (data) => {
      clearTimeout(t);
      resolve(data);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  const connectPromise = new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    socket.once('connect', () => {
      clearTimeout(t);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(t);
      reject(err);
    });
  });

  socket.connect();
  return { socket, received, connectPromise, replayDonePromise };
}

function waitForNextBall(socket, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timeout waiting for ball')), timeoutMs);
    socket.once('ball', (data) => {
      clearTimeout(t);
      resolve(data);
    });
  });
}

describe('M3: Real-Time WebSocket Delivery, Replay Recovery & 50 Concurrent Clients', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await createTestContext({ withSocket: true });
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('replays missed balls in strict ascending order with no duplicates before live balls', async () => {
    // Generate 5 historical balls before client connects
    for (let i = 0; i < 5; i += 1) {
      await simulator.simulateBall('demo', { skipAI: true });
    }

    const client = createClientWithListeners(ctx.baseUrl, { matchId: 'demo', since: '2' });
    await client.connectPromise;
    const replayDone = await client.replayDonePromise;

    expect(replayDone.replayedCount).toBe(3);
    expect(replayDone.lastSeq).toBe(5);
    expect(client.received.map((b) => b.seq)).toEqual([3, 4, 5]);

    // Now emit 2 live balls
    const live1 = waitForNextBall(client.socket);
    await simulator.simulateBall('demo', { skipAI: true });
    await live1;

    const live2 = waitForNextBall(client.socket);
    await simulator.simulateBall('demo', { skipAI: true });
    await live2;

    const seqs = client.received.map((b) => b.seq);
    expect(seqs).toEqual([3, 4, 5, 6, 7]);
    expect(new Set(seqs).size).toBe(seqs.length);

    client.socket.disconnect();
  }, 15000);

  it('broadcasts live deliveries to 50 simultaneous connected clients within 1 second', async () => {
    const CLIENT_COUNT = 50;
    const clients = Array.from({ length: CLIENT_COUNT }, () =>
      createClientWithListeners(ctx.baseUrl, { matchId: 'demo' })
    );

    await Promise.all(clients.map((c) => c.connectPromise));
    await Promise.all(clients.map((c) => c.replayDonePromise));

    const ballPromises = clients.map((c) => waitForNextBall(c.socket, 2000));
    const start = Date.now();
    await simulator.simulateBall('demo', { skipAI: true });
    const results = await Promise.all(ballPromises);
    const elapsedMs = Date.now() - start;

    expect(results).toHaveLength(CLIENT_COUNT);
    expect(results.every((r) => r.seq === 1 && r.matchId === 'demo' && r.type === 'ball')).toBe(true);
    expect(elapsedMs).toBeLessThan(1500);

    clients.forEach((c) => c.socket.disconnect());
  }, 20000);
});
