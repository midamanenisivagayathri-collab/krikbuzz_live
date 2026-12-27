const express = require('express');
const { getDb } = require('../db');
const pubsub = require('../services/pubsubService');
const simulator = require('../simulator/matchSimulator');

const router = express.Router();

// Exact required contract: { "status": "ok" }
router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Extended operational status endpoint for debugging / ops dashboards
router.get('/status', (_req, res) => {
  let dbEngine = 'uninitialized';
  try {
    dbEngine = getDb().engine;
  } catch {
    // ignore
  }
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbEngine,
    pubsub: pubsub.getStatus(),
    demoSimulator: simulator.getStatus('demo'),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
