const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd,
  isTest: process.env.NODE_ENV === 'test' || process.env.VITEST === 'true',
  PORT: Number(process.env.PORT) || 4000,
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  JWT_SECRET: process.env.JWT_SECRET || (isProd ? '' : 'krikbuzz-dev-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DATABASE_URL: process.env.DATABASE_URL || '',
  PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR || path.resolve(__dirname, '../../data/krikbuzz-pg'),
  REDIS_URL: process.env.REDIS_URL || '',
  AI_PROVIDER: (process.env.AI_PROVIDER || 'gemini').toLowerCase(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
  DEMO_MATCH_INTERVAL_MS: Math.min(Math.max(Number(process.env.DEMO_MATCH_INTERVAL_MS) || 2500, 500), 3000),
  ENABLE_AUTO_SIMULATOR: process.env.ENABLE_AUTO_SIMULATOR !== 'false',
  ADMIN_NAME: process.env.ADMIN_NAME || 'Krikbuzz Admin',
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'admin@krikbuzz.live',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!',
};

if (isProd && !env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable must be set in production.');
}

module.exports = env;
