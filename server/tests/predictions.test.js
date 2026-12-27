import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestContext } from './testHelpers.js';
import simulator from '../src/simulator/matchSimulator.js';
import { computePredictionPoints } from '../src/services/scoreService.js';
import { scoreCompletedOver } from '../src/services/predictionService.js';

describe('M4: Predictions Locking, Scoring & Leaderboard', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  async function signupFan(name, email) {
    const res = await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name, email, password: 'password123' });
    return res.body;
  }

  it('computes exact (10), adjacent (3), and non-adjacent (0) points accurately', () => {
    expect(computePredictionPoints('0-5', 4)).toBe(10);
    expect(computePredictionPoints('6-10', 4)).toBe(3);
    expect(computePredictionPoints('11+', 4)).toBe(0);

    expect(computePredictionPoints('6-10', 8)).toBe(10);
    expect(computePredictionPoints('0-5', 8)).toBe(3);
    expect(computePredictionPoints('11+', 8)).toBe(3);

    expect(computePredictionPoints('11+', 15)).toBe(10);
    expect(computePredictionPoints('6-10', 15)).toBe(3);
    expect(computePredictionPoints('0-5', 15)).toBe(0);
  });

  it('enforces uniqueness, locking once over starts, transaction-safe scoring, and leaderboard order', async () => {
    const fanA = await signupFan('Alpha Fan', 'alpha@test.com');
    const fanB = await signupFan('Beta Fan', 'beta@test.com');
    const fanC = await signupFan('Gamma Fan', 'gamma@test.com');

    // Submit predictions for Innings 1, Over 1 before any ball is bowled
    const pA = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanA.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(pA.status).toBe(201);

    const pB = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanB.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(pB.status).toBe(201);

    const pC = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanC.token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(pC.status).toBe(201);

    // Duplicate prediction rejected with 409
    const dup = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanA.token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(dup.status).toBe(409);

    // Start Over 1 with 1 ball (2 runs) -> predictions for Over 1 MUST now be locked!
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 2, extras: 0, extraType: null, wickets: 0, isLegal: true } });

    const fanD = await signupFan('Late Fan', 'late@test.com');
    const lockedRes = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanD.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);

    // Finish Over 1: 2 + 1 + 1 + 4 + 0 + 0 = 8 runs (bucket "6-10")
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 1, extras: 0, extraType: null, wickets: 0, isLegal: true } });
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 1, extras: 0, extraType: null, wickets: 0, isLegal: true } });
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 4, extras: 0, extraType: null, wickets: 0, isLegal: true } });
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 0, extras: 0, extraType: null, wickets: 0, isLegal: true } });
    await simulator.simulateBall('demo', { skipAI: true, outcome: { runs: 0, extras: 0, extraType: null, wickets: 0, isLegal: true } });

    // Double-invoke scoring to verify transaction-safe idempotency
    await scoreCompletedOver('demo', 1, 1);

    const lbRes = await request(ctx.app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    const lb = lbRes.body.leaderboard;

    expect(lb).toHaveLength(3);
    // Alpha exact (10), Beta & Gamma adjacent (3 each)
    expect(lb[0]).toMatchObject({ rank: 1, username: 'Alpha Fan', totalPoints: 10, correctPredictions: 1 });
    expect(lb[1].totalPoints).toBe(3);
    expect(lb[2].totalPoints).toBe(3);
  });
});
