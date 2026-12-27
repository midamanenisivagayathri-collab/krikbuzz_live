const { PrismaClient } = require('@prisma/client');

function isUniqueViolation(err) {
  return err?.code === 'P2002';
}

function serialize(obj) {
  if (!obj) return obj;
  const copy = { ...obj };
  for (const key of ['createdAt', 'updatedAt', 'scoredAt']) {
    if (copy[key] instanceof Date) {
      copy[key] = copy[key].toISOString();
    }
  }
  return copy;
}

class PrismaRepository {
  constructor(databaseUrl) {
    this.databaseUrl = databaseUrl;
    this.engine = 'prisma-postgresql';
    this.prisma = new PrismaClient({
      datasources: databaseUrl ? { db: { url: databaseUrl } } : undefined,
      log: ['error'],
    });
  }

  async init() {
    await this.prisma.$connect();
    await this.prisma.$queryRaw`SELECT 1`;
  }

  async close() {
    await this.prisma.$disconnect();
  }

  // ---- Users ----
  async createUser({ name, email, passwordHash, role = 'fan' }) {
    try {
      const user = await this.prisma.user.create({
        data: { name, email: email.toLowerCase(), passwordHash, role },
      });
      return serialize(user);
    } catch (err) {
      if (isUniqueViolation(err)) {
        const dup = new Error('UNIQUE_EMAIL');
        dup.code = 'UNIQUE_VIOLATION';
        throw dup;
      }
      throw err;
    }
  }

