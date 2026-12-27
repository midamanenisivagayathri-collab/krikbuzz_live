import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestContext } from './testHelpers.js';

describe('M5: Fan Chat, Rate Limiting (429) & Moderation (422)', () => {
  let ctx;
  let token;

  beforeEach(async () => {
    ctx = await createTestContext();
    const res = await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name: 'Chat Fan', email: 'chatfan@test.com', password: 'password123' });
    token = res.body.token;
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('persists clean fan chat messages and returns them in history', async () => {
    const post = await request(ctx.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'What a fantastic six!' });

    expect(post.status).toBe(201);
    expect(post.body.message.text).toBe('What a fantastic six!');
    expect(post.body.message.user.name).toBe('Chat Fan');

    const hist = await request(ctx.app).get('/api/matches/demo/chat');
    expect(hist.status).toBe(200);
    expect(hist.body.messages).toHaveLength(1);
  });

  it('blocks abusive messages with HTTP 422 and never persists them', async () => {
    const blocked = await request(ctx.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'You are a fucking idiot loser!' });

    expect(blocked.status).toBe(422);

    const hist = await request(ctx.app).get('/api/matches/demo/chat');
    expect(hist.body.messages).toHaveLength(0);
  });

  it('enforces max 5 messages per user per 10 seconds with HTTP 429', async () => {
    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(ctx.app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great shot number ${i}!` });
      expect(ok.status).toBe(201);
    }

    const throttled = await request(ctx.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Message 6 should hit rate limit!' });

    expect(throttled.status).toBe(429);
  });
});
