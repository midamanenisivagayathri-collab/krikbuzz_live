const { getDb } = require('../db');
const env = require('../config/env');
const logger = require('../utils/logger');
const pubsub = require('../services/pubsubService');
const { calculateMatchScoreboard, calculateInningsStats, formatBallBadge } = require('../services/scoreService');
const { scoreCompletedOver } = require('../services/predictionService');
const { buildFallbackCommentary, generateBallCommentary, generateInningsSummary } = require('../services/aiService');
const { DEMO_MATCH, getTeamsForMatch } = require('./matchData');

/**
 * Weighted random realistic T20 delivery generator.
 */
function rollDeliveryOutcome(forcedOutcome = null) {
  if (forcedOutcome) return forcedOutcome;

  const r = Math.random();
  if (r < 0.30) return { runs: 0, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Dot
  if (r < 0.62) return { runs: 1, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Single
  if (r < 0.74) return { runs: 2, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Double
  if (r < 0.76) return { runs: 3, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Triple
  if (r < 0.87) return { runs: 4, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Four
  if (r < 0.92) return { runs: 6, extras: 0, extraType: null, wickets: 0, isLegal: true }; // Six
  if (r < 0.955) return { runs: 0, extras: 0, extraType: null, wickets: 1, isLegal: true }; // Wicket
  if (r < 0.975) return { runs: 0, extras: 1, extraType: 'WD', wickets: 0, isLegal: false }; // Wide
  if (r < 0.988) {
    const nbRuns = Math.random() < 0.4 ? 1 : Math.random() < 0.7 ? 0 : 4;
    return { runs: nbRuns, extras: 1, extraType: 'NB', wickets: 0, isLegal: false }; // No-ball
  }
  if (r < 0.994) return { runs: 0, extras: 1, extraType: 'LB', wickets: 0, isLegal: true }; // Leg-bye
  return { runs: 0, extras: 1, extraType: 'B', wickets: 0, isLegal: true }; // Bye
}

class MatchSimulator {
  constructor() {
    this.timers = new Map();
    this.states = new Map(); // runtime crease state per matchId
    this.inFlight = new Set();
    this.intervals = new Map();
    this.aiHooksEnabled = true;
  }

  async ensureDemoMatch() {
    const db = getDb();
    const existing = await db.getMatchById(DEMO_MATCH.id);
    if (!existing) {
      return db.upsertMatch({
        id: DEMO_MATCH.id,
        name: DEMO_MATCH.name,
        status: 'live',
        currentInnings: 1,
        battingTeam: DEMO_MATCH.teamA.name,
        bowlingTeam: DEMO_MATCH.teamB.name,
        totalOvers: DEMO_MATCH.totalOvers,
        edition: 1,
      });
    }
    return existing;
  }

  async _syncCreaseState(match) {
    if (this.states.has(match.id)) return this.states.get(match.id);

    const db = getDb();
    const inningsBalls = await db.getBallsForInnings(match.id, match.currentInnings);
    const { batting, bowling } = getTeamsForMatch(match.id, match.battingTeam);

    const stats = calculateInningsStats(inningsBalls);
    const outBatters = new Set(stats.batters.filter((b) => b.out).map((b) => b.name));

    let striker = batting.batters[0];
    let nonStriker = batting.batters[1];
    let nextBatterIdx = 2;

    if (inningsBalls.length > 0) {
      const last = inningsBalls[inningsBalls.length - 1];
      striker = last.batter;
      nonStriker = last.nonStriker || batting.batters.find((b) => b !== striker && !outBatters.has(b)) || batting.batters[1];

      // Derive next unused batter index
      const usedNames = new Set(stats.batters.map((b) => b.name));
      usedNames.add(striker);
      usedNames.add(nonStriker);
      nextBatterIdx = batting.batters.findIndex((b) => !usedNames.has(b));
      if (nextBatterIdx === -1) nextBatterIdx = batting.batters.length;

      // Apply strike rotation & wicket replacement from the last ball
      const totalRunSwap = Number(last.runs || 0) + (last.extraType === 'B' || last.extraType === 'LB' ? Number(last.extras || 0) : 0);
      if (last.wickets > 0) {
        striker = batting.batters[nextBatterIdx] || striker;
        nextBatterIdx += 1;
      } else if (totalRunSwap % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }

      // Check if last ball completed the over
      const overLegal = inningsBalls.filter((b) => b.overNumber === last.overNumber && b.isLegal !== false).length;
      if (overLegal >= 6) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    const bowlerIdx = Math.floor(stats.legalBalls / 6) % bowling.bowlers.length;
    const state = {
      striker,
      nonStriker,
      nextBatterIdx,
      bowler: bowling.bowlers[bowlerIdx],
      innings: match.currentInnings,
      edition: match.edition || 1,
    };
    this.states.set(match.id, state);
    return state;
  }

  /**
   * Generate, persist, and broadcast a single delivery.
   * Guarantees:
   * - Monotonically increasing seq
   * - Persisted to DB BEFORE broadcasting
   * - Live score broadcast NEVER waits for AI commentary
   */
  async simulateBall(matchId = DEMO_MATCH.id, options = {}) {
    if (this.inFlight.has(matchId)) {
      return null;
    }
    this.inFlight.add(matchId);

    try {
      const db = getDb();
      let match = await db.getMatchById(matchId);
      if (!match) {
        if (matchId === DEMO_MATCH.id) {
          match = await this.ensureDemoMatch();
        } else {
          throw new Error(`Match "${matchId}" not found.`);
        }
      }

      // Handle rollover if match was paused in completed state
      if (match.status === 'completed') {
        match = await this._startNextEdition(match);
      }

      const { batting, bowling } = getTeamsForMatch(match.id, match.battingTeam);
      const state = await this._syncCreaseState(match);
      if (state.innings !== match.currentInnings || state.edition !== (match.edition || 1)) {
        this.states.delete(matchId);
      }
      const crease = await this._syncCreaseState(match);

      const inningsBalls = await db.getBallsForInnings(match.id, match.currentInnings);
      const statsBefore = calculateInningsStats(inningsBalls);
      const overNumber = Math.floor(statsBefore.legalBalls / 6) + 1;
      const legalInCurrentOver = statsBefore.legalBalls % 6;
      const bowler = bowling.bowlers[(overNumber - 1) % bowling.bowlers.length];
      crease.bowler = bowler;

      const outcome = rollDeliveryOutcome(options.outcome);
      const ballNumber = outcome.isLegal ? legalInCurrentOver + 1 : legalInCurrentOver;
      const seq = await db.getNextSeq(match.id);

      const preliminaryBall = {
        matchId: match.id,
        seq,
        innings: match.currentInnings,
        overNumber,
        ballNumber,
        runs: outcome.runs,
        extras: outcome.extras,
        extraType: outcome.extraType,
        wickets: outcome.wickets,
        isLegal: outcome.isLegal,
        batter: crease.striker,
        nonStriker: crease.nonStriker,
        bowler,
      };
      const fallbackCommentary = buildFallbackCommentary(preliminaryBall);

      // 1. PERSIST BEFORE BROADCAST
      const savedBall = await db.createBall({
        ...preliminaryBall,
        commentary: fallbackCommentary,
        commentarySource: 'fallback',
      });

      // Advance in-memory crease state for next ball
      const runSwap = Number(outcome.runs || 0) + (outcome.extraType === 'B' || outcome.extraType === 'LB' ? Number(outcome.extras || 0) : 0);
      if (outcome.wickets > 0) {
        if (crease.nextBatterIdx < batting.batters.length) {
          crease.striker = batting.batters[crease.nextBatterIdx];
          crease.nextBatterIdx += 1;
        }
      } else if (runSwap % 2 === 1) {
        [crease.striker, crease.nonStriker] = [crease.nonStriker, crease.striker];
      }

      const overFinished = outcome.isLegal && legalInCurrentOver + 1 === 6;
      if (overFinished) {
        [crease.striker, crease.nonStriker] = [crease.nonStriker, crease.striker];
      }

      // 2. COMPUTE AUTHORITATIVE SCOREBOARD
      const allBallsAfter = await db.getAllBalls(match.id);
      const scoreboard = calculateMatchScoreboard(match, allBallsAfter);

      const ballEvent = {
        type: 'ball',
        seq: savedBall.seq,
        id: savedBall.id,
        matchId: savedBall.matchId,
        innings: savedBall.innings,
        overNumber: savedBall.overNumber,
        ballNumber: savedBall.ballNumber,
        runs: savedBall.runs,
        extras: savedBall.extras,
        extraType: savedBall.extraType,
        wickets: savedBall.wickets,
        isLegal: savedBall.isLegal,
        batter: savedBall.batter,
        nonStriker: savedBall.nonStriker,
        bowler: savedBall.bowler,
        commentary: savedBall.commentary,
        commentarySource: savedBall.commentarySource,
        badge: formatBallBadge(savedBall),
        createdAt: savedBall.createdAt,
        scoreboard,
      };

      // 3. BROADCAST IMMEDIATELY (never blocked by AI)
      await pubsub.publish(match.id, ballEvent);

      // 4. ASYNC AI COMMENTARY (non-blocking background enrichment)
      if (this.aiHooksEnabled && !options.skipAI) {
        this._enrichCommentaryAsync(savedBall, `${scoreboard.runs}/${scoreboard.wickets} (${scoreboard.overs})`);
      }

      // 5. SCORE COMPLETED OVER PREDICTIONS (transaction-safe)
      if (overFinished) {
        await scoreCompletedOver(match.id, match.currentInnings, overNumber).catch((err) =>
          logger.error(`Failed scoring predictions for over ${overNumber}: ${err.message}`)
        );
      }

      // 6. CHECK INNINGS / MATCH TRANSITIONS (demo runs indefinitely)
      const inningsBallsAfter = allBallsAfter.filter((b) => Number(b.innings) === match.currentInnings);
      const statsAfter = calculateInningsStats(inningsBallsAfter);
      const totalOvers = match.totalOvers || 20;
      const allOut = statsAfter.wickets >= 10;
      const oversDone = statsAfter.legalBalls >= totalOvers * 6;
      const targetChased = match.currentInnings === 2 && scoreboard.target !== null && scoreboard.runs >= scoreboard.target;

      if (allOut || oversDone || targetChased) {
        await this._handleInningsEnd(match, inningsBallsAfter, targetChased);
      }

      return ballEvent;
    } finally {
      this.inFlight.delete(matchId);
    }
  }

  _enrichCommentaryAsync(savedBall, scoreLabel) {
    setImmediate(async () => {
      try {
        const result = await generateBallCommentary(savedBall, { scoreLabel });
        if (result && result.text && result.source === 'ai') {
          const db = getDb();
          await db.updateBallCommentary(savedBall.id, result.text, 'ai');
          await pubsub.publish(savedBall.matchId, {
            type: 'commentary_update',
            matchId: savedBall.matchId,
            ballId: savedBall.id,
            seq: savedBall.seq,
            commentary: result.text,
            commentarySource: 'ai',
          });
        }
      } catch (err) {
        logger.warn(`Async commentary enrichment failed for seq ${savedBall.seq}: ${err.message}`);
      }
    });
  }

  async _handleInningsEnd(match, inningsBalls, targetChased) {
    const db = getDb();
    const endedInnings = match.currentInnings;

    // Generate & persist innings summary (G2)
    try {
      const summary = await generateInningsSummary(match, endedInnings, inningsBalls);
      await pubsub.publish(match.id, {
        type: 'innings_summary',
        matchId: match.id,
        summary,
      });
    } catch (err) {
      logger.warn(`Innings summary generation failed: ${err.message}`);
    }

    if (endedInnings === 1) {
      // Transition to Innings 2
      const updatedMatch = await db.updateMatch(match.id, {
        currentInnings: 2,
        battingTeam: match.bowlingTeam,
        bowlingTeam: match.battingTeam,
        status: 'live',
      });
      this.states.delete(match.id);
      const allBalls = await db.getAllBalls(match.id);
      await pubsub.publish(match.id, {
        type: 'match_state',
        matchId: match.id,
        event: 'innings_break',
        message: `Innings 1 complete! ${updatedMatch.battingTeam} now batting in Innings 2.`,
        scoreboard: calculateMatchScoreboard(updatedMatch, allBalls),
      });
    } else {
      // Innings 2 complete — for always-live demo match, roll into a new edition seamlessly
      const resultMsg = targetChased
        ? `${match.battingTeam} chased down the target! Starting a new live match edition.`
        : `Innings 2 complete! ${match.bowlingTeam} defended the total. Starting a new live match edition.`;

      if (match.id === DEMO_MATCH.id) {
        const nextMatch = await this._startNextEdition(match);
        await pubsub.publish(match.id, {
          type: 'match_state',
          matchId: match.id,
          event: 'new_edition',
          message: resultMsg,
          scoreboard: calculateMatchScoreboard(nextMatch, []),
        });
      } else {
        await db.updateMatch(match.id, { status: 'completed' });
        this.stop(match.id);
      }
    }
  }

  async _startNextEdition(match) {
    const db = getDb();
    // Preserve monotonically increasing seq across editions by keeping seq counter high:
    // Actually we delete old balls only on manual admin reset; for seamless live demo
    // rollover we keep existing history or store next edition cleanly.
    const teams = getTeamsForMatch(match.id, DEMO_MATCH.teamA.name);
    const updated = await db.resetMatchData(match.id, {
      status: 'live',
      currentInnings: 1,
      battingTeam: teams.batting.name,
      bowlingTeam: teams.bowling.name,
    });
    this.states.delete(match.id);
    return updated;
  }

  start(matchId = DEMO_MATCH.id, intervalMs = env.DEMO_MATCH_INTERVAL_MS) {
    const safeInterval = Math.min(Math.max(Number(intervalMs) || env.DEMO_MATCH_INTERVAL_MS, 500), 3000);
    if (this.timers.has(matchId)) {
      if (this.intervals.get(matchId) === safeInterval) {
        return { running: true, matchId, intervalMs: safeInterval };
      }
      this.stop(matchId);
    }

    this.intervals.set(matchId, safeInterval);
    const timer = setInterval(() => {
      this.simulateBall(matchId).catch((err) => {
        logger.error(`Simulator tick error for ${matchId}: ${err.message}`);
      });
    }, safeInterval);
    timer.unref?.();
    this.timers.set(matchId, timer);

    logger.info(`Match simulator started for "${matchId}" (every ${safeInterval}ms)`);
    return { running: true, matchId, intervalMs: safeInterval };
  }

  stop(matchId = DEMO_MATCH.id) {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }
    this.intervals.delete(matchId);
    logger.info(`Match simulator stopped for "${matchId}"`);
    return { running: false, matchId };
  }

  async reset(matchId = DEMO_MATCH.id) {
    const wasRunning = this.timers.has(matchId);
    const prevInterval = this.intervals.get(matchId) || env.DEMO_MATCH_INTERVAL_MS;
    this.stop(matchId);

    const db = getDb();
    const match = await db.getMatchById(matchId);
    if (!match) throw new Error(`Match "${matchId}" not found.`);

    const updated = await db.resetMatchData(matchId, {
      status: 'live',
      currentInnings: 1,
      battingTeam: DEMO_MATCH.teamA.name,
      bowlingTeam: DEMO_MATCH.teamB.name,
    });
    this.states.delete(matchId);

    await pubsub.publish(matchId, {
      type: 'match_state',
      matchId,
      event: 'reset',
      message: 'Match reset by administrator.',
      scoreboard: calculateMatchScoreboard(updated, []),
    });

    if (wasRunning) {
      this.start(matchId, prevInterval);
    }
    return { match: updated, running: wasRunning, intervalMs: prevInterval };
  }

  getStatus(matchId = DEMO_MATCH.id) {
    return {
      matchId,
      running: this.timers.has(matchId),
      intervalMs: this.intervals.get(matchId) || env.DEMO_MATCH_INTERVAL_MS,
    };
  }

  stopAll() {
    for (const matchId of Array.from(this.timers.keys())) {
      this.stop(matchId);
    }
  }
}

const simulator = new MatchSimulator();

module.exports = simulator;
