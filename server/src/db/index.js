const env = require('../config/env');
const logger = require('../utils/logger');
const PrismaRepository = require('./prismaRepo');
const PGliteRepository = require('./pgliteRepo');

let activeRepo = null;

async function initDatabase(options = {}) {
  if (activeRepo && !options.forceNew) {
    return activeRepo;
  }

  const useMemory = options.inMemory || env.isTest;

  if (!useMemory && env.DATABASE_URL) {
    const prismaRepo = new PrismaRepository(env.DATABASE_URL);
    try {
      await prismaRepo.init();
      logger.info('Database connected via Prisma ORM (PostgreSQL)');
      activeRepo = prismaRepo;
      return activeRepo;
    } catch (err) {
      logger.warn(
        `External PostgreSQL unavailable (${err.message}); falling back to embedded PGlite PostgreSQL engine.`
      );
      try {
        await prismaRepo.close();
      } catch {
        // ignore close errors
      }
    }
  }

  const dataDir = useMemory ? 'memory://' : env.PGLITE_DATA_DIR;
  const pgliteRepo = new PGliteRepository(dataDir);
  await pgliteRepo.init();
  logger.info(
    `Database initialized via embedded PGlite PostgreSQL (${useMemory ? 'in-memory test DB' : dataDir})`
  );
  activeRepo = pgliteRepo;
  return activeRepo;
}

function getDb() {
  if (!activeRepo) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return activeRepo;
}

function setDb(repo) {
  activeRepo = repo;
}

async function closeDatabase() {
  if (activeRepo) {
    await activeRepo.close();
    activeRepo = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  setDb,
  closeDatabase,
};
