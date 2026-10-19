import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AutoReplyRule } from '../src/domain/entities/AutoReplyRule.js';

test('AutoReplyRule Entity Validation', () => {
  // 1. Valid rule with keyword type — should create successfully
  const r1 = new AutoReplyRule({
    id: 1,
    name: 'Greeting',
    instanceKey: 'instance_1',
    triggerType: 'keyword',
    trigger: 'hola',
    templateId: 1,
    status: 'active',
    createdAt: '14/09/2026'
  });
  assert.strictEqual(r1.triggerType, 'keyword');
  assert.strictEqual(r1.trigger, 'hola');

  // 2. Valid rule with regex type — should create successfully
  const r2 = new AutoReplyRule({
    id: 2,
    name: 'Price Inquiry',
    instanceKey: 'instance_1',
    triggerType: 'regex',
    trigger: '(precio|costo)',
    templateId: 2,
    status: 'active',
    createdAt: '14/09/2026'
  });
  assert.strictEqual(r2.triggerType, 'regex');

  // 3. Valid rule with paused status — should accept 'paused' as initial status
  const r3 = new AutoReplyRule({
    id: 3,
    name: 'Paused Rule',
    instanceKey: 'instance_1',
    triggerType: 'keyword',
    trigger: 'chau',
    templateId: 3,
    status: 'paused',
    createdAt: '14/09/2026'
  });
  assert.strictEqual(r3.status, 'paused');

  // 4. Invalid id (negative, zero, non-integer) — should throw
  assert.throws(() => new AutoReplyRule({ id: 0, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /positive integer/);
  assert.throws(() => new AutoReplyRule({ id: -1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /positive integer/);

  // 5. Empty name — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: '', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /non-empty string/);

  // 6. Name exceeding 60 chars — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A'.repeat(61), instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /cannot exceed 60 characters/);

  // 7. Empty instanceKey — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: ' ', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /non-empty string/);

  // 8. Invalid triggerType (not 'keyword' or 'regex') — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'other', trigger: 't', templateId: 1, status: 'active', createdAt: 'date' }), /"keyword" or "regex"/);

  // 9. Empty trigger — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: '', templateId: 1, status: 'active', createdAt: 'date' }), /non-empty string/);

  // 10. Invalid regex trigger (e.g. '[invalid') — should throw with descriptive message
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'regex', trigger: '[invalid', templateId: 1, status: 'active', createdAt: 'date' }), /not a valid regex:/);

  // 11. Invalid templateId (negative, zero) — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 0, status: 'active', createdAt: 'date' }), /positive integer/);

  // 12. Invalid status (not 'active' or 'paused') — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'unknown', createdAt: 'date' }), /"active" or "paused"/);

  // 13. Empty createdAt — should throw
  assert.throws(() => new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 't', templateId: 1, status: 'active', createdAt: '  ' }), /non-empty string/);
});
