const { getDb } = require('../db');
const pubsub = require('./pubsubService');
const { moderateChatMessage } = require('./moderationService');
const { BadRequestError, NotFoundError, TooManyRequestsError, UnprocessableEntityError } = require('../utils/errors');

const MAX_MESSAGE_LENGTH = 280;
const RATE_LIMIT_MAX_MESSAGES = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

// Sliding window timestamps per userId (also supports clearing in tests)
const userMessageWindows = new Map();

function resetChatRateLimits() {
  userMessageWindows.clear();
}

function enforceChatRateLimit(userId) {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (userMessageWindows.get(userId) || []).filter((t) => t > cutoff);

  if (timestamps.length >= RATE_LIMIT_MAX_MESSAGES) {
    const oldest = timestamps[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    throw new TooManyRequestsError(
      `Rate limit exceeded. Maximum ${RATE_LIMIT_MAX_MESSAGES} messages per 10 seconds.`,
      retryAfterSeconds
    );
  }

  timestamps.push(now);
  userMessageWindows.set(userId, timestamps);
}

async function postChatMessage({ userId, matchId, text }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    throw new BadRequestError('Message text cannot be empty.');
  }
  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    throw new BadRequestError(`Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`);
  }

  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);

  // Rate limit check BEFORE AI moderation so spam never abuses LLM quota
  enforceChatRateLimit(userId);

  // Layered AI + local moderation (HTTP 422 on rejection, never persisted or broadcast)
  const moderation = await moderateChatMessage(cleanText);
  if (!moderation.allowed) {
    throw new UnprocessableEntityError(
      moderation.reason || 'Your message was blocked by moderation.',
      { moderationSource: moderation.source, category: moderation.category || 'policy' }
    );
  }

  const message = await db.createChatMessage({ userId, matchId, text: cleanText });

  await pubsub.publish(matchId, {
    type: 'chat_message',
    matchId,
    message,
  });

  return message;
}

async function getChatHistory(matchId, limit = 50) {
  const db = getDb();
  const match = await db.getMatchById(matchId);
  if (!match) throw new NotFoundError(`Match "${matchId}" not found.`);
  return db.getChatMessages(matchId, limit);
}

module.exports = {
  postChatMessage,
  getChatHistory,
  resetChatRateLimits,
  MAX_MESSAGE_LENGTH,
  RATE_LIMIT_MAX_MESSAGES,
  RATE_LIMIT_WINDOW_MS,
};
