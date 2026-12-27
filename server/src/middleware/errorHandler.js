const env = require('../config/env');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    if (err.retryAfterSeconds) {
      res.set('Retry-After', String(err.retryAfterSeconds));
    }
    const payload = {
      error: err.message,
      code: err.code,
    };
    if (err.details !== undefined) payload.details = err.details;
    return res.status(err.statusCode).json(payload);
  }

  // Malformed JSON body
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload.', code: 'BAD_JSON' });
  }

  // Payload too large
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.', code: 'PAYLOAD_TOO_LARGE' });
  }

  logger.error(`Unhandled error: ${err?.message}`, env.isProd ? undefined : err?.stack);
  return res.status(500).json({
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
