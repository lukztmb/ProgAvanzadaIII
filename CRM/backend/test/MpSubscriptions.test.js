import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { Subscription } from '../src/domain/entities/Subscription.js';
import { MpSubscriptionService } from '../src/infrastructure/payments/MpSubscriptionService.js';
import { CreatePreapprovalPlan } from '../src/application/usecases/CreatePreapprovalPlan.js';
import { CancelMpSubscription } from '../src/application/usecases/CancelMpSubscription.js';
import { ProcessMpSubscriptionWebhook } from '../src/application/usecases/ProcessMpSubscriptionWebhook.js';

test('Subscription Entity - Validation and Instantiation', () => {
  // Valid entity
  const sub = new Subscription({
    id: 1,
    clientId: 42,
    mpPreapprovalPlanId: 'plan_123',
    mpPreapprovalId: 'preapp_456',
    status: 'authorized',
    reason: 'Plan Mensual CRM',
    amount: 15000,
    frequency: 1,
    frequencyType: 'months',
    initPoint: 'https://mercadopago.com/init/plan_123',
    externalReference: '42'
  });

  assert.strictEqual(sub.id, 1);
  assert.strictEqual(sub.clientId, 42);
  assert.strictEqual(sub.status, 'authorized');
  assert.strictEqual(sub.amount, 15000);
  assert.strictEqual(sub.frequencyType, 'months');
  assert.strictEqual(sub.externalReference, '42');

  // Invalid ID
  assert.throws(() => new Subscription({
    id: 0,
    clientId: 42,
    reason: 'Test',
    amount: 100,
    externalReference: '42'
  }), /positive integer/);

  // Invalid Client ID
  assert.throws(() => new Subscription({
    id: 1,
    clientId: -5,
    reason: 'Test',
    amount: 100,
    externalReference: '42'
  }), /positive integer/);

  // Invalid Status
  assert.throws(() => new Subscription({
    id: 1,
    clientId: 42,
    status: 'non_existent_status',
    reason: 'Test',
    amount: 100,
    externalReference: '42'
  }), /status/);

  // Invalid Amount (<= 0)
  assert.throws(() => new Subscription({
    id: 1,
    clientId: 42,
    reason: 'Test',
    amount: 0,
    externalReference: '42'
  }), /amount/);

  // Invalid Frequency Type
  assert.throws(() => new Subscription({
    id: 1,
    clientId: 42,
    reason: 'Test',
    amount: 100,
    frequencyType: 'years',
    externalReference: '42'
  }), /frequencyType/);
});

test('MpSubscriptionService - Webhook HMAC-SHA256 Signature Validation', () => {
  const secret = 'test_webhook_secret_12345';
  const service = new MpSubscriptionService({
    accessToken: 'TEST-TOKEN-123',
    webhookSecret: secret
  });

  const dataId = '99887766';
  const requestId = 'req-abc-xyz-123';
  const ts = '1728654321';

  // Construct valid signature
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(manifest);
  const v1 = hmac.digest('hex');

  const validHeaders = {
    'x-signature': `ts=${ts},v1=${v1}`,
    'x-request-id': requestId
  };
  const validBody = {
    data: { id: dataId },
    type: 'subscription_preapproval'
  };

  // 1. Should validate correct signature
  assert.strictEqual(service.validateWebhookSignature(validHeaders, validBody), true);

  // 2. Should reject tampered signature
  const tamperedHeaders = {
    'x-signature': `ts=${ts},v1=${v1.slice(0, -2)}aa`,
    'x-request-id': requestId
  };
  assert.strictEqual(service.validateWebhookSignature(tamperedHeaders, validBody), false);

  // 3. Should reject missing headers (fail-closed)
  assert.strictEqual(service.validateWebhookSignature({}, validBody), false);
  assert.strictEqual(service.validateWebhookSignature(validHeaders, {}), false);

  // 4. Should operate in Direct-API verification mode when webhookSecret is omitted / null
  const apiKeyOnlyService = new MpSubscriptionService({
    accessToken: 'TEST-TOKEN-ONLY'
  });
  assert.strictEqual(apiKeyOnlyService.webhookSecret, null);
  assert.strictEqual(apiKeyOnlyService.validateWebhookSignature({}, validBody), true);
  assert.strictEqual(apiKeyOnlyService.validateWebhookSignature({}, {}), false);
});

