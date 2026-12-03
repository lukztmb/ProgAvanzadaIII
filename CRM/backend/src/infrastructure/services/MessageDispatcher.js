import { SESSION_EVENTS } from '../baileys/SessionEventBus.js';

const DEFAULT_MAX_QUEUE_PER_INSTANCE = 100;
const DEFAULT_TTL_MS = 30000;

function createTypedError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * Centralizes outbound WhatsApp message dispatch across backend modules
 * (AutoReplyService, PaymentNotificationService, BreeScheduler, MessageController).
 *
 * When a target instance is temporarily in 'connecting' state (e.g. during a Render cold start),
 * queued-mode messages are buffered with a bounded FIFO queue + TTL and drained automatically
 * upon receiving 'instance:connected'. Terminal states ('logged_out', 'disconnected', 'not_found')
 * fail fast with a typed error.
 */
export class MessageDispatcher {
  /**
   * @param {Object} baileysClient
   * @param {Object} [options]
   * @param {number} [options.maxQueuePerInstance=100]
   * @param {number} [options.defaultTtlMs=30000]
   */
  constructor(baileysClient, options = {}) {
    this.baileysClient = baileysClient;
    this.maxQueuePerInstance = options.maxQueuePerInstance ?? DEFAULT_MAX_QUEUE_PER_INSTANCE;
    this.defaultTtlMs = options.defaultTtlMs ?? DEFAULT_TTL_MS;
    this.queues = new Map(); // instanceKey -> Array<QueueEntry>
    this._draining = new Set();
    this._isShuttingDown = false;

    this._onConnected = ({ instanceKey }) => {
      this._drainQueue(instanceKey);
    };
    this._onLoggedOut = ({ instanceKey }) => {
      this._rejectQueue(
        instanceKey,
        createTypedError(`Instance ${instanceKey} was logged out`, 'INSTANCE_LOGGED_OUT')
      );
    };
    this._onDisconnected = ({ instanceKey, willReconnect }) => {
      if (!willReconnect) {
        this._rejectQueue(
          instanceKey,
          createTypedError(`Instance ${instanceKey} is not connected`, 'INSTANCE_UNAVAILABLE')
        );
      }
    };

    if (this.baileysClient?.eventBus) {
      this.baileysClient.eventBus.on(SESSION_EVENTS.CONNECTED, this._onConnected);
      this.baileysClient.eventBus.on(SESSION_EVENTS.LOGGED_OUT, this._onLoggedOut);
      this.baileysClient.eventBus.on(SESSION_EVENTS.DISCONNECTED, this._onDisconnected);
    }
  }

  /**
   * Sends a message through BaileysClient, optionally buffering while the instance reconnects.
   *
   * @param {Object} params
   * @param {string} params.instanceKey
   * @param {string} params.to
   * @param {string} params.text
   * @param {'queued'|'immediate'} [params.mode='queued']
   * @param {number} [params.ttlMs]
   * @returns {Promise<Object>}
   */
  async send({ instanceKey, to, text, mode = 'queued', ttlMs = this.defaultTtlMs }) {
    if (this._isShuttingDown) {
      throw createTypedError('MessageDispatcher is shutting down', 'INSTANCE_UNAVAILABLE');
    }

    const instance = this.baileysClient.getInstance(instanceKey);
    if (instance && instance.status === 'connected') {
      return await this.baileysClient.sendMessage(instanceKey, to, text);
    }

    if (mode === 'queued' && instance && instance.status === 'connecting') {
      return await this._enqueue(instanceKey, to, text, ttlMs);
    }

    throw createTypedError(`Instance ${instanceKey} is not connected`, 'INSTANCE_UNAVAILABLE');
  }

  /**
   * Convenience signature compatible with baileysClient.sendMessage(key, to, text).
   */
  async sendMessage(instanceKey, to, text, options = {}) {
    return this.send({
      instanceKey,
      to,
      text,
      mode: options.mode || 'queued',
      ttlMs: options.ttlMs ?? this.defaultTtlMs
    });
  }

  /**
   * Returns current buffered queue size for an instance (useful for monitoring/tests).
   * @param {string} instanceKey
   * @returns {number}
   */
  getQueueSize(instanceKey) {
    return this.queues.get(instanceKey)?.length || 0;
  }

  /**
   * @private
   */
  _enqueue(instanceKey, to, text, ttlMs) {
    let queue = this.queues.get(instanceKey);
    if (!queue) {
      queue = [];
      this.queues.set(instanceKey, queue);
    }

    if (queue.length >= this.maxQueuePerInstance) {
      return Promise.reject(
        createTypedError(
          `Outbound queue full for instance ${instanceKey} (max ${this.maxQueuePerInstance})`,
          'QUEUE_FULL'
        )
      );
    }

    return new Promise((resolve, reject) => {
      const entry = {
        to,
        text,
        resolve,
        reject,
        timer: null
      };

      entry.timer = setTimeout(() => {
        const currentQueue = this.queues.get(instanceKey);
        if (currentQueue) {
          const idx = currentQueue.indexOf(entry);
          if (idx !== -1) currentQueue.splice(idx, 1);
          if (currentQueue.length === 0) this.queues.delete(instanceKey);
        }
        reject(
          createTypedError(
            `Instance ${instanceKey} did not reconnect within ${ttlMs}ms`,
            'INSTANCE_UNAVAILABLE'
          )
        );
      }, ttlMs);

      queue.push(entry);
    });
  }

  /**
   * @private
   */
  async _drainQueue(instanceKey) {
    if (this._draining.has(instanceKey)) return;
    this._draining.add(instanceKey);

    try {
      while (!this._isShuttingDown) {
        const queue = this.queues.get(instanceKey);
        if (!queue || queue.length === 0) {
          this.queues.delete(instanceKey);
          break;
        }

        const instance = this.baileysClient.getInstance(instanceKey);
        if (!instance || instance.status !== 'connected') {
          break;
        }

        const entry = queue.shift();
        if (entry.timer) {
          clearTimeout(entry.timer);
          entry.timer = null;
        }

        try {
          const result = await this.baileysClient.sendMessage(instanceKey, entry.to, entry.text);
          entry.resolve(result);
        } catch (err) {
          entry.reject(err);
        }
      }
    } finally {
      this._draining.delete(instanceKey);
    }
  }

  /**
   * @private
   */
  _rejectQueue(instanceKey, error) {
    const queue = this.queues.get(instanceKey);
    if (!queue) return;
    this.queues.delete(instanceKey);

    for (const entry of queue) {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entry.reject(error);
    }
  }

  shutdown() {
    this._isShuttingDown = true;

    if (this.baileysClient?.eventBus) {
      this.baileysClient.eventBus.off(SESSION_EVENTS.CONNECTED, this._onConnected);
      this.baileysClient.eventBus.off(SESSION_EVENTS.LOGGED_OUT, this._onLoggedOut);
      this.baileysClient.eventBus.off(SESSION_EVENTS.DISCONNECTED, this._onDisconnected);
    }

    const keys = Array.from(this.queues.keys());
    for (const key of keys) {
      this._rejectQueue(
        key,
        createTypedError('Server shutting down before message dispatch', 'INSTANCE_UNAVAILABLE')
      );
    }
  }
}
