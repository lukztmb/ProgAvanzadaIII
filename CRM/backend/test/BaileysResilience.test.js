import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DisconnectReason } from '@whiskeysockets/baileys';
import {
  BaileysClient,
  classifyDisconnect,
  computeReconnectDelay
} from '../src/infrastructure/baileys/BaileysClient.js';
import { PgBaileysAuthStore } from '../src/infrastructure/baileys/PgBaileysAuthStore.js';
import { SessionEventBus, SESSION_EVENTS } from '../src/infrastructure/baileys/SessionEventBus.js';
import { MessageDispatcher } from '../src/infrastructure/services/MessageDispatcher.js';
import { AutoReplyService } from '../src/infrastructure/services/AutoReplyService.js';
import { BreeScheduler } from '../src/infrastructure/scheduler/BreeScheduler.js';

function createMockPgAuthDb() {
  const instances = new Map();
  const authState = new Map(); // `${instanceKey}::${keyId}` -> json object

  const queryFn = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('INSERT INTO whatsapp_instances')) {
      if (normalized.includes('DO UPDATE SET registered = EXCLUDED.registered')) {
        const [key, registered] = params;
        const existing = instances.get(key) || { instance_key: key, status: 'connecting', registered: false, last_disconnect_code: null };
        instances.set(key, { ...existing, registered: Boolean(registered) });
      } else {
        const [key, status, registered] = params;
        const existing = instances.get(key) || { instance_key: key, status: 'disconnected', registered: false, last_disconnect_code: null };
        instances.set(key, { ...existing, status, registered: existing.registered || Boolean(registered) });
      }
      return { rows: [] };
    }

    if (normalized.startsWith('UPDATE whatsapp_instances')) {
      const key = params[params.length - 1];
      const existing = instances.get(key);
      if (existing) {
        const updated = { ...existing };
        if (normalized.includes('status =')) {
          const m = normalized.match(/status = \$(\d+)/);
          if (m) updated.status = params[Number(m[1]) - 1];
        }
        if (normalized.includes('registered =')) {
          const m = normalized.match(/registered = \$(\d+)/);
          if (m) updated.registered = Boolean(params[Number(m[1]) - 1]);
        }
        if (normalized.includes('last_disconnect_code =')) {
          const m = normalized.match(/last_disconnect_code = \$(\d+)/);
          if (m) updated.last_disconnect_code = params[Number(m[1]) - 1];
        }
        instances.set(key, updated);
      }
      return { rows: [] };
    }

    if (normalized.startsWith('SELECT instance_key, status, registered')) {
      const rows = Array.from(instances.values()).filter((r) => r.registered);
      return { rows };
    }

    if (normalized.startsWith('DELETE FROM whatsapp_instances')) {
      const [key] = params;
      instances.delete(key);
      for (const k of Array.from(authState.keys())) {
        if (k.startsWith(`${key}::`)) authState.delete(k);
      }
      return { rows: [] };
    }

    if (normalized.startsWith('SELECT data FROM whatsapp_auth_state')) {
      const [key, keyId] = params;
      const val = authState.get(`${key}::${keyId}`);
      return { rows: val !== undefined ? [{ data: val }] : [] };
    }

    if (normalized.startsWith('SELECT key_id, data FROM whatsapp_auth_state')) {
      const [key, keyIds] = params;
      const rows = [];
      for (const kid of keyIds) {
        const val = authState.get(`${key}::${kid}`);
        if (val !== undefined) rows.push({ key_id: kid, data: val });
      }
      return { rows };
    }

    if (normalized.startsWith('INSERT INTO whatsapp_auth_state') && normalized.includes('UNNEST')) {
      const [key, keyIds, jsonStrings] = params;
      for (let i = 0; i < keyIds.length; i++) {
        authState.set(`${key}::${keyIds[i]}`, JSON.parse(jsonStrings[i]));
      }
      return { rows: [] };
    }

    if (normalized.startsWith('INSERT INTO whatsapp_auth_state')) {
      const [key, keyId, jsonString] = params;
      authState.set(`${key}::${keyId}`, JSON.parse(jsonString));
      return { rows: [] };
    }

    if (normalized.startsWith('DELETE FROM whatsapp_auth_state')) {
      const [key, keyIds] = params;
      for (const kid of keyIds) {
        authState.delete(`${key}::${kid}`);
      }
      return { rows: [] };
    }

    throw new Error(`Unhandled mock SQL: ${normalized}`);
  };

  return { queryFn, instances, authState };
}

