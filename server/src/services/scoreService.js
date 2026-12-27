const { getTeamMeta } = require('../simulator/matchData');

/**
 * Format legal ball count into standard cricket overs notation (e.g. 14 -> "2.2").
 */
function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Math.floor(Number(legalBalls) || 0));
  const completedOvers = Math.floor(safeBalls / 6);
  const remBalls = safeBalls % 6;
  return `${completedOvers}.${remBalls}`;
}

/**
 * Run rate = total runs / legal overs, safely returning 0 when 0 legal balls bowled.
 */
function calculateRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  const overs = legalBalls / 6;
  return Number((totalRuns / overs).toFixed(2));
}

/**
 * Determine bucket label ("0-5", "6-10", "11+") for an over's total runs.
 */
function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Compute prediction points given chosen bucket and actual runs in the over.
 * Exact: 10, Adjacent: 3, Non-adjacent: 0.
 */
const BUCKET_ORDER = ['0-5', '6-10', '11+'];
function computePredictionPoints(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIdx = BUCKET_ORDER.indexOf(predictedBucket);
  const actualIdx = BUCKET_ORDER.indexOf(actualBucket);
  if (predIdx === -1 || actualIdx === -1) return 0;
  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Format a single ball into a short broadcast badge label ("0", "1", "4", "6", "W", "WD", "NB", "1B", "2LB").
 */
function formatBallBadge(ball) {
  if (!ball) return '';
  if (ball.wickets > 0) return 'W';
  if (ball.extraType === 'WD') return ball.extras > 1 ? `${ball.extras}WD` : 'WD';
  if (ball.extraType === 'NB') {
    const batRuns = Number(ball.runs || 0);
    return batRuns > 0 ? `${batRuns}+NB` : 'NB';
  }
  if (ball.extraType === 'B') return `${ball.extras}B`;
  if (ball.extraType === 'LB') return `${ball.extras}LB`;
  return String(Number(ball.runs || 0));
}

/**
 * Calculate detailed stats for a single innings from its ordered ball list.
 */
function calculateInningsStats(balls = []) {
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  const extrasBreakdown = { WD: 0, NB: 0, B: 0, LB: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const overRunsMap = new Map();
  const overLegalBallsMap = new Map();

  const ensureBatter = (name) => {
    if (!name) return null;
    if (!battersMap.has(name)) {
      battersMap.set(name, { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, strikeRate: 0 });
    }
    return battersMap.get(name);
  };

  const ensureBowler = (name) => {
    if (!name) return null;
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 });
    }
    return bowlersMap.get(name);
  };

  let lastBall = null;
  for (const ball of balls) {
    lastBall = ball;
    const batRuns = Number(ball.runs || 0);
    const extras = Number(ball.extras || 0);
    const wkt = Number(ball.wickets || 0);
    const isLegal = ball.isLegal !== false;
    const ballTotal = batRuns + extras;

    totalRuns += ballTotal;
    extrasTotal += extras;
    wickets += wkt;
    if (isLegal) legalBalls += 1;

    if (ball.extraType && extrasBreakdown[ball.extraType] !== undefined) {
      extrasBreakdown[ball.extraType] += extras;
    }

    const ov = Number(ball.overNumber || 1);
    overRunsMap.set(ov, (overRunsMap.get(ov) || 0) + ballTotal);
    if (isLegal) {
      overLegalBallsMap.set(ov, (overLegalBallsMap.get(ov) || 0) + 1);
    }

    const batter = ensureBatter(ball.batter);
    if (batter) {
      batter.runs += batRuns;
      // Wide does not count as a ball faced by the batter
      if (ball.extraType !== 'WD') {
        batter.balls += 1;
      }
      if (batRuns === 4 && ball.extraType !== 'B' && ball.extraType !== 'LB') batter.fours += 1;
      if (batRuns === 6 && ball.extraType !== 'B' && ball.extraType !== 'LB') batter.sixes += 1;
      if (wkt > 0) batter.out = true;
    }
    if (ball.nonStriker) ensureBatter(ball.nonStriker);

    const bowler = ensureBowler(ball.bowler);
    if (bowler) {
      if (isLegal) bowler.legalBalls += 1;
      // Byes and leg-byes are not charged against the bowler
      if (ball.extraType !== 'B' && ball.extraType !== 'LB') {
        bowler.runs += batRuns + extras;
      }
      bowler.wickets += wkt;
    }
  }

  const batters = Array.from(battersMap.values()).map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlersMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calculateRunRate(bw.runs, bw.legalBalls),
  }));

  const topBatters = [...batters]
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
    .slice(0, 5);

  const topBowlers = [...bowlers]
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
    .slice(0, 5);

  const completedOvers = Math.floor(legalBalls / 6);
  const currentOverNumber = completedOvers + 1;
  const oversNotation = formatOvers(legalBalls);
  const runRate = calculateRunRate(totalRuns, legalBalls);

  const oversSummary = Array.from(overRunsMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([over, runs]) => ({
      over,
      runs,
      legalBalls: overLegalBallsMap.get(over) || 0,
      completed: (overLegalBallsMap.get(over) || 0) >= 6,
      bucket: getBucketForRuns(runs),
    }));

  const lastSix = balls.slice(-6).map((b) => ({
    seq: b.seq,
    overNumber: b.overNumber,
    ballNumber: b.ballNumber,
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType,
    wickets: b.wickets,
    isLegal: b.isLegal !== false,
    label: formatBallBadge(b),
  }));

  const fours = balls.filter((b) => Number(b.runs) === 4 && b.extraType !== 'B' && b.extraType !== 'LB').length;
  const sixes = balls.filter((b) => Number(b.runs) === 6 && b.extraType !== 'B' && b.extraType !== 'LB').length;

  const strikerName = lastBall?.batter || null;
  const nonStrikerName = lastBall?.nonStriker || null;
  const bowlerName = lastBall?.bowler || null;

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: oversNotation,
    completedOvers,
    currentOverNumber,
    runRate,
    extras: extrasTotal,
    extrasBreakdown,
    fours,
    sixes,
    totalDeliveries: balls.length,
    striker: strikerName ? battersMap.get(strikerName) || { name: strikerName, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0 } : null,
    nonStriker: nonStrikerName ? battersMap.get(nonStrikerName) || { name: nonStrikerName, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0 } : null,
    currentBowler: bowlerName ? bowlers.find((bw) => bw.name === bowlerName) || null : null,
    batters,
    bowlers,
    topBatters,
    topBowlers,
    oversSummary,
    lastSix,
  };
}

