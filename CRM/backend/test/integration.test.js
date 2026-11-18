import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import FormData from 'form-data';
import { ContactRepository } from '../src/infrastructure/repositories/ContactRepository.js';
import { TemplateRepository } from '../src/infrastructure/repositories/TemplateRepository.js';
import { ScheduleRepository } from '../src/infrastructure/repositories/ScheduleRepository.js';
import { AutoReplyRuleRepository } from '../src/infrastructure/repositories/AutoReplyRuleRepository.js';

// Mock BaileysClient
class MockBaileysClient {
  async loadSavedInstances() {}
}

const baseDataDir = path.join(process.cwd(), 'test-data-consumed');
const exportDataDir = path.join(process.cwd(), 'test-data-exported');
process.env.DATA_DIR = baseDataDir;

test('Integration Test: Export and Import Services', async (t) => {

  // Clean up and create directories
  if (fs.existsSync(baseDataDir)) fs.rmSync(baseDataDir, { recursive: true, force: true });
  if (fs.existsSync(exportDataDir)) fs.rmSync(exportDataDir, { recursive: true, force: true });
  
  fs.mkdirSync(baseDataDir, { recursive: true });
  fs.mkdirSync(exportDataDir, { recursive: true });

  // 2. Simulate Consumed Data (Write dummy CSV to consumed dir)
  const dummyContactsCSV = `id;name;number;info\n1;Test User;+14155552671;Test Info\n2;Another User;+14155552672;Info 2\n`;
  fs.writeFileSync(path.join(baseDataDir, 'contacts.csv'), dummyContactsCSV);

  // 3. Start Server with CSV repositories and JWT auth token
  const { createServer } = await import('../src/infrastructure/web/server.js');
  const repos = {
    contactRepo: new ContactRepository(baseDataDir),
    templateRepo: new TemplateRepository(baseDataDir),
    scheduleRepo: new ScheduleRepository(baseDataDir),
    ruleRepo: new AutoReplyRuleRepository(baseDataDir)
  };
  const app = createServer(new MockBaileysClient(), null, repos);
  const server = app.listen(0); // random port
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;
  const secret = process.env.JWT_SECRET || 'crm-whatsapp-mvp-super-secret-key';
  const authToken = jwt.sign({ username: 'admin' }, secret, { expiresIn: '1h' });
  const authHeaders = { Authorization: `Bearer ${authToken}` };

  await t.test('Export contacts should return the consumed data and save to test-data-exported', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=contacts`, { headers: authHeaders });
    assert.strictEqual(res.status, 200, 'Export request should succeed');
    
    const text = await res.text();
    assert.ok(text.includes('Test User'), 'Exported text should contain dummy data');

    // Rewrite to the exclusive test export directory
    fs.writeFileSync(path.join(exportDataDir, 'contacts.csv'), text);
    assert.ok(fs.existsSync(path.join(exportDataDir, 'contacts.csv')), 'Exported file should exist');
  });

  await t.test('Import contacts should read the exported file and upsert data', async () => {
    // Modify the exported file to simulate an update/import
    let exportedData = fs.readFileSync(path.join(exportDataDir, 'contacts.csv'), 'utf8');
    exportedData += `3;Imported User;+14155552673;Import Info\n`;
    const modifiedExportPath = path.join(exportDataDir, 'contacts_modified.csv');
    fs.writeFileSync(modifiedExportPath, exportedData);

    const formData = new FormData();
    const fileStream = fs.createReadStream(modifiedExportPath);
    formData.append('type', 'contacts');
    formData.append('file', fileStream);

    // Await fetch with form-data
    const { statusCode, body } = await new Promise((resolve, reject) => {
      formData.submit({
        host: 'localhost',
        port,
        path: '/backup/import',
        headers: authHeaders
      }, (err, res) => {
        if (err) {
          fileStream.destroy();
          reject(err);
        } else {
          let chunks = [];
          res.on('data', c => chunks.push(c));
          res.on('end', () => {
            fileStream.destroy();
            resolve({ statusCode: res.statusCode, body: Buffer.concat(chunks).toString() });
          });
        }
      });
    });
    console.log('Import response:', statusCode, body);
    assert.strictEqual(statusCode, 200, 'Import request should succeed');
    
    // Check if the base directory now has the new user
    const updatedConsumedData = fs.readFileSync(path.join(baseDataDir, 'contacts.csv'), 'utf8');
    console.log('Updated consumed data:', updatedConsumedData);
    assert.ok(updatedConsumedData.includes('Imported User'), 'Imported user should be in consumed data');
  });

  await t.test('Export templates should succeed with default headers even when file is uninitialized', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=templates`, { headers: authHeaders });
    assert.strictEqual(res.status, 200, 'Export templates should succeed');
    const text = await res.text();
    assert.ok(text.includes('id;name;template'), 'Templates CSV should contain header row');
  });

  await t.test('Export schedules should succeed with default headers even when file is uninitialized', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=schedules`, { headers: authHeaders });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    const text = await res.text();
    assert.ok(text.includes('id;contactId;instanceKey'), 'Schedules CSV should contain header row');
  });

  await t.test('Export rules should succeed with default headers even when file is uninitialized', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=rules`, { headers: authHeaders });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    const text = await res.text();
    assert.ok(text.includes('id;name;instanceKey;triggerType'), 'Rules CSV should contain header row');
  });

  await t.test('Export type=all should return unified CSV with section headers', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=all`, { headers: authHeaders });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    const text = await res.text();
    assert.ok(text.includes('# === CONTACTS.CSV ==='));
    assert.ok(text.includes('# === TEMPLATES.CSV ==='));
    assert.ok(text.includes('# === SCHEDULES.CSV ==='));
    assert.ok(text.includes('# === AUTO_REPLY_RULES.CSV ==='));
  });

  await t.test('Export invalid type should return 400 Bad Request', async () => {
    const res = await fetch(`${baseUrl}/backup/export?type=unsupported`, { headers: authHeaders });
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.strictEqual(json.success, false);
    assert.ok(json.error.includes('Invalid type parameter'));
  });

  await t.test('Export missing type should return 400 Bad Request', async () => {
    const res = await fetch(`${baseUrl}/backup/export`, { headers: authHeaders });
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.strictEqual(json.success, false);
    assert.strictEqual(json.error, 'Type query parameter is required.');
  });

  // Cleanup
  server.close();
  await new Promise(r => setTimeout(r, 200));
  fs.rmSync(baseDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  fs.rmSync(exportDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
