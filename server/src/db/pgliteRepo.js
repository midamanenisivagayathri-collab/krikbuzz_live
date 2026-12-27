const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');

function genId() {
  return crypto.randomBytes(12).toString('hex');
}

function isUniqueViolation(err) {
  return err?.code === '23505' || /duplicate key value/i.test(err?.message || '');
}

function normalizeRowDates(row, dateFields = ['createdAt', 'updatedAt', 'scoredAt']) {
  if (!row) return row;
  const copy = { ...row };
  for (const field of dateFields) {
    if (copy[field] instanceof Date) {
      copy[field] = copy[field].toISOString();
    } else if (copy[field] && typeof copy[field] === 'string') {
      const d = new Date(copy[field]);
      if (!Number.isNaN(d.getTime())) copy[field] = d.toISOString();
    }
  }
  return copy;
}

class PGliteRepository {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.engine = 'pglite-postgresql';
    this.db = null;
    this._txChain = Promise.resolve();
  }

  async init() {
    if (this.dataDir === 'memory://') {
      this.db = new PGlite();
    } else {
      fs.mkdirSync(path.dirname(this.dataDir), { recursive: true });
      this.db = new PGlite(this.dataDir);
    }
    await this.db.waitReady;

    const migrationPath = path.resolve(
      __dirname,
      '../../prisma/migrations/20261227000000_init/migration.sql'
    );
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');
    await this.db.exec(migrationSql);
  }

  async close() {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }

  async _query(sql, params = []) {
    return this.db.query(sql, params);
  }

  // Serializes explicit multi-statement transactions cleanly on the single WASM connection
  async _withTx(fn) {
    const run = async () => {
      await this.db.exec('BEGIN');
      try {
        const result = await fn();
        await this.db.exec('COMMIT');
        return result;
      } catch (err) {
        await this.db.exec('ROLLBACK');
        throw err;
      }
    };
    const next = this._txChain.then(run, run);
    this._txChain = next.catch(() => {});
    return next;
  }

  // ---- Users ----
  async createUser({ name, email, passwordHash, role = 'fan' }) {
    const id = genId();
    try {
      const res = await this._query(
        `INSERT INTO "users" ("id", "name", "email", "passwordHash", "role")
         VALUES ($1, $2, $3, $4, $5)
         RETURNING "id", "name", "email", "passwordHash", "role", "createdAt"`,
        [id, name, email.toLowerCase(), passwordHash, role]
      );
      return normalizeRowDates(res.rows[0]);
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
    const res = await this._query(
      `SELECT "id", "name", "email", "passwordHash", "role", "createdAt"
       FROM "users" WHERE LOWER("email") = LOWER($1) LIMIT 1`,
      [email]
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async findUserById(id) {
    const res = await this._query(
      `SELECT "id", "name", "email", "role", "createdAt"
       FROM "users" WHERE "id" = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async upsertAdminUser({ name, email, passwordHash }) {
    const existing = await this.findUserByEmail(email);
    if (existing) {
      const res = await this._query(
        `UPDATE "users" SET "role" = 'admin', "name" = $2 WHERE "id" = $1
         RETURNING "id", "name", "email", "role", "createdAt"`,
        [existing.id, name]
      );
      return normalizeRowDates(res.rows[0]);
    }
    const created = await this.createUser({ name, email, passwordHash, role: 'admin' });
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      createdAt: created.createdAt,
    };
  }

  // ---- Matches ----
  async upsertMatch({ id, name, status = 'live', currentInnings = 1, battingTeam, bowlingTeam, totalOvers = 20, edition = 1 }) {
    const res = await this._query(
      `INSERT INTO "matches" ("id", "name", "status", "currentInnings", "battingTeam", "bowlingTeam", "totalOvers", "edition")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT ("id") DO UPDATE SET "updatedAt" = CURRENT_TIMESTAMP
       RETURNING *`,
      [id, name, status, currentInnings, battingTeam, bowlingTeam, totalOvers, edition]
    );
    return normalizeRowDates(res.rows[0]);
  }

  async getMatches() {
    const res = await this._query(`SELECT * FROM "matches" ORDER BY "createdAt" ASC`);
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async getMatchById(id) {
    const res = await this._query(`SELECT * FROM "matches" WHERE "id" = $1 LIMIT 1`, [id]);
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async updateMatch(id, fields) {
    const allowed = ['name', 'status', 'currentInnings', 'battingTeam', 'bowlingTeam', 'totalOvers', 'edition'];
    const entries = Object.entries(fields).filter(([k, v]) => allowed.includes(k) && v !== undefined);
    if (entries.length === 0) return this.getMatchById(id);

    const sets = entries.map(([k], i) => `"${k}" = $${i + 2}`);
    sets.push(`"updatedAt" = CURRENT_TIMESTAMP`);
    const values = [id, ...entries.map(([, v]) => v)];

    const res = await this._query(
      `UPDATE "matches" SET ${sets.join(', ')} WHERE "id" = $1 RETURNING *`,
      values
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  // ---- Balls ----
  async getLastBall(matchId) {
    const res = await this._query(
      `SELECT * FROM "balls" WHERE "matchId" = $1 ORDER BY "seq" DESC LIMIT 1`,
      [matchId]
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async getNextSeq(matchId) {
    const res = await this._query(
      `SELECT COALESCE(MAX("seq"), 0) AS "maxSeq" FROM "balls" WHERE "matchId" = $1`,
      [matchId]
    );
    return Number(res.rows[0]?.maxSeq || 0) + 1;
  }

  async createBall(data) {
    const id = data.id || genId();
    try {
      const res = await this._query(
        `INSERT INTO "balls" (
           "id", "matchId", "seq", "innings", "overNumber", "ballNumber",
           "runs", "extras", "extraType", "wickets", "isLegal",
           "batter", "nonStriker", "bowler", "commentary", "commentarySource"
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING *`,
        [
          id,
          data.matchId,
          data.seq,
          data.innings,
          data.overNumber,
          data.ballNumber,
          data.runs ?? 0,
          data.extras ?? 0,
          data.extraType ?? null,
          data.wickets ?? 0,
          data.isLegal !== false,
          data.batter,
          data.nonStriker || '',
          data.bowler,
          data.commentary || '',
          data.commentarySource || 'fallback',
        ]
      );
      return normalizeRowDates(res.rows[0]);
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
    const res = await this._query(
      `SELECT * FROM "balls"
       WHERE "matchId" = $1 AND "seq" > $2
       ORDER BY "seq" ASC
       LIMIT $3`,
      [matchId, Number(since) || 0, Math.min(Math.max(Number(limit) || 1000, 1), 5000)]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async getAllBalls(matchId) {
    const res = await this._query(
      `SELECT * FROM "balls" WHERE "matchId" = $1 ORDER BY "seq" ASC`,
      [matchId]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async getBallsForInnings(matchId, innings) {
    const res = await this._query(
      `SELECT * FROM "balls" WHERE "matchId" = $1 AND "innings" = $2 ORDER BY "seq" ASC`,
      [matchId, Number(innings)]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async getBallsForOver(matchId, innings, overNumber) {
    const res = await this._query(
      `SELECT * FROM "balls"
       WHERE "matchId" = $1 AND "innings" = $2 AND "overNumber" = $3
       ORDER BY "seq" ASC`,
      [matchId, Number(innings), Number(overNumber)]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async updateBallCommentary(ballId, commentary, source = 'ai') {
    const res = await this._query(
      `UPDATE "balls" SET "commentary" = $2, "commentarySource" = $3
       WHERE "id" = $1 RETURNING *`,
      [ballId, commentary, source]
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async deleteMatchBalls(matchId) {
    await this._query(`DELETE FROM "balls" WHERE "matchId" = $1`, [matchId]);
  }

  async resetMatchData(matchId, nextMatchState) {
    return this._withTx(async () => {
      await this._query(`DELETE FROM "balls" WHERE "matchId" = $1`, [matchId]);
      const res = await this._query(
        `UPDATE "matches"
         SET "status" = $2, "currentInnings" = $3, "battingTeam" = $4,
             "bowlingTeam" = $5, "edition" = "edition" + 1, "updatedAt" = CURRENT_TIMESTAMP
         WHERE "id" = $1
         RETURNING *`,
        [
          matchId,
          nextMatchState.status || 'live',
          nextMatchState.currentInnings || 1,
          nextMatchState.battingTeam,
          nextMatchState.bowlingTeam,
        ]
      );
      return normalizeRowDates(res.rows[0]);
    });
  }

  // ---- Predictions ----
  async createPrediction({ userId, matchId, innings, over, bucket }) {
    const id = genId();
    try {
      const res = await this._query(
        `INSERT INTO "predictions" ("id", "userId", "matchId", "innings", "over", "bucket")
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, userId, matchId, innings, over, bucket]
      );
      return normalizeRowDates(res.rows[0]);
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
    const res = await this._query(
      `SELECT * FROM "predictions"
       WHERE "userId" = $1 AND "matchId" = $2 AND "innings" = $3 AND "over" = $4
       LIMIT 1`,
      [userId, matchId, Number(innings), Number(over)]
    );
    return res.rows[0] ? normalizeRowDates(res.rows[0]) : null;
  }

  async getUserPredictions(userId, matchId) {
    const res = await this._query(
      `SELECT * FROM "predictions"
       WHERE "userId" = $1 AND "matchId" = $2
       ORDER BY "innings" DESC, "over" DESC, "createdAt" DESC`,
      [userId, matchId]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }

  async scoreOverPredictions(matchId, innings, over, actualRuns, computePoints) {
    return this._withTx(async () => {
      const res = await this._query(
        `SELECT * FROM "predictions"
         WHERE "matchId" = $1 AND "innings" = $2 AND "over" = $3 AND "scoredAt" IS NULL
         FOR UPDATE`,
        [matchId, Number(innings), Number(over)]
      );
      const updated = [];
      for (const pred of res.rows) {
        const points = computePoints(pred.bucket, actualRuns);
        const upd = await this._query(
          `UPDATE "predictions"
           SET "points" = $2, "actualRuns" = $3, "scoredAt" = CURRENT_TIMESTAMP
           WHERE "id" = $1 AND "scoredAt" IS NULL
           RETURNING *`,
          [pred.id, points, actualRuns]
        );
        if (upd.rows[0]) updated.push(normalizeRowDates(upd.rows[0]));
      }
      return updated;
    });
  }

  async getLeaderboard(matchId) {
    const res = await this._query(
      `SELECT
         u."id" AS "userId",
         u."name" AS "username",
         COALESCE(SUM(p."points"), 0)::int AS "totalPoints",
         COUNT(p."id") FILTER (WHERE p."points" = 10)::int AS "correctPredictions",
         COUNT(p."id") FILTER (WHERE p."scoredAt" IS NOT NULL)::int AS "totalScored",
         COUNT(p."id")::int AS "totalPredictions"
       FROM "users" u
       INNER JOIN "predictions" p ON p."userId" = u."id"
       WHERE p."matchId" = $1
       GROUP BY u."id", u."name"
       ORDER BY "totalPoints" DESC, "correctPredictions" DESC, u."name" ASC`,
      [matchId]
    );
    return res.rows.map((r, idx) => ({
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
    const id = genId();
    const res = await this._query(
      `INSERT INTO "chat_messages" ("id", "userId", "matchId", "text")
       VALUES ($1, $2, $3, $4)
       RETURNING "id", "userId", "matchId", "text", "createdAt"`,
      [id, userId, matchId, text]
    );
    const row = normalizeRowDates(res.rows[0]);
    const user = await this.findUserById(userId);
    return {
      ...row,
      user: user ? { id: user.id, name: user.name, role: user.role } : { id: userId, name: 'Fan', role: 'fan' },
    };
  }

  async getChatMessages(matchId, limit = 50) {
    const res = await this._query(
      `SELECT
         c."id", c."userId", c."matchId", c."text", c."createdAt",
         u."name" AS "userName", u."role" AS "userRole"
       FROM "chat_messages" c
       INNER JOIN "users" u ON u."id" = c."userId"
       WHERE c."matchId" = $1
       ORDER BY c."createdAt" DESC
       LIMIT $2`,
      [matchId, Math.min(Math.max(Number(limit) || 50, 1), 200)]
    );
    return res.rows
      .reverse()
      .map((r) => {
        const norm = normalizeRowDates(r);
        return {
          id: norm.id,
          userId: norm.userId,
          matchId: norm.matchId,
          text: norm.text,
          createdAt: norm.createdAt,
          user: { id: norm.userId, name: norm.userName, role: norm.userRole },
        };
      });
  }

  // ---- Innings Summaries ----
  async saveInningsSummary({ matchId, innings, edition = 1, summary, highlights, topBatters, topBowlers, totalRuns, wickets, overs, source = 'fallback' }) {
    const id = genId();
    const res = await this._query(
      `INSERT INTO "innings_summaries" (
         "id", "matchId", "innings", "edition", "summary", "highlights",
         "topBatters", "topBowlers", "totalRuns", "wickets", "overs", "source"
       )
       VALUES ($1,$2,$3,$4,$5,$6::text[],$7::jsonb,$8::jsonb,$9,$10,$11,$12)
       ON CONFLICT ("matchId", "edition", "innings")
       DO UPDATE SET
         "summary" = EXCLUDED."summary",
         "highlights" = EXCLUDED."highlights",
         "topBatters" = EXCLUDED."topBatters",
         "topBowlers" = EXCLUDED."topBowlers",
         "totalRuns" = EXCLUDED."totalRuns",
         "wickets" = EXCLUDED."wickets",
         "overs" = EXCLUDED."overs",
         "source" = EXCLUDED."source"
       RETURNING *`,
      [
        id,
        matchId,
        Number(innings),
        Number(edition),
        summary,
        Array.isArray(highlights) ? highlights : [],
        JSON.stringify(topBatters || []),
        JSON.stringify(topBowlers || []),
        Number(totalRuns || 0),
        Number(wickets || 0),
        String(overs || '0.0'),
        source,
      ]
    );
    return normalizeRowDates(res.rows[0]);
  }

  async getInningsSummaries(matchId) {
    const res = await this._query(
      `SELECT * FROM "innings_summaries"
       WHERE "matchId" = $1
       ORDER BY "edition" DESC, "innings" DESC`,
      [matchId]
    );
    return res.rows.map((r) => normalizeRowDates(r));
  }
}

module.exports = PGliteRepository;
