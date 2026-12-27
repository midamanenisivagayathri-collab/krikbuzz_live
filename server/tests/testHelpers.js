const http = require('http');
const { initDatabase, closeDatabase } = require('../src/db');
const createApp = require('../src/app');
const { attachSocketServer, closeSocketServer } = require('../src/sockets/matchSocket');
const simulator = require('../src/simulator/matchSimulator');
const pubsub = require('../src/services/pubsubService');
const { resetChatRateLimits } = require('../src/services/chatService');
const { seedDatabase } = require('../prisma/seed');

async function createTestContext({ withSocket = false } = {}) {
  process.env.NODE_ENV = 'test';
  resetChatRateLimits();
  simulator.stopAll();
  simulator.states.clear();

  const db = await initDatabase({ inMemory: true, forceNew: true });
  await seedDatabase(db);
  await pubsub.init();

  const app = createApp();
  let server = null;
  let port = null;

  if (withSocket) {
    server = http.createServer(app);
    attachSocketServer(server);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  }

  const cleanup = async () => {
    simulator.stopAll();
    simulator.states.clear();
    if (withSocket) {
      await closeSocketServer();
      await new Promise((resolve) => server.close(resolve));
    }
    await pubsub.close();
    await closeDatabase();
  };

  return {
    app,
    server,
    db,
    port,
    baseUrl: port ? `http://127.0.0.1:${port}` : null,
    cleanup,
  };
}

module.exports = { createTestContext };