test('CancelMpSubscription Use Case - Cancel and Pause Lifecycle', async () => {
  let subRecord = {
    id: 7,
    clientId: 10,
    mpPreapprovalPlanId: 'plan_777',
    mpPreapprovalId: 'preapp_777',
    status: 'authorized',
    reason: 'Abono Mensual',
    amount: 12000,
    externalReference: '10'
  };

  const mockSubscriptionRepo = {
    findById: async (id) => (id === 7 ? subRecord : null),
    update: async (id, data) => {
      subRecord = { ...subRecord, ...data };
      return subRecord;
    }
  };

  let mpUpdatedWith = null;
  const mockMpService = {
    updatePreapprovalStatus: async (preapprovalId, status) => {
      mpUpdatedWith = { preapprovalId, status };
      return { id: preapprovalId, status };
    }
  };

  const cancelUC = new CancelMpSubscription(mockSubscriptionRepo, mockMpService);

  // Pause subscription
  const pauseRes = await cancelUC.execute({ subscriptionId: 7, status: 'paused' });
  assert.strictEqual(pauseRes.changed, true);
  assert.strictEqual(pauseRes.subscription.status, 'paused');
  assert.deepStrictEqual(mpUpdatedWith, { preapprovalId: 'preapp_777', status: 'paused' });

  // Cancel subscription
  const cancelRes = await cancelUC.execute({ subscriptionId: 7, status: 'cancelled' });
  assert.strictEqual(cancelRes.changed, true);
  assert.strictEqual(cancelRes.subscription.status, 'cancelled');
  assert.deepStrictEqual(mpUpdatedWith, { preapprovalId: 'preapp_777', status: 'cancelled' });
});

test('CreatePreapprovalPlan Use Case - Execution and Persistence', async () => {
  const mockClient = { id: 10, name: 'Empresa Test', email: 'test@empresa.com' };

  const mockClientRepo = {
    findById: async (id) => (id === 10 ? mockClient : null)
  };

  let createdRecord = null;
  const mockSubscriptionRepo = {
    create: async (data) => {
      createdRecord = { id: 1, ...data };
      return createdRecord;
    }
  };

  const mockMpService = {
    createPreapprovalPlan: async ({ amount, reason, externalReference }) => ({
      planId: 'plan_mp_999',
      initPoint: 'https://www.mercadopago.com/init/plan_mp_999'
    })
  };

  const useCase = new CreatePreapprovalPlan(mockSubscriptionRepo, mockClientRepo, mockMpService);

  const result = await useCase.execute({
    clientId: 10,
    amount: 25000,
    reason: 'Suscripción Mensual Pro'
  });

  assert.strictEqual(result.initPoint, 'https://www.mercadopago.com/init/plan_mp_999');
  assert.strictEqual(result.subscription.clientId, 10);
  assert.strictEqual(result.subscription.amount, 25000);
  assert.strictEqual(result.subscription.status, 'pending');
  assert.strictEqual(result.subscription.mpPreapprovalPlanId, 'plan_mp_999');

  // Client not found throws
  await assert.rejects(
    () => useCase.execute({ clientId: 9999, amount: 100, reason: 'Fail' }),
    /Client not found/
  );
});

test('ProcessMpSubscriptionWebhook - Preapproval & Payment Handlers with Idempotency', async () => {
  let subInDb = {
    id: 5,
    clientId: 10,
    mpPreapprovalId: 'preapp_111',
    externalReference: '10',
    status: 'pending',
    reason: 'Plan CRM'
  };

  const mockSubRepo = {
    findByMpPreapprovalId: async (id) => (id === 'preapp_111' ? subInDb : null),
    findByExternalReference: async (ref) => (ref === '10' ? subInDb : null),
    update: async (id, data) => {
      subInDb = { ...subInDb, ...data };
      return subInDb;
    }
  };

  let createdTxn = null;
  const mockTxnRepo = {
    findByIdempotencyKey: async () => null,
    create: async (data) => {
      createdTxn = { id: 101, ...data };
      return createdTxn;
    }
  };

  const mockClientRepo = {
    findById: async () => ({ id: 10, name: 'Lucas' })
  };

  const mockMpService = {
    validateWebhookSignature: () => true,
    getPreapproval: async () => ({
      status: 'authorized',
      externalReference: '10'
    }),
    getPaymentDetails: async () => ({
      status: 'approved',
      amount: 15000,
      externalReference: '10'
    })
  };

  let notificationSent = false;
  const mockNotification = {
    notifyPaymentResult: async () => { notificationSent = true; }
  };

  const webhookUC = new ProcessMpSubscriptionWebhook(
    mockSubRepo,
    mockTxnRepo,
    mockClientRepo,
    mockMpService,
    mockNotification
  );

  // 1. Handle preapproval event (pending -> authorized)
  const res1 = await webhookUC.execute({
    headers: {},
    body: { type: 'preapproval', data: { id: 'preapp_111' } }
  });
  assert.strictEqual(res1.processed, true);
  assert.strictEqual(subInDb.status, 'authorized');

  // 2. Idempotency check: duplicate preapproval webhook should skip
  const res2 = await webhookUC.execute({
    headers: {},
    body: { type: 'preapproval', data: { id: 'preapp_111' } }
  });
  assert.strictEqual(res2.processed, false);
  assert.match(res2.detail, /Already in status/);

  // 3. Handle recurring payment event
  const res3 = await webhookUC.execute({
    headers: {},
    body: { type: 'payment', data: { id: 'pay_777' } }
  });
  assert.strictEqual(res3.processed, true);
  assert.strictEqual(subInDb.lastPaymentStatus, 'approved');
  assert.strictEqual(createdTxn.status, 'approved');
  assert.strictEqual(createdTxn.type, 'subscription');
  assert.strictEqual(notificationSent, true);
});
