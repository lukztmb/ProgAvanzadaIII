import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Contact } from '../src/domain/entities/Contact.js';
import { MessageTemplate } from '../src/domain/entities/MessageTemplate.js';
import { ScheduleConfig } from '../src/domain/entities/ScheduleConfig.js';

test('Contact Entity Validation', () => {
  // Valid contact
  const c = new Contact({ id: 1, name: 'Juan Perez', number: '+5491122334455', info: 'VIP' });
  assert.strictEqual(c.name, 'Juan Perez');
  assert.strictEqual(c.number, '5491122334455'); // formatted

  // Invalid ID
  assert.throws(() => new Contact({ id: -1, name: 'A', number: '+5491122334455' }), /positive integer/);
  
  // Invalid Name
  assert.throws(() => new Contact({ id: 1, name: '', number: '+5491122334455' }), /non-empty string/);
  assert.throws(() => new Contact({ id: 1, name: 'A'.repeat(101), number: '+5491122334455' }), /cannot exceed 100 characters/);
  
  // Invalid Phone
  assert.throws(() => new Contact({ id: 1, name: 'A', number: '12345' }), /is invalid/);
  
  // Invalid Info
  assert.throws(() => new Contact({ id: 1, name: 'A', number: '+5491122334455', info: 'A'.repeat(151) }), /cannot exceed 150 characters/);
});

test('MessageTemplate Entity Validation', () => {
  // Valid template
  const t = new MessageTemplate({ id: 1, name: 'Promo', template: 'Hola {{name}}' });
  assert.strictEqual(t.template, 'Hola {{name}}');

  // Invalid ID
  assert.throws(() => new MessageTemplate({ id: 0, name: 'A', template: 'T' }), /positive integer/);

  // Invalid Name
  assert.throws(() => new MessageTemplate({ id: 1, name: 'A'.repeat(61), template: 'T' }), /cannot exceed 60 characters/);

  // Invalid Template
  assert.throws(() => new MessageTemplate({ id: 1, name: 'A', template: 'A'.repeat(301) }), /cannot exceed 300 characters/);
});

test('ScheduleConfig Entity Validation', () => {
  // Valid schedule config
  const s = new ScheduleConfig({
    id: 1,
    contactId: 2,
    instanceKey: 'instance_1',
    intervalDays: 7,
    startDate: '24/08/2026',
    nextSendDate: '24/08/2026',
    templateId: 1,
    status: 'active'
  });
  assert.strictEqual(s.intervalDays, 7);
  assert.strictEqual(s.status, 'active');

  // Invalid status
  assert.throws(() => new ScheduleConfig({
    id: 1, contactId: 2, instanceKey: 'i', intervalDays: 7,
    startDate: '24/08/2026', nextSendDate: '24/08/2026', templateId: 1, status: 'unknown'
  }), /"active" or "paused"/);

  // Invalid dates
  assert.throws(() => new ScheduleConfig({
    id: 1, contactId: 2, instanceKey: 'i', intervalDays: 7,
    startDate: '2026-08-24', nextSendDate: '24/08/2026', templateId: 1, status: 'active'
  }), /DD\/MM\/AAAA format/);
});
