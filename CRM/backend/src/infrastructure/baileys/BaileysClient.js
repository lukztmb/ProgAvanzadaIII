import {
  makeWASocket,
  DisconnectReason,
  Browsers,
  fetchLatestBaileysVersion,
  UNAUTHORIZED_CODES
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'node:fs';
import path from 'node:path';
import { PgBaileysAuthStore } from './PgBaileysAuthStore.js';
import { SessionEventBus, SESSION_EVENTS } from './SessionEventBus.js';

const logger = pino({ level: 'info' });

const DEFAULT_MAX_RECONNECT_ATTEMPTS = 8;
const DEFAULT_BASE_RECONNECT_MS = 2000;
const DEFAULT_MAX_RECONNECT_MS = 60000;
const DEFAULT_JITTER_MAX_MS = 1000;
const LOGOUT_TIMEOUT_MS = 3000;

const UNAUTHORIZED_STATUS_SET = new Set([
  DisconnectReason.loggedOut,           // 401
  DisconnectReason.forbidden,           // 403
  DisconnectReason.multideviceMismatch, // 411
  ...(Array.isArray(UNAUTHORIZED_CODES) ? UNAUTHORIZED_CODES : [401, 403, 419])
]);

/**
 * Computes exponential backoff with jitter for transient WhatsApp disconnects.
 * @param {number} attempt - 1-based attempt number
 * @param {number} [baseMs=2000]
 * @param {number} [maxMs=60000]
 * @param {number} [jitterMaxMs=1000]
 * @param {Function} [randomFn=Math.random]
 * @returns {number}
 */
export function computeReconnectDelay(
  attempt,
  baseMs = DEFAULT_BASE_RECONNECT_MS,
  maxMs = DEFAULT_MAX_RECONNECT_MS,
  jitterMaxMs = DEFAULT_JITTER_MAX_MS,
  randomFn = Math.random
) {
  const exp = Math.min(baseMs * Math.pow(2, Math.max(0, attempt - 1)), maxMs);
  const jitter = jitterMaxMs > 0 ? Math.floor(randomFn() * (jitterMaxMs + 1)) : 0;
  return exp + jitter;
}

/**
 * Pure disconnect classifier mapping Baileys 7.x lastDisconnect errors
 * to deterministic lifecycle actions without infinite reconnection loops.
 *
 * @param {Object|undefined} lastDisconnect
 * @param {Object} [context]
 * @param {boolean} [context.isRegistered=false]
 * @param {number} [context.badSessionRetries=0]
 * @returns {{ action: 'purge_and_stop'|'stop'|'reconnect', reason: string, statusCode: number|null, delayMs?: number|null, countAsRetry?: boolean, isBadSessionRetry?: boolean }}
 */
export function classifyDisconnect(lastDisconnect, { isRegistered = false, badSessionRetries = 0 } = {}) {
  const error = lastDisconnect?.error;
  const statusCode = error?.output?.statusCode ?? error?.statusCode ?? null;
  const data = error?.data;
  const message = String(error?.message || '');

  const isDeviceRemoved =
    data?.attrs?.type === 'device_removed' ||
    data?.tag === 'device_removed' ||
    String(data?.reason || '').toLowerCase() === 'device_removed' ||
    message.toLowerCase().includes('device_removed');

  // 1. Remote logout / device unlinked from phone / revoked credentials (401, 403, 411, 419)
  if (isDeviceRemoved || (statusCode !== null && UNAUTHORIZED_STATUS_SET.has(statusCode))) {
    return {
      action: 'purge_and_stop',
      reason: isDeviceRemoved ? 'device_removed' : 'logged_out',
      statusCode: statusCode ?? DisconnectReason.loggedOut
    };
  }

  // 2. Replaced by another active session (440) -> stop without purging to avoid collision war
  if (statusCode === DisconnectReason.connectionReplaced) {
    return {
      action: 'stop',
      reason: 'connection_replaced',
      statusCode
    };
  }

  // 3. Corrupted session (500) -> allow at most 1 retry, then purge and stop
  if (statusCode === DisconnectReason.badSession) {
    if (badSessionRetries < 1) {
      return {
        action: 'reconnect',
        delayMs: 2000,
        countAsRetry: true,
        isBadSessionRetry: true,
        reason: 'bad_session_retry',
        statusCode
      };
    }
    return {
      action: 'purge_and_stop',
      reason: 'bad_session',
      statusCode
    };
  }

  // 4. Unscanned QR timeout (408) on unregistered instance -> stop & clean instead of endless QR loop
  if (
    statusCode === DisconnectReason.timedOut &&
    !isRegistered &&
    message.toLowerCase().includes('qr')
  ) {
    return {
      action: 'purge_and_stop',
      reason: 'qr_timeout',
      statusCode
    };
  }

  // 5. Restart required after pairing / stream upgrade (515) -> fast reconnect, does not consume retry budget
  if (statusCode === DisconnectReason.restartRequired) {
    return {
      action: 'reconnect',
      delayMs: 500,
      countAsRetry: false,
      reason: 'restart_required',
      statusCode
    };
  }

  // 6. Transient network/server disconnect (408 registered, 428, 503, unknown)
  return {
    action: 'reconnect',
    delayMs: null,
    countAsRetry: true,
    reason: 'transient_disconnect',
    statusCode
  };
}

export class BaileysClient {
  /**
   * @param {Object} [options]
   * @param {PgBaileysAuthStore} [options.authStore]
   * @param {SessionEventBus} [options.eventBus]
   * @param {Function} [options.socketFactory] - Custom makeWASocket factory (for testing)
   * @param {Function} [options.fetchVersionFn] - Custom fetchLatestBaileysVersion (for testing)
   * @param {number} [options.maxReconnectAttempts=8]
   * @param {number} [options.baseReconnectMs=2000]
   * @param {number} [options.maxReconnectMs=60000]
   * @param {number} [options.jitterMaxMs=1000]
   * @param {number} [options.staggerMs=500]
   */
  constructor(options = {}) {
    this.instances = new Map(); // instance_key -> instanceData
    this.onMessageReceived = null; // legacy callback: (instanceKey, senderJid, text, pushName) => void
    this.authStore = options.authStore || new PgBaileysAuthStore();
    this.eventBus = options.eventBus || new SessionEventBus();
    this.socketFactory = options.socketFactory || makeWASocket;
    this.fetchVersionFn = options.fetchVersionFn || fetchLatestBaileysVersion;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? DEFAULT_MAX_RECONNECT_ATTEMPTS;
    this.baseReconnectMs = options.baseReconnectMs ?? DEFAULT_BASE_RECONNECT_MS;
    this.maxReconnectMs = options.maxReconnectMs ?? DEFAULT_MAX_RECONNECT_MS;
    this.jitterMaxMs = options.jitterMaxMs ?? DEFAULT_JITTER_MAX_MS;
    this.staggerMs = options.staggerMs ?? 500;
    this.isShuttingDown = false;
    this._socketSeq = 0;
    this._cachedWaVersion = null;
  }

  /**
   * Registers a callback to be invoked when a valid incoming text message is received.
   * Preserved for backward compatibility alongside SessionEventBus.
   * @param {Function} callback - (instanceKey, senderJid, text, pushName) => void
   */
  setOnMessageReceived(callback) {
    this.onMessageReceived = callback;
  }

  /**
   * Resolves and caches the latest WhatsApp Web protocol version safely.
   * @private
   */
  async _getWaVersion() {
    if (this._cachedWaVersion) return this._cachedWaVersion;
    try {
      const result = await this.fetchVersionFn();
      if (result && Array.isArray(result.version)) {
        this._cachedWaVersion = result.version;
        return this._cachedWaVersion;
      }
    } catch (err) {
      console.warn('[Baileys] Could not fetch latest WA version, using bundled default:', err?.message || err);
    }
    return undefined;
  }

  /**
   * Cancels any scheduled reconnect timer for an instance.
   * @private
   */
  _clearReconnectTimer(instanceData) {
    if (instanceData?.reconnectTimer) {
      clearTimeout(instanceData.reconnectTimer);
      instanceData.reconnectTimer = null;
    }
  }

  /**
   * Safely detaches all listeners and closes an existing socket without triggering loops.
   * @private
   */
  async _teardownSocket(instanceData, { logout = false } = {}) {
    if (!instanceData) return;
    this._clearReconnectTimer(instanceData);

    const sock = instanceData.sock;
    instanceData.sock = null;
    instanceData.socketId = -1; // invalidate any late events from old socket

    if (!sock) return;

    try {
      if (sock.ev && typeof sock.ev.removeAllListeners === 'function') {
        sock.ev.removeAllListeners('connection.update');
        sock.ev.removeAllListeners('creds.update');
        sock.ev.removeAllListeners('messages.upsert');
      }
    } catch {
      // ignore listener cleanup errors
    }

    if (logout && typeof sock.logout === 'function') {
      let timer;
      try {
        await Promise.race([
          Promise.resolve().then(() => sock.logout()),
          new Promise((resolve) => {
            timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS);
          })
        ]);
      } catch {
        // ignore logout failure if socket is already closed
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    try {
      if (typeof sock.end === 'function') {
        sock.end(undefined);
      }
    } catch {
      // ignore close errors
    }
  }

  /**
   * Loads all previously registered WhatsApp instances from PostgreSQL and initiates
   * staggered reconnection without blocking HTTP server startup.
   */
  async loadSavedInstances() {
    if (this.isShuttingDown) return;

    let keys = [];
    try {
      keys = await this.authStore.listRegisteredInstances();
    } catch (error) {
      console.error('[Baileys] Failed to load saved instances from PostgreSQL:', error?.message || error);
      return;
    }

    if (keys.length === 0) {
      console.log('[Baileys] No registered WhatsApp sessions found in PostgreSQL.');
      return;
    }

    console.log(`[Baileys] Restoring ${keys.length} registered WhatsApp session(s) from PostgreSQL...`);
    for (let i = 0; i < keys.length; i++) {
      if (this.isShuttingDown) break;
      const key = keys[i];
      try {
        console.log(`[Baileys] Loading saved instance: ${key}`);
        await this.initInstance(key);
      } catch (err) {
        console.error(`[Baileys] Error restoring instance "${key}":`, err?.message || err);
      }
      if (i < keys.length - 1 && this.staggerMs > 0 && !this.isShuttingDown) {
        await new Promise((resolve) => setTimeout(resolve, this.staggerMs));
      }
    }
  }

  /**
   * Initializes (or reconnects) a WhatsApp instance using PostgreSQL-backed auth state.
   * @param {string} key
   * @param {boolean} [force=false]
   * @param {Object} [internalMeta]
   */
  async initInstance(key, force = false, internalMeta = {}) {
    if (this.isShuttingDown) {
      return null;
    }

    const existing = this.instances.get(key);
    if (!force && existing && !existing.isDeleting && existing.status !== 'disconnected') {
      return existing;
    }

    // Preserve retry counters only on internal reconnect calls
    const isInternalReconnect = Boolean(internalMeta.isReconnect);
    const reconnectAttempts = isInternalReconnect ? (existing?.reconnectAttempts ?? 0) : 0;
    const badSessionRetries = isInternalReconnect ? (existing?.badSessionRetries ?? 0) : 0;

    if (existing) {
      await this._teardownSocket(existing, { logout: false });
    }

    const { state, saveCreds } = await this.authStore.useAuthState(key);
    const waVersion = await this._getWaVersion();

    const socketConfig = {
      auth: state,
      logger,
      browser: Browsers.ubuntu('Chrome'),
      keepAliveIntervalMs: 25000,
      connectTimeoutMs: 30000,
      markOnlineOnConnect: false
    };
    if (waVersion) {
      socketConfig.version = waVersion;
    }

    const sock = this.socketFactory(socketConfig);
    const mySocketId = ++this._socketSeq;

    const instanceData = {
      key,
      sock,
      qr: '',
      status: 'connecting',
      reconnectTimer: null,
      reconnectAttempts,
      badSessionRetries,
      isDeleting: false,
      isRegistered: Boolean(state?.creds?.registered),
      socketId: mySocketId
    };

    this.instances.set(key, instanceData);

    sock.ev.on('creds.update', async () => {
      if (instanceData.socketId !== mySocketId || instanceData.isDeleting) return;
      instanceData.isRegistered = Boolean(state?.creds?.registered);
      try {
        await saveCreds();
      } catch (err) {
        console.error(`[Baileys] Failed to persist creds for "${key}":`, err?.message || err);
      }
    });

    sock.ev.on('connection.update', async (update) => {
      // Guard against stale events from replaced, deleted, or shutting-down sockets
      if (instanceData.socketId !== mySocketId || instanceData.isDeleting || this.isShuttingDown) {
        return;
      }

      const { connection, lastDisconnect, qr } = update || {};

      if (qr) {
        console.log(`[Baileys] QR Code generated for instance: ${key}`);
        instanceData.qr = qr;
        instanceData.status = 'qr_ready';
        this.eventBus.emit(SESSION_EVENTS.QR_READY, { instanceKey: key, qr });
        this.authStore.updateInstanceMeta(key, { status: 'qr_ready' }).catch(() => {});
      }

      if (connection === 'open') {
        instanceData.status = 'connected';
        instanceData.qr = '';
        instanceData.reconnectAttempts = 0;
        instanceData.badSessionRetries = 0;
        instanceData.isRegistered = true;
        this._clearReconnectTimer(instanceData);

        console.log(`[Baileys] Instance "${key}" connected.`);
        this.authStore.updateInstanceMeta(key, {
          status: 'connected',
          registered: true,
          lastDisconnectCode: null
        }).catch(() => {});

        this.eventBus.emit(SESSION_EVENTS.CONNECTED, { instanceKey: key });
        return;
      }

      if (connection === 'close') {
        instanceData.qr = '';
        const decision = classifyDisconnect(lastDisconnect, {
          isRegistered: instanceData.isRegistered || Boolean(state?.creds?.registered),
          badSessionRetries: instanceData.badSessionRetries
        });

        console.log(
          `[Baileys] Instance "${key}" closed (code=${decision.statusCode}, reason=${decision.reason}, action=${decision.action}).`
        );

        if (decision.action === 'purge_and_stop') {
          instanceData.status = 'disconnected';
          await this._teardownSocket(instanceData, { logout: false });
          this.instances.delete(key);
          try {
            await this.authStore.deleteInstance(key);
          } catch (err) {
            console.error(`[Baileys] Error purging auth state for "${key}":`, err?.message || err);
          }
          this.eventBus.emit(SESSION_EVENTS.LOGGED_OUT, {
            instanceKey: key,
            statusCode: decision.statusCode,
            reason: decision.reason
          });
          return;
        }

        if (decision.action === 'stop') {
          instanceData.status = 'disconnected';
          await this._teardownSocket(instanceData, { logout: false });
          this.authStore.updateInstanceMeta(key, {
            status: 'disconnected',
            lastDisconnectCode: decision.statusCode
          }).catch(() => {});
          this.eventBus.emit(SESSION_EVENTS.DISCONNECTED, {
            instanceKey: key,
            statusCode: decision.statusCode,
            willReconnect: false
          });
          return;
        }

        // decision.action === 'reconnect'
        if (decision.isBadSessionRetry) {
          instanceData.badSessionRetries += 1;
        }

        if (decision.countAsRetry) {
          instanceData.reconnectAttempts += 1;
        }

        if (decision.countAsRetry && instanceData.reconnectAttempts > this.maxReconnectAttempts) {
          console.warn(
            `[Baileys] Instance "${key}" exceeded max reconnect attempts (${this.maxReconnectAttempts}). Stopping cycle.`
          );
          instanceData.status = 'disconnected';
          await this._teardownSocket(instanceData, { logout: false });
          this.authStore.updateInstanceMeta(key, {
            status: 'disconnected',
            lastDisconnectCode: decision.statusCode
          }).catch(() => {});
          this.eventBus.emit(SESSION_EVENTS.DISCONNECTED, {
            instanceKey: key,
            statusCode: decision.statusCode,
            willReconnect: false
          });
          return;
        }

        const delayMs = decision.delayMs ?? computeReconnectDelay(
          instanceData.reconnectAttempts,
          this.baseReconnectMs,
          this.maxReconnectMs,
          this.jitterMaxMs
        );

        instanceData.status = 'connecting';
        this.authStore.updateInstanceMeta(key, {
          status: 'connecting',
          lastDisconnectCode: decision.statusCode
        }).catch(() => {});

        this.eventBus.emit(SESSION_EVENTS.DISCONNECTED, {
          instanceKey: key,
          statusCode: decision.statusCode,
          willReconnect: true
        });

        this._clearReconnectTimer(instanceData);
        console.log(
          `[Baileys] Scheduling reconnect for "${key}" in ${delayMs}ms (attempt ${instanceData.reconnectAttempts}/${this.maxReconnectAttempts}).`
        );
        instanceData.reconnectTimer = setTimeout(() => {
          instanceData.reconnectTimer = null;
          if (instanceData.isDeleting || this.isShuttingDown || this.instances.get(key) !== instanceData) {
            return;
          }
          this.initInstance(key, true, { isReconnect: true }).catch((err) => {
            console.error(`[Baileys] Reconnect error for "${key}":`, err?.message || err);
          });
        }, delayMs);
      }
    });

    // Incoming message listener — emits on SessionEventBus and invokes legacy callback if registered
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (instanceData.socketId !== mySocketId || instanceData.isDeleting || this.isShuttingDown) return;
      if (type !== 'notify') return;

      for (const msg of messages || []) {
        if (!msg.message || msg.key?.fromMe) continue;
        if (msg.key?.remoteJid?.endsWith('@g.us')) continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          null;
        if (!text) continue;

        const pushName = msg.pushName || null;
        const senderJid = msg.key.remoteJid;

        this.eventBus.emit(SESSION_EVENTS.MESSAGE_INCOMING, {
          instanceKey: key,
          senderJid,
          text,
          pushName
        });

        if (this.onMessageReceived) {
          try {
            this.onMessageReceived(key, senderJid, text, pushName);
          } catch (err) {
            console.error(`[Baileys] Error in onMessageReceived callback for "${key}":`, err?.message || err);
          }
        }
      }
    });

    return instanceData;
  }

  getInstance(key) {
    return this.instances.get(key);
  }

  getInstanceStatus(key) {
    return this.instances.get(key)?.status || 'not_found';
  }

  async sendMessage(key, to, message) {
    const instance = this.instances.get(key);
    if (!instance || instance.status !== 'connected' || !instance.sock) {
      throw new Error(`Instance ${key} is not connected`);
    }

    // WhatsApp IDs are typically phone@s.whatsapp.net
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`;
    return await instance.sock.sendMessage(jid, { text: message });
  }

  listInstances() {
    const result = [];
    for (const [key, data] of this.instances.entries()) {
      result.push({
        instance_key: key,
        status: data.status,
        qr: data.qr
      });
    }
    return result;
  }

  async verifyConnection(key) {
    const instance = this.instances.get(key);
    if (!instance || instance.status !== 'connected') {
      return false;
    }
    try {
      if (instance.sock && instance.sock.user && instance.sock.user.id) {
        await instance.sock.presenceSubscribe(instance.sock.user.id);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Verify connection error:', error);
      return false;
    }
  }

  async deleteInstance(key) {
    const instance = this.instances.get(key);
    if (instance) {
      instance.isDeleting = true;
      this._clearReconnectTimer(instance);
      this.instances.delete(key);
      await this._teardownSocket(instance, { logout: true });
    }

    try {
      await this.authStore.deleteInstance(key);
    } catch (err) {
      console.error(`[Baileys] Error deleting persisted session for "${key}":`, err?.message || err);
    }

    // Best-effort cleanup of any legacy local auth_info folder
    const legacyFolder = path.join(process.cwd(), 'auth_info', key);
    if (fs.existsSync(legacyFolder)) {
      try {
        fs.rmSync(legacyFolder, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  }

  /**
   * Graceful shutdown for Render SIGTERM/SIGINT:
   * - Stops all reconnect timers
   * - Closes WebSockets WITHOUT calling logout() (preserving WhatsApp sessions)
   * - Flushes pending PostgreSQL auth-state writes
   */
  async shutdown() {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;
    console.log(`[Baileys] Gracefully closing ${this.instances.size} instance(s) without logout...`);

    const teardowns = [];
    for (const instance of this.instances.values()) {
      teardowns.push(this._teardownSocket(instance, { logout: false }));
    }
    await Promise.allSettled(teardowns);
    await this.authStore.flushPendingWrites(8000);
    console.log('[Baileys] All sockets closed and pending auth writes flushed.');
  }
}
