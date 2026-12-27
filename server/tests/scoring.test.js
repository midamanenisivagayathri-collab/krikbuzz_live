import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestContext } from './testHelpers.js';
import simulator from '../src/simulator/matchSimulator.js';
import { calculateMatchScoreboard, formatOvers, calculateRunRate } from '../src/services/scoreService.js';

describe('M2: Cricket Simulator & Authoritative Score Calculation', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('handles legal, wide, no-ball, bye, wicket, overs notation, and CRR accurately', async () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);

    // Simulate a precise mixed sequence
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 4, extras: 0, extraType: null, wickets: 0, isLegal: true } }); // 0.1 -> 4/0
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 0, extras: 1, extraType: 'WD', wickets: 0, isLegal: false } }); // still 0.1 -> 5/0
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 2, extras: 1, extraType: 'NB', wickets: 0, isLegal: false } }); // still 0.1 -> 8/0
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 6, extras: 0, extraType: null, wickets: 0, isLegal: true } }); // 0.2 -> 14/0
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 0, extras: 0, extraType: null, wickets: 1, isLegal: true } }); // 0.3 -> 14/1
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 0, extras: 1, extraType: 'B', wickets: 0, isLegal: true } }); // 0.4 -> 15/1

    const balls = await ctx.db.getAllBalls('demo');
    expect(balls).toHaveLength(6);
    expect(balls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5, 6]);

    const match = await ctx.db.getMatchById('demo');
    const sb = calculateMatchScoreboard(match, balls);

    // 4 + 1(WD) + 2+1(NB) + 6 + 0(W) + 1(B) = 15 runs, 1 wicket, 4 legal balls = 0.4 overs
    expect(sb.runs).toBe(15);
    expect(sb.wickets).toBe(1);
    expect(sb.legalBalls).toBe(4);
    expect(sb.overs).toBe('0.4');
    expect(sb.extras).toBe(3);
    expect(sb.extrasBreakdown).toEqual({ WD: 1, NB: 1, B: 1, LB: 0 });
    expect(sb.runRate).toBe(22.5); // 15 / (4/6) = 22.5
  });

  it('GET /api/matches includes demo and GET /api/matches/demo/balls?since returns ascending balls > since', async () => {
    for (let i = 0; i < 8; i += 1) {
      await simulator.simulateBall('demo', { skipAI: true });
    }

    const matchesRes = await request(ctx.app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m) => m.id === 'demo')).toBe(true);

    const ballsRes = await request(ctx.app).get('/api/matches/demo/balls?since=5');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b) => b.seq)).toEqual([6, 7, 8]);
  });
});