function createMockSocket() {
  const ev = new EventEmitter();
  const sock = {
    ev,
    user: { id: '5491112345678@s.whatsapp.net' },
    sentMessages: [],
    logoutCalled: 0,
    endCalled: 0,
    async sendMessage(jid, payload) {
      this.sentMessages.push({ jid, payload });
      return { key: { id: `msg-${this.sentMessages.length}` } };
    },
    async logout() {
      this.logoutCalled += 1;
    },
    end() {
      this.endCalled += 1;
    }
  };
  return sock;
}

test('classifyDisconnect handles all Baileys 7.x DisconnectReason codes deterministically', () => {
  // Remote logout (401)
  assert.deepStrictEqual(
    classifyDisconnect({ error: { output: { statusCode: DisconnectReason.loggedOut } } }),
    { action: 'purge_and_stop', reason: 'logged_out', statusCode: 401 }
  );

  // Explicit device_removed stream error
  assert.deepStrictEqual(
    classifyDisconnect({
      error: {
        output: { statusCode: 401 },
        data: { attrs: { type: 'device_removed' } }
      }
    }),
    { action: 'purge_and_stop', reason: 'device_removed', statusCode: 401 }
  );

  // Forbidden (403) & 419 & multideviceMismatch (411)
  for (const code of [403, 419, DisconnectReason.multideviceMismatch]) {
    const res = classifyDisconnect({ error: { output: { statusCode: code } } });
    assert.strictEqual(res.action, 'purge_and_stop');
  }

  // Connection replaced (440) -> stop WITHOUT purging
  assert.deepStrictEqual(
    classifyDisconnect({ error: { output: { statusCode: DisconnectReason.connectionReplaced } } }),
    { action: 'stop', reason: 'connection_replaced', statusCode: 440 }
  );

  // Bad session (500) -> 1st retries once, 2nd purges and stops
  const firstBad = classifyDisconnect(
    { error: { output: { statusCode: DisconnectReason.badSession } } },
    { badSessionRetries: 0 }
  );
  assert.strictEqual(firstBad.action, 'reconnect');
  assert.strictEqual(firstBad.isBadSessionRetry, true);

  const secondBad = classifyDisconnect(
    { error: { output: { statusCode: DisconnectReason.badSession } } },
    { badSessionRetries: 1 }
  );
  assert.strictEqual(secondBad.action, 'purge_and_stop');

  // QR timeout on unregistered session -> purge & stop
  const qrTimeout = classifyDisconnect(
    { error: { output: { statusCode: DisconnectReason.timedOut }, message: 'QR refs attempts ended' } },
    { isRegistered: false }
  );
  assert.strictEqual(qrTimeout.action, 'purge_and_stop');
  assert.strictEqual(qrTimeout.reason, 'qr_timeout');

  // Restart required (515) -> fast reconnect, does NOT consume retry counter
  const restart = classifyDisconnect({ error: { output: { statusCode: DisconnectReason.restartRequired } } });
  assert.strictEqual(restart.action, 'reconnect');
  assert.strictEqual(restart.delayMs, 500);
  assert.strictEqual(restart.countAsRetry, false);

  // Transient disconnect (428 / null-safe undefined lastDisconnect)
  assert.strictEqual(classifyDisconnect(undefined).action, 'reconnect');
  assert.strictEqual(
    classifyDisconnect({ error: { output: { statusCode: DisconnectReason.connectionClosed } } }).action,
    'reconnect'
  );
});

test('computeReconnectDelay grows exponentially and respects max cap', () => {
  assert.strictEqual(computeReconnectDelay(1, 2000, 60000, 0), 2000);
  assert.strictEqual(computeReconnectDelay(2, 2000, 60000, 0), 4000);
  assert.strictEqual(computeReconnectDelay(3, 2000, 60000, 0), 8000);
  assert.strictEqual(computeReconnectDelay(6, 2000, 60000, 0), 60000);
  const withJitter = computeReconnectDelay(1, 2000, 60000, 1000, () => 0.5);
  assert.strictEqual(withJitter, 2500);
});

