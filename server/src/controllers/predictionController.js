const predictionService = require('../services/predictionService');

async function createPrediction(req, res, next) {
  try {
    const prediction = await predictionService.submitPrediction({
      userId: req.user.id,
      matchId: req.params.id,
      innings: req.body.innings,
      over: req.body.over,
      bucket: req.body.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

async function getMyPredictions(req, res, next) {
  try {
    const predictions = await predictionService.getUserPredictions(req.user.id, req.params.id);
    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}

async function getLeaderboard(req, res, next) {
  try {
    const leaderboard = await predictionService.getLeaderboard(req.params.id);
    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createPrediction,
  getMyPredictions,
  getLeaderboard,
};
