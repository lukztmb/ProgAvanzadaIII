import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ContactRepository } from '../src/infrastructure/repositories/ContactRepository.js';

const TEST_DIR = path.join(process.cwd(), 'test_data_repos');

test('ContactRepository - CRUD and UpsertMany operations', async (t) => {
  if (!fs.existsSync(TEST_DIR)) fs.mkdirSync(TEST_DIR, { recursive: true });

  t.after(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  const repo = new ContactRepository(TEST_DIR);

  await t.test('Create and FindAll', () => {
    const contact = repo.create({
      name: 'Alice',
      number: '+5491111111111',
      info: 'VIP'
    });
    assert.strictEqual(contact.id, 1);
    
    const all = repo.findAll();
    assert.strictEqual(all.length, 1);
    assert.strictEqual(all[0].name, 'Alice');
    assert.strictEqual(all[0].number, '5491111111111');
  });

  await t.test('FindById and Update', () => {
    repo.update(1, { info: 'Super VIP' });
    const c = repo.findById(1);
    assert.strictEqual(c.info, 'Super VIP');
    assert.strictEqual(c.name, 'Alice');
  });

  await t.test('Delete', () => {
    repo.create({ name: 'Bob', number: '+5492222222222' });
    const allBefore = repo.findAll();
    assert.strictEqual(allBefore.length, 2);

    const deleted = repo.delete(1);
    assert.strictEqual(deleted, true);

    const allAfter = repo.findAll();
    assert.strictEqual(allAfter.length, 1);
    assert.strictEqual(allAfter[0].name, 'Bob');
  });

  await t.test('UpsertMany (Import Merge)', () => {
    // Current local state: { id: 2, name: 'Bob' }
    
    const importData = [
      { id: '2', name: 'Bob Updated', number: '5492222222222', info: 'Imported Info' }, // Existing (Should update)
      { id: '5', name: 'Charlie', number: '5493333333333', info: '' } // New (Should insert)
    ];

    repo.upsertMany(importData);

    const finalRecords = repo.findAll();
    assert.strictEqual(finalRecords.length, 2);

    const bob = finalRecords.find(r => r.id === 2);
    assert.strictEqual(bob.name, 'Bob Updated');
    assert.strictEqual(bob.info, 'Imported Info');

    const charlie = finalRecords.find(r => r.id === 5);
    assert.strictEqual(charlie.name, 'Charlie');
  });
});
