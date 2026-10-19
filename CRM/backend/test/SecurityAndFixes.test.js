import test from 'node:test';
import assert from 'node:assert';
import express from 'express';
import { InstanceController } from '../src/infrastructure/web/controllers/InstanceController.js';
import { createContactsRouter } from '../src/infrastructure/web/routes/ContactsRouter.js';
import { createClientsRouter } from '../src/infrastructure/web/routes/ClientsRouter.js';
import { createPaymentsRouter } from '../src/infrastructure/web/routes/PaymentsRouter.js';
import { createTemplatesRouter } from '../src/infrastructure/web/routes/TemplatesRouter.js';
import { createSchedulesRouter } from '../src/infrastructure/web/routes/SchedulesRouter.js';
import { createRulesRouter } from '../src/infrastructure/web/routes/RulesRouter.js';
import { createBackupRouter } from '../src/infrastructure/web/routes/BackupRouter.js';

test('1. InstanceController key validation and path traversal prevention', async (t) => {
  const mockBaileys = {
    initCalledWith: null,
    deleteCalledWith: null,
    async initInstance(key) { this.initCalledWith = key; },
    getInstance(key) { return key === 'valid-key_1' ? { status: 'open', qr: 'dummy-qr' } : null; },
    async verifyConnection(key) { return key === 'valid-key_1'; },
    async deleteInstance(key) { this.deleteCalledWith = key; }
  };

  const mockRuleRepo = {
    deletedKey: null,
    async deleteByInstanceKey(key) { this.deletedKey = key; }
  };

  const mockAutoReplyService = {
    clearedKey: null,
    clearRulesForInstance(key) { this.clearedKey = key; }
  };

  function mockReqRes(query = {}) {
    let statusCode = 200;
    let jsonBody = null;
    const req = {
      query,
      baileysClient: mockBaileys,
      ruleRepo: mockRuleRepo,
      autoReplyService: mockAutoReplyService
    };
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        jsonBody = data;
        return this;
      }
    };
    return { req, res, getStatus: () => statusCode, getJson: () => jsonBody };
  }

  const maliciousKeys = [
    '../../../etc/passwd',
    '..\\..\\windows\\system32',
    'foo/bar',
    'foo\\bar',
    'foo.bar',
    'bad key with spaces',
    '',
    'a'.repeat(101)
  ];

  await t.test('delete rejects malicious keys with 400', async () => {
    for (const badKey of maliciousKeys) {
      const { req, res, getStatus, getJson } = mockReqRes({ key: badKey });
      await InstanceController.delete(req, res);
      assert.strictEqual(getStatus(), 400, `Expected 400 for bad key: "${badKey}"`);
      assert.strictEqual(getJson().error, true);
    }
  });

  await t.test('info and verify reject malicious keys with 400', async () => {
    for (const badKey of ['../../etc', 'foo.bar']) {
      const infoMock = mockReqRes({ key: badKey });
      await InstanceController.info(infoMock.req, infoMock.res);
      assert.strictEqual(infoMock.getStatus(), 400);

      const verifyMock = mockReqRes({ key: badKey });
      await InstanceController.verify(verifyMock.req, verifyMock.res);
      assert.strictEqual(verifyMock.getStatus(), 400);
    }
  });

  await t.test('create rejects malicious keys with 400', async () => {
    const { req, res, getStatus } = mockReqRes({ key: '../../traversal' });
    await InstanceController.create(req, res);
    assert.strictEqual(getStatus(), 400);
  });

  await t.test('delete succeeds with valid key, awaits rule deletion and BAILEYS client', async () => {
    const { req, res, getStatus, getJson } = mockReqRes({ key: 'valid-inst-123' });
    await InstanceController.delete(req, res);
    assert.strictEqual(getStatus(), 200);
    assert.strictEqual(getJson().message, 'Instance deleted');
    assert.strictEqual(mockRuleRepo.deletedKey, 'valid-inst-123');
    assert.strictEqual(mockAutoReplyService.clearedKey, 'valid-inst-123');
    assert.strictEqual(mockBaileys.deleteCalledWith, 'valid-inst-123');
  });
});

