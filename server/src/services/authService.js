const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getDb } = require('../db');
const { ConflictError, UnauthorizedError, BadRequestError } = require('../utils/errors');

const SALT_ROUNDS = 10;

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

async function signup({ name, email, password }) {
  if (!name || !email || !password) {
    throw new BadRequestError('Name, email, and password are required.');
  }
  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await db.findUserByEmail(normalizedEmail);
  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  try {
    // NEVER trust any role supplied by the frontend — always create as "fan"
    const user = await db.createUser({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'fan',
    });
    const safeUser = sanitizeUser(user);
    return {
      token: signToken(safeUser),
      user: safeUser,
    };
  } catch (err) {
    if (err.code === 'UNIQUE_VIOLATION') {
      throw new ConflictError('An account with this email already exists.');
    }
    throw err;
  }
}

async function login({ email, password }) {
  if (!email || !password) {
    throw new BadRequestError('Email and password are required.');
  }
  const db = getDb();
  const user = await db.findUserByEmail(email.trim().toLowerCase());
  if (!user) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const safeUser = sanitizeUser(user);
  return {
    token: signToken(safeUser),
    user: safeUser,
  };
}

async function getCurrentUser(userId) {
  const db = getDb();
  const user = await db.findUserById(userId);
  if (!user) throw new UnauthorizedError('Account not found.');
  return sanitizeUser(user);
}

module.exports = {
  signup,
  login,
  getCurrentUser,
  signToken,
  verifyToken,
  sanitizeUser,
};
