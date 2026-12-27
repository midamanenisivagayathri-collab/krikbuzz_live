const { EventEmitter } = require('events');
const crypto = require('crypto');
const Redis = require('ioredis');
const env = require('../config/env');
const logger = require('../utils/logger');

const CHANNEL_PREFIX = 'krikbuzz:match:';
const INSTANCE_ID = crypto.randomBytes(6).toString('hex');

class PubSubService {
  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(200);
    this.mode = 'local';
    this.pub = null;
    this.sub = null;
    this.seenEventIds = new Map();
    this._cleanupTimer = null;
  }

  async init() {
    if (!env.REDIS_URL || env.isTest) {
      this.mode = 'local';
      logger.info('Pub/Sub initialized in single-instance local mode (set REDIS_URL for Redis multi-instance scaling).');
      return;
    }

    try {
      this.pub = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
        lazyConnect: true,
      });
      this.sub = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
        lazyConnect: true,
      });

      this.pub.on('error', (err) => logger.warn(`Redis pub error: ${err.message}`));
      this.sub.on('error', (err) => logger.warn(`Redis sub error: ${err.message}`));

      await Promise.all([this.pub.connect(), this.sub.connect()]);
      await this.sub.psubscribe(`${CHANNEL_PREFIX}*`);

      this.sub.on('pmessage', (_pattern, channel, raw) => {
        try {
          const envelope = JSON.parse(raw);
          if (this._isDuplicate(envelope.eventId)) return;
          const matchId = channel.slice(CHANNEL_PREFIX.length);
          this.emitter.emit(matchId, envelope.payload, envelope);
          this.emitter.emit('*', { matchId, ...envelope.payload }, envelope);
        } catch (err) {
          logger.warn(`Failed to parse Redis pub/sub message: ${err.message}`);
        }
      });

      this._cleanupTimer = setInterval(() => this._pruneSeen(), 30000);
      this._cleanupTimer.unref?.();

      this.mode = 'redis';
      logger.info(`Pub/Sub connected to Redis (${INSTANCE_ID})`);
    } catch (err) {
      logger.warn(`Redis connection failed (${err.message}); falling back to local EventEmitter pub/sub.`);
      await this.close();
      this.mode = 'local';
    }
  }

  _isDuplicate(eventId) {
    if (!eventId) return false;
    if (this.seenEventIds.has(eventId)) return true;
    this.seenEventIds.set(eventId, Date.now());
    if (this.seenEventIds.size > 5000) {
      this._pruneSeen();
    }
    return false;
  }

  _pruneSeen() {
    const cutoff = Date.now() - 60_000;
    for (const [id, ts] of this.seenEventIds.entries()) {
      if (ts < cutoff) this.seenEventIds.delete(id);
    }
  }

  async publish(matchId, payload) {
    const envelope = {
      eventId: `${INSTANCE_ID}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
      instanceId: INSTANCE_ID,
      publishedAt: new Date().toISOString(),
      payload,
    };

    if (this.mode === 'redis' && this.pub) {
      try {
        await this.pub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(envelope));
        return envelope;
      } catch (err) {
        logger.warn(`Redis publish failed (${err.message}), emitting locally.`);
      }
    }

    if (!this._isDuplicate(envelope.eventId)) {
      this.emitter.emit(matchId, payload, envelope);
      this.emitter.emit('*', { matchId, ...payload }, envelope);
    }
    return envelope;
  }

  subscribe(matchId, handler) {
    this.emitter.on(matchId, handler);
    return () => this.emitter.off(matchId, handler);
  }

  subscribeAll(handler) {
    this.emitter.on('*', handler);
    return () => this.emitter.off('*', handler);
  }

  getStatus() {
    return {
      mode: this.mode,
      instanceId: INSTANCE_ID,
      redisConfigured: Boolean(env.REDIS_URL),
    };
  }

  async close() {
    if (this._cleanupTimer) {
      clearInterval(this._cleanupTimer);
      this._cleanupTimer = null;
    }
    if (this.pub) {
      try {
        await this.pub.quit();
      } catch {
        this.pub.disconnect();
      }
      this.pub = null;
    }
    if (this.sub) {
      try {
        await this.sub.quit();
      } catch {
        this.sub.disconnect();
      }
      this.sub = null;
    }
  }
}

const pubsub = new PubSubService();

module.exports = pubsub;
