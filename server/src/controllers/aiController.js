const aiService = require('../services/aiService');
const { getDb } = require('../db');
const { NotFoundError, BadRequestError } = require('../utils/errors');

async function ask(req, res, next) {
  try {
    const matchId = req.params.id;
    const db = getDb();
    const match = await db.getMatchById(matchId);
    if (!match) {
      throw new NotFoundError(`Match "${matchId}" not found.`);
    }

    const question = String(req.body?.question || '').trim();
    if (!question) {
      throw new BadRequestError('Question is required.');
    }

    const result = await aiService.askTheMatch(matchId, question);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { ask };
