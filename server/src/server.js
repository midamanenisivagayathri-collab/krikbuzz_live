const http = require('http');
const env = require('./config/env');
const logger = require('./utils/logger');
const { initDatabase, closeDatabase } = require('./db');
const pubsub = require('./services/pubsubService');
const createApp = require('./app');
const { attachSocketServer, closeSocketServer } = require('./sockets/matchSocket');
const simulator = require('./simulator/matchSimulator');
const { seedDatabase } = require('../prisma/seed');

async function startServer() {
  // 1. Initialize database (Prisma+PostgreSQL when reachable, embedded PGlite PostgreSQL fallback)
  const db = await initDatabase();

  // 2. Ensure admin account & always-live demo match exist (idempotent)
  await seedDatabase(db);

  // 3. Initialize Redis Pub/Sub (or local fallback)
  await pubsub.init();

  // 4. Create HTTP server + Express app + Socket.IO (/ws)
  const app = createApp();
  const server = http.createServer(app);
  attachSocketServer(server);

  // 5. Start listening
  await new Promise((resolve) => {
    server.listen(env.PORT, () => resolve());
  });
  logger.info(`Krikbuzz Live server listening on http://localhost:${env.PORT}`);
  logger.info(`WebSocket endpoint ready at ws://localhost:${env.PORT}/ws`);
  logger.info(`AI Provider: ${env.AI_PROVIDER} (${env.GEMINI_API_KEY ? 'API key configured' : 'using local grounded fallback'})`);

  // 6. Start always-live demo match simulator (generates at least 1 delivery every 3 seconds)
  await simulator.ensureDemoMatch();
  if (env.ENABLE_AUTO_SIMULATOR) {
    // Seed a quick opening over if empty so first-time visitors immediately see live action
    const existingBalls = await db.getAllBalls('demo');
    if (existingBalls.length === 0) {
      logger.info('Bootstrapping opening deliveries for demo match...');
      for (let i = 0; i < 6; i += 1) {
        await simulator.simulateBall('demo', { skipAI: true });
      }
    }
    simulator.start('demo', env.DEMO_MATCH_INTERVAL_MS);
  }

  // Graceful shutdown
  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    simulator.stopAll();
    await closeSocketServer();
    await pubsub.close();
    await new Promise((resolve) => server.close(() => resolve()));
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.error(`Fatal startup error: ${err.message}`, err.stack);
  process.exit(1);
});
