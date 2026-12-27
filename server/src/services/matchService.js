const { getDb } = require('../db');
const { NotFoundError } = require('../utils/errors');
const { calculateMatchScoreboard } = require('./scoreService');
const { getTeamMeta } = require('../simulator/matchData');

async function listMatches() {
  const db = getDb();
  const matches = await db.getMatches();
  const enriched = await Promise.all(
    matches.map(async (m) => {
      const balls = await db.getAllBalls(m.id);
      const scoreboard = calculateMatchScoreboard(m, balls);
      return {
        ...m,
        battingTeamMeta: getTeamMeta(m.battingTeam),
        bowlingTeamMeta: getTeamMeta(m.bowlingTeam),
        scoreboard,
      };
    })
  );
  return enriched;
}

async function getMatchDetails(matchId) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found.`);
  }
  const balls = await db.getAllBalls(matchId);
  const scoreboard = calculateMatchScoreboard(match, balls);
  const summaries = await db.getInningsSummaries(matchId);
  return { match, scoreboard, recentBalls: balls.slice(-40), summaries };
}

async function getBallsSince(matchId, since = 0, limit = 1000) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found.`);
  }
  const parsedSince = Number(since);
  if (Number.isNaN(parsedSince) || parsedSince < 0) {
    return [];
  }
  return db.getBallsSince(matchId, Math.floor(parsedSince), limit);
}

async function getMatchSummaries(matchId) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);
  return db.getInningsSummaries(matchId);
}

module.exports = {
  listMatches,
  getMatchDetails,
  getBallsSince,
  getMatchSummaries,
};
