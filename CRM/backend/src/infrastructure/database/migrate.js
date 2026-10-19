import fs from 'fs';
import path from 'path';
import postgresConnection from './PostgresConnection.js';

const args = process.argv.slice(2);
const schemaOnly = args.includes('--schema-only');
const importCsv = args.includes('--import-csv');

async function migrate() {
  try {
    console.log('[Migration] Starting database migration...');
    
    // Connect and execute schema
    await postgresConnection.initialize();
    
    if (importCsv) {
      console.log('[Migration] Importing CSV data...');
      await importCsvData();
    }
    
    console.log('[Migration] Completed successfully.');
  } catch (error) {
    console.error('[Migration] Failed:', error);
    process.exit(1);
  } finally {
    await postgresConnection.close();
  }
}

async function importCsvData() {
  const dataDir = path.join(process.cwd(), 'data');
  const pool = postgresConnection.getPool();
  
  // Helper to read and parse CSV
  const readCsv = (filename) => {
    const filePath = path.join(dataDir, filename);
    if (!fs.existsSync(filePath)) return [];
    
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length === 0) return [];
    
    const headers = lines[0].split(';');
    return lines.slice(1).map(line => {
      const values = line.split(';');
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = values[i] === '' ? null : values[i];
      });
      return obj;
    });
  };

  // Import contacts
  console.log('[Migration] Importing contacts...');
  const contacts = readCsv('contacts.csv');
  for (const c of contacts) {
    try {
      await pool.query(
        'INSERT INTO contacts (id, name, number, info) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
        [c.id || null, c.name, c.number, c.info]
      );
    } catch (e) {
      console.error('[Migration] Error importing contact:', c, e.message);
    }
  }
  if (contacts.length > 0) {
    await pool.query("SELECT setval('contacts_id_seq', (SELECT MAX(id) FROM contacts))");
  }

  // Import templates
  console.log('[Migration] Importing templates...');
  const templates = readCsv('templates.csv');
  for (const t of templates) {
    try {
      await pool.query(
        'INSERT INTO message_templates (id, name, template) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
        [t.id || null, t.name, t.template]
      );
    } catch (e) {
      console.error('[Migration] Error importing template:', t, e.message);
    }
  }
  if (templates.length > 0) {
    await pool.query("SELECT setval('message_templates_id_seq', (SELECT MAX(id) FROM message_templates))");
  }

  // Import schedules
  console.log('[Migration] Importing schedules...');
  const schedules = readCsv('schedules.csv');
  for (const s of schedules) {
    try {
      await pool.query(
        `INSERT INTO schedule_configs 
        (id, contact_id, instance_key, interval_days, start_date, next_send_date, template_id, status, last_sent_at) 
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING`,
        [s.id || null, s.contactId, s.instanceKey, parseInt(s.intervalDays, 10), s.startDate, s.nextSendDate, s.templateId, s.status || 'active', s.lastSentAt]
      );
    } catch (e) {
      console.error('[Migration] Error importing schedule:', s, e.message);
    }
  }
  if (schedules.length > 0) {
    await pool.query("SELECT setval('schedule_configs_id_seq', (SELECT MAX(id) FROM schedule_configs))");
  }

  // Import auto_reply_rules
  console.log('[Migration] Importing auto_reply_rules...');
  const rules = readCsv('auto_reply_rules.csv');
  for (const r of rules) {
    try {
      await pool.query(
        `INSERT INTO auto_reply_rules 
        (id, name, instance_key, trigger_type, trigger_text, template_id, status, created_at) 
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (id) DO NOTHING`,
        [r.id || null, r.name, r.instanceKey, r.triggerType, r.triggerText, r.templateId, r.status || 'active', r.createdAt || new Date().toISOString()]
      );
    } catch (e) {
      console.error('[Migration] Error importing auto_reply_rule:', r, e.message);
    }
  }
  if (rules.length > 0) {
    await pool.query("SELECT setval('auto_reply_rules_id_seq', (SELECT MAX(id) FROM auto_reply_rules))");
  }
}

migrate();
