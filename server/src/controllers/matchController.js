const matchService = require('../services/matchService');
const simulator = require('../simulator/matchSimulator');
const { getDb } = require('../db');
const { NotFoundError, BadRequestError } = require('../utils/errors');

async function listMatches(_req, res, next) {
  try {
    const matches = await matchService.listMatches();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

async function getMatch(req, res, next) {
  try {
    const detail = await matchService.getMatchDetails(req.params.id);
    const simulatorStatus = simulator.getStatus(req.params.id);
    res.status(200).json({ ...detail, simulator: simulatorStatus });
  } catch (err) {
    next(err);
  }
}

async function getBalls(req, res, next) {
  try {
    const since = req.query.since !== undefined ? Number(req.query.since) : 0;
    if (Number.isNaN(since) || since < 0) {
      throw new BadRequestError('Query parameter "since" must be a non-negative integer.');
    }
    const limit = req.query.limit !== undefined ? Number(req.query.limit) : 1000;
    const balls = await matchService.getBallsSince(req.params.id, since, limit);
    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

async function getSummaries(req, res, next) {
  try {
    const summaries = await matchService.getMatchSummaries(req.params.id);
    res.status(200).json({ summaries });
  } catch (err) {
    next(err);
  }
}

async function controlSimulator(req, res, next) {
  try {
    const matchId = req.params.id;
    const db = getDb();
    const match = await db.getMatchById(matchId);
    if (!match) {
      throw new NotFoundError(`Match "${matchId}" not found.`);
    }

    const { action = 'start', intervalMs, outcome } = req.body || {};

    switch (action) {
      case 'start': {
        const status = simulator.start(matchId, intervalMs);
        return res.status(200).json({ status: 'ok', action, simulator: status });
      }
      case 'stop':
      case 'pause': {
        const status = simulator.stop(matchId);
        return res.status(200).json({ status: 'ok', action, simulator: status });
      }
      case 'step': {
        const ball = await simulator.simulateBall(matchId, outcome ? { outcome } : {});
        return res.status(200).json({ status: 'ok', action, ball, simulator: simulator.getStatus(matchId) });
      }
      case 'reset': {
        const result = await simulator.reset(matchId);
        return res.status(200).json({ status: 'ok', action, ...result });
      }
      default:
        throw new BadRequestError('Invalid simulator action. Use: start, stop, pause, step, or reset.');
    }
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMatches,
  getMatch,
  getBalls,
  getSummaries,
  controlSimulator,
};
