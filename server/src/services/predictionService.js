const { getDb } = require('../db');
const pubsub = require('./pubsubService');
const { computePredictionPoints, calculateInningsStats, getBucketForRuns } = require('./scoreService');
const { BadRequestError, ConflictError, NotFoundError } = require('../utils/errors');

const VALID_BUCKETS = ['0-5', '6-10', '11+'];

function normalizeBucket(raw) {
  const s = String(raw || '').trim().replace(/[–—]/g, '-');
  if (!VALID_BUCKETS.includes(s)) return null;
  return s;
}

/**
 * Determine whether predictions for (innings, over) are locked.
 * A prediction locks as soon as the target over starts (any ball bowled in that over
 * or the match has already moved past that innings/over).
 */
async function isPredictionLocked(matchId, innings, over) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);

  if (Number(innings) < Number(match.currentInnings)) {
    return { locked: true, reason: `Innings ${innings} has already ended.` };
  }
  if (Number(innings) === Number(match.currentInnings)) {
    const overBalls = await db.getBallsForOver(matchId, innings, over);
    if (overBalls.length > 0) {
      return { locked: true, reason: `Over ${over} has already started and predictions are locked.` };
    }
    const inningsBalls = await db.getBallsForInnings(matchId, innings);
    const stats = calculateInningsStats(inningsBalls);
    if (Number(over) < stats.currentOverNumber) {
      return { locked: true, reason: `Over ${over} has already finished.` };
    }
  }
  if (Number(over) < 1 || Number(over) > (match.totalOvers || 20)) {
    return { locked: true, reason: `Over must be between 1 and ${match.totalOvers || 20}.` };
  }
  return { locked: false, reason: null };
}

async function submitPrediction({ userId, matchId, innings, over, bucket }) {
  const normalizedBucket = normalizeBucket(bucket);
  if (!normalizedBucket) {
    throw new BadRequestError('Invalid bucket. Choose one of: "0-5", "6-10", "11+".');
  }

  const parsedInnings = Number(innings);
  const parsedOver = Number(over);
  if (!Number.isInteger(parsedInnings) || parsedInnings < 1 || parsedInnings > 2) {
    throw new BadRequestError('Innings must be 1 or 2.');
  }
  if (!Number.isInteger(parsedOver) || parsedOver < 1) {
    throw new BadRequestError('Over must be a positive integer.');
  }

  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);

  // Check if user already predicted this innings + over
  const existing = await db.findPrediction(userId, matchId, parsedInnings, parsedOver);
  if (existing) {
    throw new ConflictError(`You have already submitted a prediction for Innings ${parsedInnings}, Over ${parsedOver}.`);
  }

  // Enforce lock BEFORE the over starts
  const lock = await isPredictionLocked(matchId, parsedInnings, parsedOver);
  if (lock.locked) {
    throw new ConflictError(lock.reason || 'Predictions for this over are locked.');
  }

  try {
    const created = await db.createPrediction({
      userId,
      matchId,
      innings: parsedInnings,
      over: parsedOver,
      bucket: normalizedBucket,
    });
    return created;
  } catch (err) {
    if (err.code === 'UNIQUE_VIOLATION') {
      throw new ConflictError(`You have already submitted a prediction for Innings ${parsedInnings}, Over ${parsedOver}.`);
    }
    throw err;
  }
}

/**
 * Transaction-safe scoring invoked when an over finishes.
 * Duplicate calls will never award points more than once because scoredAt IS NULL is enforced.
 */
async function scoreCompletedOver(matchId, innings, over) {
  const db = getDb();
  const overBalls = await db.getBallsForOver(matchId, innings, over);
  if (overBalls.length === 0) return { scored: [], actualRuns: 0, actualBucket: '0-5' };

  const actualRuns = overBalls.reduce((sum, b) => sum + Number(b.runs || 0) + Number(b.extras || 0), 0);
  const actualBucket = getBucketForRuns(actualRuns);

  const scored = await db.scoreOverPredictions(
    matchId,
    innings,
    over,
    actualRuns,
    computePredictionPoints
  );

  if (scored.length > 0) {
    const leaderboard = await db.getLeaderboard(matchId);
    await pubsub.publish(matchId, {
      type: 'prediction_scored',
      matchId,
      innings: Number(innings),
      over: Number(over),
      actualRuns,
      actualBucket,
      scoredCount: scored.length,
    });
    await pubsub.publish(matchId, {
      type: 'leaderboard_update',
      matchId,
      leaderboard,
    });
  }

  return { scored, actualRuns, actualBucket };
}

async function getLeaderboard(matchId) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);
  return db.getLeaderboard(matchId);
}

async function getUserPredictions(userId, matchId) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);
  return db.getUserPredictions(userId, matchId);
}

module.exports = {
  VALID_BUCKETS,
  normalizeBucket,
  isPredictionLocked,
  submitPrediction,
  scoreCompletedOver,
  getLeaderboard,
  getUserPredictions,
};
