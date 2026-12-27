import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestContext } from './testHelpers.js';

describe('M1: Health, Authentication & Authorization', () => {
  let ctx;

  beforeEach(async () => {
    ctx = await createTestContext();
  });

  afterEach(async () => {
    await ctx.cleanup();
  });

  it('GET /api/health returns exact {"status":"ok"}', async () => {
    const res = await request(ctx.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates fan, hashes password, ignores forged role, returns JWT', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/signup')
      .send({
        name: 'Test Fan',
        email: 'fan@example.com',
        password: 'securepassword',
        role: 'admin', // attempted privilege escalation must be ignored
      });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      name: 'Test Fan',
      email: 'fan@example.com',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const stored = await ctx.db.findUserByEmail('fan@example.com');
    expect(stored.passwordHash).not.toBe('securepassword');
    expect(stored.role).toBe('fan');
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name: 'Fan 1', email: 'dup@example.com', password: 'password123' });

    const dup = await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name: 'Fan 2', email: 'DUP@example.com', password: 'password456' });

    expect(dup.status).toBe(409);
  });

  it('POST /api/auth/login succeeds with valid creds and fails with wrong password', async () => {
    await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name: 'Virat Fan', email: 'virat@example.com', password: 'correctpassword' });

    const ok = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'virat@example.com', password: 'correctpassword' });

    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(ok.body.user.email).toBe('virat@example.com');
    expect(ok.body.user.passwordHash).toBeUndefined();

    const bad = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'virat@example.com', password: 'wrongpassword' });

    expect(bad.status).toBe(401);
  });

  it('blocks unauthorized access to private endpoints (401)', async () => {
    const res1 = await request(ctx.app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(res1.status).toBe(401);

    const res2 = await request(ctx.app)
      .post('/api/matches/demo/chat')
      .send({ text: 'Hello!' });
    expect(res2.status).toBe(401);

    const res3 = await request(ctx.app)
      .post('/api/matches/demo/simulate')
      .send({ action: 'step' });
    expect(res3.status).toBe(401);
  });

  it('enforces server-side admin-only RBAC for POST /api/matches/:id/simulate', async () => {
    const fanRes = await request(ctx.app)
      .post('/api/auth/signup')
      .send({ name: 'Normal Fan', email: 'normal@example.com', password: 'password123' });

    const fanTry = await request(ctx.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanRes.body.token}`)
      .send({ action: 'step' });
    expect(fanTry.status).toBe(403);

    const adminLogin = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live', password: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!' });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.role).toBe('admin');

    const adminTry = await request(ctx.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ action: 'step' });
    expect(adminTry.status).toBe(200);
    expect(adminTry.body.ball.seq).toBe(1);
  });
});