test('2. Unsafe parseInt validation across all routers', async (t) => {
  const dummyContactRepo = {
    async findAll() { return []; },
    async findById(id) { return { id, name: 'Contact ' + id }; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyScheduleRepo = {
    async findAll() { return []; },
    async findById(id) { return { id, status: 'active' }; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyClientRepo = {
    async findAll() { return []; },
    async findById(id) { return { id, name: 'Client ' + id }; },
    async findByContactId(contactId) { return { id: 1, contactId }; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyTemplateRepo = {
    async findAll() { return []; },
    async findById(id) { return { id, name: 'Template ' + id }; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyRuleRepo = {
    async findAll() { return []; },
    async findById(id) { return { id, name: 'Rule ' + id, instanceKey: 'inst1', templateId: 1 }; },
    async findByTemplateId(id) { return []; },
    async countActiveByInstance() { return 0; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyMethodRepo = {
    async findAll() { return []; },
    async findById(id) { return { id }; },
    async findByClientId(cid) { return []; },
    async update(id, body) { return { id, ...body }; },
    async delete(id) { return true; }
  };
  const dummyTxRepo = {
    async findAll() { return []; },
    async findById(id) { return { id }; },
    async findByClientId(cid) { return []; },
    async findByBatchId(bid) { return []; }
  };
  const dummyBatchRepo = {
    async findAll() { return []; },
    async findById(id) { return { id }; }
  };

  const app = express();
  app.use(express.json());
  app.use('/contacts', createContactsRouter(dummyContactRepo, dummyScheduleRepo));
  app.use('/clients', createClientsRouter(dummyClientRepo));
  app.use('/templates', createTemplatesRouter(dummyTemplateRepo, dummyScheduleRepo, dummyRuleRepo));
  app.use('/schedules', createSchedulesRouter(dummyScheduleRepo, dummyContactRepo, dummyTemplateRepo));
  app.use('/rules', createRulesRouter(null, dummyRuleRepo, dummyTemplateRepo));
  app.use('/payments', createPaymentsRouter(dummyTxRepo, dummyClientRepo, dummyMethodRepo, dummyBatchRepo, null));

  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}`;

  try {
    const invalidIds = ['abc', '0', '-5', 'NaN', 'undefined', 'null'];

    await t.test('ContactsRouter validates ID', async () => {
      for (const badId of invalidIds) {
        const getRes = await fetch(`${baseUrl}/contacts/${badId}`);
        assert.strictEqual(getRes.status, 400);
        const getBody = await getRes.json();
        assert.strictEqual(getBody.error, 'Invalid ID parameter.');

        const putRes = await fetch(`${baseUrl}/contacts/${badId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'test' })
        });
        assert.strictEqual(putRes.status, 400);

        const delRes = await fetch(`${baseUrl}/contacts/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delRes.status, 400);
      }

      const validRes = await fetch(`${baseUrl}/contacts/1`);
      assert.strictEqual(validRes.status, 200);
    });

    await t.test('ClientsRouter validates ID and contactId', async () => {
      for (const badId of invalidIds) {
        const getRes = await fetch(`${baseUrl}/clients/${badId}`);
        assert.strictEqual(getRes.status, 400);

        const byContactRes = await fetch(`${baseUrl}/clients/by-contact/${badId}`);
        assert.strictEqual(byContactRes.status, 400);

        const putRes = await fetch(`${baseUrl}/clients/${badId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'test' })
        });
        assert.strictEqual(putRes.status, 400);

        const delRes = await fetch(`${baseUrl}/clients/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delRes.status, 400);
      }

      const validContactRes = await fetch(`${baseUrl}/clients/by-contact/1`);
      assert.strictEqual(validContactRes.status, 200);
    });

    await t.test('TemplatesRouter validates ID', async () => {
      for (const badId of invalidIds) {
        const putRes = await fetch(`${baseUrl}/templates/${badId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'test' })
        });
        assert.strictEqual(putRes.status, 400);

        const delRes = await fetch(`${baseUrl}/templates/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delRes.status, 400);
      }
    });

    await t.test('SchedulesRouter validates ID', async () => {
      for (const badId of invalidIds) {
        const putRes = await fetch(`${baseUrl}/schedules/${badId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ intervalDays: 10 })
        });
        assert.strictEqual(putRes.status, 400);

        const toggleRes = await fetch(`${baseUrl}/schedules/${badId}/toggle`, { method: 'PATCH' });
        assert.strictEqual(toggleRes.status, 400);

        const delRes = await fetch(`${baseUrl}/schedules/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delRes.status, 400);
      }
    });

    await t.test('RulesRouter validates ID', async () => {
      for (const badId of invalidIds) {
        const getRes = await fetch(`${baseUrl}/rules/${badId}`);
        assert.strictEqual(getRes.status, 400);

        const toggleRes = await fetch(`${baseUrl}/rules/${badId}/toggle`, { method: 'PATCH' });
        assert.strictEqual(toggleRes.status, 400);

        const delRes = await fetch(`${baseUrl}/rules/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delRes.status, 400);
      }
    });

    await t.test('PaymentsRouter validates ID', async () => {
      for (const badId of invalidIds) {
        const getMethodRes = await fetch(`${baseUrl}/payments/methods/${badId}`);
        assert.strictEqual(getMethodRes.status, 400);

        const putMethodRes = await fetch(`${baseUrl}/payments/methods/${badId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        assert.strictEqual(putMethodRes.status, 400);

        const delMethodRes = await fetch(`${baseUrl}/payments/methods/${badId}`, { method: 'DELETE' });
        assert.strictEqual(delMethodRes.status, 400);

        const getTxRes = await fetch(`${baseUrl}/payments/transactions/${badId}`);
        assert.strictEqual(getTxRes.status, 400);

        const getBatchRes = await fetch(`${baseUrl}/payments/batches/${badId}`);
        assert.strictEqual(getBatchRes.status, 400);
      }
    });
  } finally {
    server.close();
  }
});

test('3. BackupRouter export generates CSV from repositories', async (t) => {
  const dummyContactRepo = {
    async findAll() { return [{ id: 1, name: 'Alice, Smith', number: '+1234', info: 'VIP "Client"' }]; }
  };
  const dummyTemplateRepo = {
    async findAll() { return [{ id: 10, name: 'Greeting', template: 'Hello {{name}}!' }]; }
  };
  const dummyScheduleRepo = {
    async findAll() {
      return [{
        id: 100, contactId: 1, instanceKey: 'inst1', intervalDays: 30,
        startDate: '2026-01-01', nextSendDate: '2026-02-01', templateId: 10,
        status: 'active', lastSentAt: null
      }];
    }
  };
  const dummyRuleRepo = {
    async findAll() {
      return [{
        id: 50, name: 'Auto Hello', instanceKey: 'inst1',
        triggerType: 'exact', trigger: 'hola', templateId: 10,
        status: 'active', createdAt: '01/01/2026 10:00:00'
      }];
    }
  };

  const app = express();
  app.use('/backup', createBackupRouter(dummyContactRepo, dummyTemplateRepo, dummyScheduleRepo, dummyRuleRepo));
  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}`;

  try {
    await t.test('GET /backup/export?type=contacts returns correctly formatted RFC 4180 CSV', async () => {
      const res = await fetch(`${baseUrl}/backup/export?type=contacts`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-type'), 'text/csv; charset=utf-8');
      assert.strictEqual(res.headers.get('content-disposition'), 'attachment; filename="contacts.csv"');
      const csv = await res.text();
      assert.ok(csv.startsWith('id,name,number,info\n'));
      assert.ok(csv.includes('"Alice, Smith"'));
      assert.ok(csv.includes('"VIP ""Client"""'));
    });

    await t.test('GET /backup/export?type=all returns multi-section CSV', async () => {
      const res = await fetch(`${baseUrl}/backup/export?type=all`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-disposition'), 'attachment; filename="backup_all.csv"');
      const csv = await res.text();
      assert.ok(csv.includes('# === CONTACTS.CSV ===\n'));
      assert.ok(csv.includes('# === TEMPLATES.CSV ===\n'));
      assert.ok(csv.includes('# === SCHEDULES.CSV ===\n'));
      assert.ok(csv.includes('# === AUTO_REPLY_RULES.CSV ===\n'));
    });

    await t.test('GET /backup/export with missing or invalid type returns 400', async () => {
      const missingRes = await fetch(`${baseUrl}/backup/export`);
      assert.strictEqual(missingRes.status, 400);

      const invalidRes = await fetch(`${baseUrl}/backup/export?type=hack`);
      assert.strictEqual(invalidRes.status, 400);
    });
  } finally {
    server.close();
  }
});