test('PgBaileysAuthStore persists and revives creds & keys with BufferJSON across cold restarts', async () => {
  const mockDb = createMockPgAuthDb();
  const store = new PgBaileysAuthStore({ queryFn: mockDb.queryFn });

  const { state, saveCreds } = await store.useAuthState('empresa-1');
  state.creds.registered = true;
  state.creds.me = { id: '5491199999999@s.whatsapp.net', name: 'Test' };
  await saveCreds();

  const rawBuf = Buffer.from([1, 2, 3, 4, 255]);
  await state.keys.set({
    'pre-key': {
      '1': { public: rawBuf, private: Buffer.from([9, 8, 7]) }
    }
  });

  // Simulate cold start with fresh store instance against same DB
  const storeAfterRestart = new PgBaileysAuthStore({ queryFn: mockDb.queryFn });
  const registeredList = await storeAfterRestart.listRegisteredInstances();
  assert.deepStrictEqual(registeredList, ['empresa-1']);

  const reloaded = await storeAfterRestart.useAuthState('empresa-1');
  assert.strictEqual(reloaded.state.creds.registered, true);
  assert.strictEqual(reloaded.state.creds.me.id, '5491199999999@s.whatsapp.net');
  assert.ok(Buffer.isBuffer(reloaded.state.creds.noiseKey.public));

  const keys = await reloaded.state.keys.get('pre-key', ['1', 'missing']);
  assert.ok(Buffer.isBuffer(keys['1'].public));
  assert.deepStrictEqual(keys['1'].public, rawBuf);
  assert.strictEqual(keys.missing, null);

  await storeAfterRestart.deleteInstance('empresa-1');
  assert.deepStrictEqual(await storeAfterRestart.listRegisteredInstances(), []);
});

test('BaileysClient stops reconnect loop, purges DB, and clears AutoReply cache on remote logout (401)', async () => {
  const mockDb = createMockPgAuthDb();
  const store = new PgBaileysAuthStore({ queryFn: mockDb.queryFn });
  const eventBus = new SessionEventBus();
  const sockets = [];

  const client = new BaileysClient({
    authStore: store,
    eventBus,
    socketFactory: () => {
      const s = createMockSocket();
      sockets.push(s);
      return s;
    },
    fetchVersionFn: async () => ({ version: [2, 3000, 1] }),
    baseReconnectMs: 20,
    jitterMaxMs: 0
  });

  const autoReply = new AutoReplyService(client, { findAll: async () => [] }, {}, {});
  autoReply.activeRulesCache.set('inst-a', [{ id: 1, instanceKey: 'inst-a' }]);
  autoReply.bindToEventBus(eventBus);

  let loggedOutEvent = null;
  eventBus.on(SESSION_EVENTS.LOGGED_OUT, (e) => {
    loggedOutEvent = e;
  });

  await client.initInstance('inst-a');
  sockets[0].ev.emit('connection.update', { connection: 'open' });
  await new Promise((r) => setTimeout(r, 10));
  assert.strictEqual(client.getInstanceStatus('inst-a'), 'connected');

  // Phone unlinks session -> 401 loggedOut
  sockets[0].ev.emit('connection.update', {
    connection: 'close',
    lastDisconnect: { error: { output: { statusCode: DisconnectReason.loggedOut } } }
  });

  await new Promise((r) => setTimeout(r, 60));

  assert.strictEqual(sockets.length, 1, 'Must NOT attempt any reconnection after 401');
  assert.strictEqual(client.getInstance('inst-a'), undefined);
  assert.strictEqual(mockDb.instances.has('inst-a'), false, 'Auth row must be purged from DB');
  assert.strictEqual(autoReply.activeRulesCache.has('inst-a'), false, 'AutoReply cache must be cleared');
  assert.strictEqual(loggedOutEvent?.instanceKey, 'inst-a');
});

test('BaileysClient deleteInstance cancels pending reconnect and prevents resurrection', async () => {
  const mockDb = createMockPgAuthDb();
  const store = new PgBaileysAuthStore({ queryFn: mockDb.queryFn });
  const sockets = [];

  const client = new BaileysClient({
    authStore: store,
    socketFactory: () => {
      const s = createMockSocket();
      sockets.push(s);
      return s;
    },
    fetchVersionFn: async () => ({ version: [2, 3000, 1] }),
    baseReconnectMs: 40,
    jitterMaxMs: 0
  });

  await client.initInstance('inst-del');
  // Simulate transient disconnect scheduling a reconnect in 40ms
  sockets[0].ev.emit('connection.update', {
    connection: 'close',
    lastDisconnect: { error: { output: { statusCode: DisconnectReason.connectionClosed } } }
  });

  await client.deleteInstance('inst-del');
  // Even if old socket emits late close, it must be ignored
  sockets[0].ev.emit('connection.update', {
    connection: 'close',
    lastDisconnect: { error: { output: { statusCode: DisconnectReason.connectionClosed } } }
  });

  await new Promise((r) => setTimeout(r, 100));
  assert.strictEqual(sockets.length, 1, 'Deleted instance must never be resurrected');
  assert.strictEqual(client.getInstance('inst-del'), undefined);
  assert.strictEqual(sockets[0].logoutCalled, 1);
});

