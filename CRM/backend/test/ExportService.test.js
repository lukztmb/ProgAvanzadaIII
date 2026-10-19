import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { ExportService, ENTITY_CONFIG } from '../src/infrastructure/services/ExportService.js';

const testDir = path.join(process.cwd(), 'test-export-service-dir');

test('ExportService Unit Tests', async (t) => {
  if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  fs.mkdirSync(testDir, { recursive: true });

  await t.test('ensureEntityFile should initialize missing file with headers', () => {
    const filePath = ExportService.ensureEntityFile('templates', testDir);
    assert.ok(fs.existsSync(filePath), 'templates.csv should be created');
    
    const content = fs.readFileSync(filePath, 'utf-8');
    assert.strictEqual(content.trim(), ENTITY_CONFIG.templates.headers.join(';'));
  });

  await t.test('getExportFile should return correct filePath and fileName for contacts', () => {
    const result = ExportService.getExportFile('contacts', testDir);
    assert.strictEqual(result.fileName, 'contacts.csv');
    assert.ok(result.filePath.endsWith('contacts.csv'));
    assert.ok(fs.existsSync(result.filePath));
  });

  await t.test('getExportFile should support all configured entities', () => {
    for (const [type, config] of Object.entries(ENTITY_CONFIG)) {
      const result = ExportService.getExportFile(type, testDir);
      assert.strictEqual(result.fileName, config.fileName);
      assert.ok(fs.existsSync(result.filePath));
    }
  });

  await t.test('getExportFile with invalid type should return error', () => {
    const result = ExportService.getExportFile('unknown_type', testDir);
    assert.ok(result.error);
    assert.ok(result.error.includes('Invalid type parameter'));
  });

  // Cleanup
  fs.rmSync(testDir, { recursive: true, force: true });
});
