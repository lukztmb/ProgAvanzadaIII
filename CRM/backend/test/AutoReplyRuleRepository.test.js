import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AutoReplyRuleRepository } from '../src/infrastructure/repositories/AutoReplyRuleRepository.js';

const TEST_DIR = path.join(process.cwd(), 'test_data_ar_repos');

test('AutoReplyRuleRepository', async (t) => {
  if (!fs.existsSync(TEST_DIR)) fs.mkdirSync(TEST_DIR, { recursive: true });

  t.after(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  const repo = new AutoReplyRuleRepository(TEST_DIR);

  await t.test('1. Create and findAll — basic CRUD', () => {
    const rule1 = repo.create({
      name: 'Rule 1',
      instanceKey: 'inst1',
      triggerType: 'keyword',
      trigger: 'hola',
      templateId: 1,
      status: 'active',
      createdAt: '14/09/2026'
    });
    
    const rule2 = repo.create({
      name: 'Rule 2',
      instanceKey: 'inst1',
      triggerType: 'regex',
      trigger: '.*',
      templateId: 2,
      status: 'paused',
      createdAt: '14/09/2026'
    });

    const rule3 = repo.create({
      name: 'Rule 3',
      instanceKey: 'inst2',
      triggerType: 'keyword',
      trigger: 'chau',
      templateId: 1,
      status: 'active',
      createdAt: '14/09/2026'
    });

    assert.strictEqual(rule1.id, 1);
    assert.strictEqual(rule2.id, 2);
    
    const all = repo.findAll();
    assert.strictEqual(all.length, 3);
  });

  await t.test('2. findById returns correct rule', () => {
    const rule = repo.findById(2);
    assert.ok(rule);
    assert.strictEqual(rule.name, 'Rule 2');
  });

  await t.test('3. findByInstanceKey filters by instance', () => {
    const inst1Rules = repo.findByInstanceKey('inst1');
    assert.strictEqual(inst1Rules.length, 2);
    assert.strictEqual(inst1Rules[0].name, 'Rule 1');
    assert.strictEqual(inst1Rules[1].name, 'Rule 2');
  });

  await t.test('4. findActiveByInstanceKey returns only active rules sorted by id asc', () => {
    const activeInst1 = repo.findActiveByInstanceKey('inst1');
    assert.strictEqual(activeInst1.length, 1);
    assert.strictEqual(activeInst1[0].name, 'Rule 1');
    assert.strictEqual(activeInst1[0].status, 'active');
  });

  await t.test('5. countActiveByInstance returns correct count', () => {
    assert.strictEqual(repo.countActiveByInstance('inst1'), 1);
    assert.strictEqual(repo.countActiveByInstance('inst2'), 1);
    assert.strictEqual(repo.countActiveByInstance('unknown'), 0);
  });

  await t.test('6. findByTemplateId finds rules referencing a template', () => {
    const template1Rules = repo.findByTemplateId(1);
    assert.strictEqual(template1Rules.length, 2); // Rule 1 and Rule 3 use templateId 1
    assert.strictEqual(template1Rules[0].id, 1);
    assert.strictEqual(template1Rules[1].id, 3);
  });

  await t.test('9. update changes status field', () => {
    repo.update(2, { status: 'active' });
    const updatedRule = repo.findById(2);
    assert.strictEqual(updatedRule.status, 'active');
    
    // Now inst1 should have 2 active rules
    assert.strictEqual(repo.countActiveByInstance('inst1'), 2);
  });

  await t.test('8. delete removes single rule', () => {
    const deleted = repo.delete(1);
    assert.strictEqual(deleted, true);
    
    const all = repo.findAll();
    assert.strictEqual(all.length, 2);
    assert.strictEqual(repo.findById(1), null);
  });

  await t.test('7. deleteByInstanceKey removes all rules for that instance', () => {
    repo.deleteByInstanceKey('inst1');
    const all = repo.findAll();
    assert.strictEqual(all.length, 1); // Only Rule 3 for inst2 should remain
    assert.strictEqual(all[0].id, 3);
    assert.strictEqual(repo.findByInstanceKey('inst1').length, 0);
  });
});