  async findUserByEmail(email) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    return serialize(user);
  }

  async findUserById(id) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    return serialize(user);
  }

  async upsertAdminUser({ name, email, passwordHash }) {
    const user = await this.prisma.user.upsert({
      where: { email: email.toLowerCase() },
      update: { role: 'admin', name },
      create: { name, email: email.toLowerCase(), passwordHash, role: 'admin' },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    return serialize(user);
  }

  // ---- Matches ----
  async upsertMatch({ id, name, status = 'live', currentInnings = 1, battingTeam, bowlingTeam, totalOvers = 20, edition = 1 }) {
    const match = await this.prisma.match.upsert({
      where: { id },
      update: {},
      create: { id, name, status, currentInnings, battingTeam, bowlingTeam, totalOvers, edition },
    });
    return serialize(match);
  }

  async getMatches() {
    const matches = await this.prisma.match.findMany({ orderBy: { createdAt: 'asc' } });
    return matches.map(serialize);
  }

  async getMatchById(id) {
    const match = await this.prisma.match.findUnique({ where: { id } });
    return serialize(match);
  }

  async updateMatch(id, fields) {
    const match = await this.prisma.match.update({ where: { id }, data: fields });
    return serialize(match);
  }

  // ---- Balls ----
  async getLastBall(matchId) {
    const ball = await this.prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: 'desc' },
    });
    return serialize(ball);
  }

  async getNextSeq(matchId) {
    const agg = await this.prisma.ball.aggregate({
      where: { matchId },
      _max: { seq: true },
    });
    return (agg._max.seq || 0) + 1;
  }

  async createBall(data) {
    try {
      const ball = await this.prisma.ball.create({
        data: {
          matchId: data.matchId,
          seq: data.seq,
          innings: data.innings,
          overNumber: data.overNumber,
          ballNumber: data.ballNumber,
          runs: data.runs ?? 0,
          extras: data.extras ?? 0,
          extraType: data.extraType ?? null,
          wickets: data.wickets ?? 0,
          isLegal: data.isLegal !== false,
          batter: data.batter,
          nonStriker: data.nonStriker || '',
          bowler: data.bowler,
          commentary: data.commentary || '',
          commentarySource: data.commentarySource || 'fallback',
        },
      });
      return serialize(ball);
    } catch (err) {
      if (isUniqueViolation(err)) {
        const dup = new Error('UNIQUE_BALL_SEQ');
        dup.code = 'UNIQUE_VIOLATION';
        throw dup;
      }
      throw err;
    }
  }

  async getBallsSince(matchId, since = 0, limit = 1000) {
    const balls = await this.prisma.ball.findMany({
      where: { matchId, seq: { gt: Number(since) || 0 } },
      orderBy: { seq: 'asc' },
      take: Math.min(Math.max(Number(limit) || 1000, 1), 5000),
    });
    return balls.map(serialize);
  }

  async getAllBalls(matchId) {
    const balls = await this.prisma.ball.findMany({
      where: { matchId },
      orderBy: { seq: 'asc' },
    });
    return balls.map(serialize);
  }

  async getBallsForInnings(matchId, innings) {
    const balls = await this.prisma.ball.findMany({
      where: { matchId, innings: Number(innings) },
      orderBy: { seq: 'asc' },
    });
    return balls.map(serialize);
  }

  async getBallsForOver(matchId, innings, overNumber) {
    const balls = await this.prisma.ball.findMany({
      where: { matchId, innings: Number(innings), overNumber: Number(overNumber) },
      orderBy: { seq: 'asc' },
    });
    return balls.map(serialize);
  }

  async updateBallCommentary(ballId, commentary, source = 'ai') {
    const ball = await this.prisma.ball.update({
      where: { id: ballId },
      data: { commentary, commentarySource: source },
    });
    return serialize(ball);
  }

  async deleteMatchBalls(matchId) {
    await this.prisma.ball.deleteMany({ where: { matchId } });
  }

  async resetMatchData(matchId, nextMatchState) {
    const [, match] = await this.prisma.$transaction([
      this.prisma.ball.deleteMany({ where: { matchId } }),
      this.prisma.match.update({
        where: { id: matchId },
        data: {
          status: nextMatchState.status || 'live',
          currentInnings: nextMatchState.currentInnings || 1,
          battingTeam: nextMatchState.battingTeam,
          bowlingTeam: nextMatchState.bowlingTeam,
          edition: { increment: 1 },
        },
      }),
    ]);
    return serialize(match);
  }

  // ---- Predictions ----
  async createPrediction({ userId, matchId, innings, over, bucket }) {
    try {
      const pred = await this.prisma.prediction.create({
        data: { userId, matchId, innings, over, bucket },
      });
      return serialize(pred);
    } catch (err) {
      if (isUniqueViolation(err)) {
        const dup = new Error('DUPLICATE_PREDICTION');
        dup.code = 'UNIQUE_VIOLATION';
        throw dup;
      }
      throw err;
    }
  }

  async findPrediction(userId, matchId, innings, over) {
    const pred = await this.prisma.prediction.findUnique({
      where: {
        userId_matchId_innings_over: {
          userId,
          matchId,
          innings: Number(innings),
          over: Number(over),
        },
      },
    });
    return serialize(pred);
  }

  async getUserPredictions(userId, matchId) {
    const preds = await this.prisma.prediction.findMany({
      where: { userId, matchId },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }, { createdAt: 'desc' }],
    });
    return preds.map(serialize);
  }

  async scoreOverPredictions(matchId, innings, over, actualRuns, computePoints) {
    return this.prisma.$transaction(async (tx) => {
      const pending = await tx.prediction.findMany({
        where: { matchId, innings: Number(innings), over: Number(over), scoredAt: null },
      });
      const updated = [];
      for (const pred of pending) {
        const points = computePoints(pred.bucket, actualRuns);
        const res = await tx.prediction.updateMany({
          where: { id: pred.id, scoredAt: null },
          data: { points, actualRuns, scoredAt: new Date() },
        });
        if (res.count === 1) {
          const fresh = await tx.prediction.findUnique({ where: { id: pred.id } });
          if (fresh) updated.push(serialize(fresh));
        }
      }
      return updated;
    });
  }

  async getLeaderboard(matchId) {
    const rows = await this.prisma.$queryRaw`
      SELECT
        u."id" AS "userId",
        u."name" AS "username",
        COALESCE(SUM(p."points"), 0)::int AS "totalPoints",
        COUNT(p."id") FILTER (WHERE p."points" = 10)::int AS "correctPredictions",
        COUNT(p."id") FILTER (WHERE p."scoredAt" IS NOT NULL)::int AS "totalScored",
        COUNT(p."id")::int AS "totalPredictions"
      FROM "users" u
      INNER JOIN "predictions" p ON p."userId" = u."id"
      WHERE p."matchId" = ${matchId}
      GROUP BY u."id", u."name"
      ORDER BY "totalPoints" DESC, "correctPredictions" DESC, u."name" ASC
    `;
    return rows.map((r, idx) => ({
      rank: idx + 1,
      userId: r.userId,
      username: r.username,
      totalPoints: Number(r.totalPoints || 0),
      correctPredictions: Number(r.correctPredictions || 0),
      totalScored: Number(r.totalScored || 0),
      totalPredictions: Number(r.totalPredictions || 0),
    }));
  }

  // ---- Chat Messages ----
  async createChatMessage({ userId, matchId, text }) {
    const msg = await this.prisma.chatMessage.create({
      data: { userId, matchId, text },
      include: { user: { select: { id: true, name: true, role: true } } },
    });
    return serialize(msg);
  }

  async getChatMessages(matchId, limit = 50) {
    const msgs = await this.prisma.chatMessage.findMany({
      where: { matchId },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(Number(limit) || 50, 1), 200),
    });
    return msgs.reverse().map(serialize);
  }

  // ---- Innings Summaries ----
  async saveInningsSummary({ matchId, innings, edition = 1, summary, highlights, topBatters, topBowlers, totalRuns, wickets, overs, source = 'fallback' }) {
    const row = await this.prisma.inningsSummary.upsert({
      where: {
        matchId_edition_innings: {
          matchId,
          edition: Number(edition),
          innings: Number(innings),
        },
      },
      update: { summary, highlights, topBatters, topBowlers, totalRuns, wickets, overs, source },
      create: {
        matchId,
        innings: Number(innings),
        edition: Number(edition),
        summary,
        highlights: Array.isArray(highlights) ? highlights : [],
        topBatters: topBatters || [],
        topBowlers: topBowlers || [],
        totalRuns: Number(totalRuns || 0),
        wickets: Number(wickets || 0),
        overs: String(overs || '0.0'),
        source,
      },
    });
    return serialize(row);
  }

  async getInningsSummaries(matchId) {
    const rows = await this.prisma.inningsSummary.findMany({
      where: { matchId },
      orderBy: [{ edition: 'desc' }, { innings: 'desc' }],
    });
    return rows.map(serialize);
  }
}

module.exports = PrismaRepository;
