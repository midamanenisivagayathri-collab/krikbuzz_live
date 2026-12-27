const bcrypt = require('bcryptjs');
const env = require('../src/config/env');
const logger = require('../src/utils/logger');
const { initDatabase, closeDatabase } = require('../src/db');
const { DEMO_MATCH } = require('../src/simulator/matchData');

async function seedDatabase(db) {
  // 1. Seed initial admin account from environment config (never hardcoded secret in frontend)
  const adminHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  const admin = await db.upsertAdminUser({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL,
    passwordHash: adminHash,
  });

  // 2. Seed always-live demo match
  const match = await db.upsertMatch({
    id: DEMO_MATCH.id,
    name: DEMO_MATCH.name,
    status: 'live',
    currentInnings: 1,
    battingTeam: DEMO_MATCH.teamA.name,
    bowlingTeam: DEMO_MATCH.teamB.name,
    totalOvers: DEMO_MATCH.totalOvers,
    edition: 1,
  });

  // 3. Seed sample fan accounts if they don't exist yet (useful for demoing leaderboard & chat)
  const sampleFans = [
    { name: 'Riya Sharma', email: 'riya@demo.krikbuzz.live', password: 'FanPassword123!' },
    { name: 'Arjun Nair', email: 'arjun@demo.krikbuzz.live', password: 'FanPassword123!' },
    { name: 'Maya Verma', email: 'maya@demo.krikbuzz.live', password: 'FanPassword123!' },
  ];

  const createdFans = [];
  for (const fan of sampleFans) {
    let existing = await db.findUserByEmail(fan.email);
    if (!existing) {
      const hash = await bcrypt.hash(fan.password, 10);
      existing = await db.createUser({
        name: fan.name,
        email: fan.email,
        passwordHash: hash,
        role: 'fan',
      });
    }
    createdFans.push(existing);
  }

  return { admin, match, fans: createdFans };
}

if (require.main === module) {
  (async () => {
    try {
      const db = await initDatabase();
      const result = await seedDatabase(db);
      logger.info(`Seed complete — admin: ${result.admin.email}, match: ${result.match.id}, sample fans: ${result.fans.length}`);
      await closeDatabase();
      process.exit(0);
    } catch (err) {
      logger.error(`Seed failed: ${err.message}`);
      process.exit(1);
    }
  })();
}

module.exports = { seedDatabase };