test('BaileysClient shutdown closes sockets WITHOUT logout so sessions survive Render suspension', async () => {
  const mockDb = createMockPgAuthDb();
  const store = new PgBaileysAuthStore({ queryFn: mockDb.queryFn });
  const sockets = [];

  const client = new BaileysClient({
    authStore: store,
    socketFactory: () => {
      const s = createMockSocket();
      sockets.push(s);
      return s;
    },
    fetchVersionFn: async () => ({ version: [2, 3000, 1] })
  });

  await client.initInstance('inst-render');
  sockets[0].ev.emit('connection.update', { connection: 'open' });
  await new Promise((r) => setTimeout(r, 10));

  await client.shutdown();

  assert.strictEqual(sockets[0].logoutCalled, 0, 'Graceful shutdown must NEVER call logout()');
  assert.strictEqual(sockets[0].endCalled, 1, 'Graceful shutdown must close WebSocket cleanly');
  assert.strictEqual(mockDb.instances.has('inst-render'), true, 'Persisted session must stay in DB');
});

test('MessageDispatcher buffers messages during connecting state, drains on open, and fails fast on loggedOut', async () => {
  const eventBus = new SessionEventBus();
  let status = 'connecting';
  const sent = [];

  const mockBaileys = {
    eventBus,
    getInstance: (key) => (key === 'main' ? { key, status } : undefined),
    sendMessage: async (key, to, text) => {
      sent.push({ key, to, text });
      return { ok: true };
    }
  };

  const dispatcher = new MessageDispatcher(mockBaileys, { defaultTtlMs: 500 });

  const p1 = dispatcher.send({ instanceKey: 'main', to: '111', text: 'first', mode: 'queued' });
  const p2 = dispatcher.send({ instanceKey: 'main', to: '222', text: 'second', mode: 'queued' });
  assert.strictEqual(dispatcher.getQueueSize('main'), 2);

  // Transition to connected -> drains FIFO
  status = 'connected';
  eventBus.emit(SESSION_EVENTS.CONNECTED, { instanceKey: 'main' });

  await Promise.all([p1, p2]);
  assert.deepStrictEqual(sent.map((m) => m.text), ['first', 'second']);
  assert.strictEqual(dispatcher.getQueueSize('main'), 0);

  // Transition back to connecting, then remote logout -> rejects with INSTANCE_LOGGED_OUT
  status = 'connecting';
  const p3 = dispatcher.send({ instanceKey: 'main', to: '333', text: 'third', mode: 'queued' });
  eventBus.emit(SESSION_EVENTS.LOGGED_OUT, { instanceKey: 'main', statusCode: 401 });

  await assert.rejects(() => p3, (err) => err.code === 'INSTANCE_LOGGED_OUT');
  dispatcher.shutdown();
});

test('BreeScheduler only advances schedule_configs after confirmed WhatsApp send', async () => {
  const updates = [];
  const mockPool = {
    connect: async () => ({
      query: async (sql, params) => {
        updates.push({ sql, params });
        return { rows: [] };
      },
      release: () => {}
    }),
    end: async () => {}
  };

  const mockDispatcher = {
    send: async ({ to }) => {
      if (to === 'fail-num') throw new Error('Instance disconnected');
      return { ok: true };
    }
  };

  const scheduler = new BreeScheduler(null, {
    messageDispatcher: mockDispatcher,
    pool: mockPool
  });

  await scheduler._handleWorkerMessage('message-cron', {
    type: 'send_messages',
    messages: [
      {
        scheduleId: 10,
        instanceKey: 'main',
        number: 'ok-num',
        text: 'Hola',
        newNextSendDate: '10/12/2026',
        lastSentAt: '03/12/2026 09:00:00'
      },
      {
        scheduleId: 11,
        instanceKey: 'main',
        number: 'fail-num',
        text: 'Hola 2',
        newNextSendDate: '10/12/2026',
        lastSentAt: '03/12/2026 09:00:00'
      }
    ]
  });

  assert.strictEqual(updates.length, 1, 'Only the successfully delivered schedule must advance in DB');
  assert.strictEqual(updates[0].params[2], 10);
});
