import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CSVEngine } from '../src/infrastructure/repositories/CSVEngine.js';

const TEST_DIR = path.join(process.cwd(), 'test_data_csvengine');

test('CSVEngine - RFC 4180 parsing and serialization', async (t) => {
  if (!fs.existsSync(TEST_DIR)) fs.mkdirSync(TEST_DIR, { recursive: true });

  t.after(() => {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  });

  await t.test('Should handle standard text', () => {
    const data = [
      { id: 1, name: 'Normal', info: 'Some text' }
    ];
    const filepath = path.join(TEST_DIR, 'normal.csv');
    CSVEngine.writeCSV(filepath, ['id', 'name', 'info'], data);
    
    const read = CSVEngine.readCSV(filepath);
    assert.deepEqual(read, [
      { id: '1', name: 'Normal', info: 'Some text' }
    ]);
  });

  await t.test('Should handle text with semicolons', () => {
    const data = [
      { id: 2, name: 'With Semicolon', info: 'Hello; World' }
    ];
    const filepath = path.join(TEST_DIR, 'semi.csv');
    CSVEngine.writeCSV(filepath, ['id', 'name', 'info'], data);
    
    const content = fs.readFileSync(filepath, 'utf-8');
    // Should be wrapped in quotes
    assert.match(content, /"Hello; World"/);

    const read = CSVEngine.readCSV(filepath);
    assert.deepEqual(read, [
      { id: '2', name: 'With Semicolon', info: 'Hello; World' }
    ]);
  });

  await t.test('Should handle text with quotes and newlines', () => {
    const data = [
      { id: 3, name: 'Complex', info: 'Line 1\nLine 2 with "quotes"' }
    ];
    const filepath = path.join(TEST_DIR, 'complex.csv');
    CSVEngine.writeCSV(filepath, ['id', 'name', 'info'], data);
    
    const content = fs.readFileSync(filepath, 'utf-8');
    // Internal quotes should be doubled: ""quotes""
    assert.match(content, /"Line 1\nLine 2 with ""quotes"""/);

    const read = CSVEngine.readCSV(filepath);
    assert.deepEqual(read, [
      { id: '3', name: 'Complex', info: 'Line 1\nLine 2 with "quotes"' }
    ]);
  });
});
