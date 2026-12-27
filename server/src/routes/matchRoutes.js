const express = require('express');
const { z } = require('zod');
const matchController = require('../controllers/matchController');
const predictionController = require('../controllers/predictionController');
const chatController = require('../controllers/chatController');
const aiController = require('../controllers/aiController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/authorize');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.string().trim().min(1, 'Prediction bucket is required.'),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(280, 'Message cannot exceed 280 characters.'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a valid question.').max(300, 'Question is too long.'),
});

const simulateSchema = z.object({
  action: z.enum(['start', 'stop', 'pause', 'step', 'reset']).optional(),
  intervalMs: z.coerce.number().int().min(500).max(3000).optional(),
  outcome: z.object({
    runs: z.number().int().min(0).max(6),
    extras: z.number().int().min(0).max(6).default(0),
    extraType: z.enum(['WD', 'NB', 'B', 'LB']).nullable().optional(),
    wickets: z.number().int().min(0).max(1).default(0),
    isLegal: z.boolean().default(true),
  }).optional(),
}).optional();

// Matches
router.get('/', matchController.listMatches);
router.get('/:id', matchController.getMatch);
router.get('/:id/balls', matchController.getBalls);
router.get('/:id/summaries', matchController.getSummaries);

// Admin-only simulator control
router.post(
  '/:id/simulate',
  requireAuth,
  requireRole('admin'),
  validateBody(simulateSchema),
  matchController.controlSimulator
);

// Predictions & Leaderboard (M4)
router.post(
  '/:id/predictions',
  requireAuth,
  validateBody(predictionSchema),
  predictionController.createPrediction
);
router.get('/:id/predictions/me', requireAuth, predictionController.getMyPredictions);
router.get('/:id/leaderboard', predictionController.getLeaderboard);

// Fan Chat (M5)
router.get('/:id/chat', chatController.getMessages);
router.post('/:id/chat', requireAuth, validateBody(chatSchema), chatController.postMessage);

// AI Ask the Match (M6)
router.post('/:id/ask', validateBody(askSchema), aiController.ask);

module.exports = router;
