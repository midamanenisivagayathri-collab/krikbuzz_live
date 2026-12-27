const env = require('../config/env');

function format(level, message, meta) {
  const ts = new Date().toISOString();
  const base = `[${ts}] [${level}] ${message}`;
  if (meta !== undefined) {
    try {
      return `${base} ${typeof meta === 'string' ? meta : JSON.stringify(meta)}`;
    } catch {
      return `${base} [unserializable-meta]`;
    }
  }
  return base;
}

const logger = {
  info(msg, meta) {
    if (!env.isTest) console.log(format('INFO', msg, meta));
  },
  warn(msg, meta) {
    if (!env.isTest) console.warn(format('WARN', msg, meta));
  },
  error(msg, meta) {
    console.error(format('ERROR', msg, meta));
  },
  debug(msg, meta) {
    if (!env.isProd && !env.isTest && process.env.DEBUG) {
      console.log(format('DEBUG', msg, meta));
    }
  },
};

module.exports = logger;