/**
 * Compute complete authoritative scoreboard across all innings for a match.
 */
function calculateMatchScoreboard(match, allBalls = []) {
  const innings1Balls = allBalls.filter((b) => Number(b.innings) === 1);
  const innings2Balls = allBalls.filter((b) => Number(b.innings) === 2);

  const innings1Stats = calculateInningsStats(innings1Balls);
  const innings2Stats = calculateInningsStats(innings2Balls);

  const currentInnings = Number(match?.currentInnings || 1);
  const activeStats = currentInnings === 2 ? innings2Stats : innings1Stats;

  const battingTeamMeta = getTeamMeta(match?.battingTeam || 'Team A');
  const bowlingTeamMeta = getTeamMeta(match?.bowlingTeam || 'Team B');

  const firstInningsTeam = currentInnings === 1 ? battingTeamMeta : bowlingTeamMeta;
  const secondInningsTeam = currentInnings === 1 ? bowlingTeamMeta : battingTeamMeta;

  const target = currentInnings === 2 ? innings1Stats.totalRuns + 1 : null;
  const totalMatchBalls = (match?.totalOvers || 20) * 6;
  const ballsRemaining = Math.max(0, totalMatchBalls - activeStats.legalBalls);
  const runsNeeded = target !== null ? Math.max(0, target - innings2Stats.totalRuns) : null;
  const requiredRunRate =
    target !== null && ballsRemaining > 0
      ? calculateRunRate(runsNeeded, ballsRemaining)
      : null;

  const lastSeq = allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;

  return {
    matchId: match?.id || 'demo',
    matchName: match?.name || 'Live Match',
    status: match?.status || 'live',
    totalOvers: match?.totalOvers || 20,
    edition: match?.edition || 1,
    currentInnings,
    lastSeq,
    battingTeam: battingTeamMeta.name,
    battingTeamShort: battingTeamMeta.shortName,
    battingTeamColor: battingTeamMeta.color,
    bowlingTeam: bowlingTeamMeta.name,
    bowlingTeamShort: bowlingTeamMeta.shortName,
    bowlingTeamColor: bowlingTeamMeta.color,
    runs: activeStats.totalRuns,
    wickets: activeStats.wickets,
    legalBalls: activeStats.legalBalls,
    overs: activeStats.overs,
    completedOvers: activeStats.completedOvers,
    currentOver: activeStats.currentOverNumber,
    runRate: activeStats.runRate,
    extras: activeStats.extras,
    extrasBreakdown: activeStats.extrasBreakdown,
    fours: activeStats.fours,
    sixes: activeStats.sixes,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    striker: activeStats.striker,
    nonStriker: activeStats.nonStriker,
    currentBowler: activeStats.currentBowler,
    lastSix: activeStats.lastSix,
    topBatters: activeStats.topBatters,
    topBowlers: activeStats.topBowlers,
    oversSummary: activeStats.oversSummary,
    inningsBreakdown: {
      1: {
        team: firstInningsTeam.name,
        shortName: firstInningsTeam.shortName,
        color: firstInningsTeam.color,
        runs: innings1Stats.totalRuns,
        wickets: innings1Stats.wickets,
        overs: innings1Stats.overs,
        runRate: innings1Stats.runRate,
        legalBalls: innings1Stats.legalBalls,
      },
      2: {
        team: secondInningsTeam.name,
        shortName: secondInningsTeam.shortName,
        color: secondInningsTeam.color,
        runs: innings2Stats.totalRuns,
        wickets: innings2Stats.wickets,
        overs: innings2Stats.overs,
        runRate: innings2Stats.runRate,
        legalBalls: innings2Stats.legalBalls,
      },
    },
  };
}

module.exports = {
  BUCKET_ORDER,
  formatOvers,
  calculateRunRate,
  getBucketForRuns,
  computePredictionPoints,
  formatBallBadge,
  calculateInningsStats,
  calculateMatchScoreboard,
};
