const { verifyToken } = require('../services/authService');
const { getDb } = require('../db');
const { UnauthorizedError } = require('../utils/errors');

function extractBearer(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function requireAuth(req, _res, next) {
  try {
    const token = extractBearer(req);
    if (!token) {
      throw new UnauthorizedError('Missing or invalid Authorization Bearer token.');
    }
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token.');
    }
    const db = getDb();
    const user = await db.findUserById(decoded.sub);
    if (!user) {
      throw new UnauthorizedError('Authenticated user no longer exists.');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearer(req);
    if (!token) return next();
    const decoded = verifyToken(token);
    const db = getDb();
    const user = await db.findUserById(decoded.sub);
    if (user) req.user = user;
  } catch {
    // ignore invalid optional token
  }
  next();
}

module.exports = {
  requireAuth,
  optionalAuth,
};
