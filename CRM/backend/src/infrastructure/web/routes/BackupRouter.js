import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import { CSVEngine } from '../../repositories/CSVEngine.js';

export function createBackupRouter(contactRepo, templateRepo, scheduleRepo, ruleRepo) {
  const backupRouter = express.Router();
  const upload = multer({ dest: 'uploads/' });

  function parseMultiSectionCSV(rawContent) {
    const sectionMap = {};
    const lines = rawContent.split(/\r?\n/);
    let currentEntity = null;
    let currentSectionLines = [];

    for (const line of lines) {
      const match = line.match(/^# === (CONTACTS|TEMPLATES|SCHEDULES|AUTO_REPLY_RULES)\.CSV ===/i);
      if (match) {
        if (currentEntity && currentSectionLines.length > 0) {
          sectionMap[currentEntity] = parseRawSection(currentSectionLines);
        }
        const name = match[1].toLowerCase();
        currentEntity = name === 'auto_reply_rules' ? 'rules' : name;
        currentSectionLines = [];
      } else if (currentEntity) {
        currentSectionLines.push(line);
      }
    }

    if (currentEntity && currentSectionLines.length > 0) {
      sectionMap[currentEntity] = parseRawSection(currentSectionLines);
    }

    return sectionMap;
  }

  function parseRawSection(lines) {
    const text = lines.join('\n').trim();
    if (!text) return [];
    const parsedRows = CSVEngine.parseCSVString(text);
    if (parsedRows.length <= 1) return [];

    const headers = parsedRows[0];
    const records = [];
    for (let i = 1; i < parsedRows.length; i++) {
      const row = parsedRows[i];
      if (row.length === 0 || (row.length === 1 && row[0] === '')) continue;
      if (row[0] && row[0].startsWith('#')) continue;

      const record = {};
      headers.forEach((header, idx) => {
        let value = row[idx] || '';
        if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
          value = value.substring(1, value.length - 1).replace(/""/g, '"');
        }
        record[header] = value;
      });
      records.push(record);
    }
    return records;
  }

  backupRouter.get('/export', async (req, res) => {
    try {
      const { type } = req.query;

      if (!type) {
        return res.status(400).json({ success: false, error: 'Type query parameter is required.' });
      }

      const validTypes = ['contacts', 'templates', 'schedules', 'rules', 'all'];
      if (!validTypes.includes(type)) {
        return res.status(400).json({ success: false, error: 'Invalid type parameter. Supported: contacts, templates, schedules, rules, all.' });
      }

      const repoMap = {
        contacts: { repo: contactRepo, headers: ['id', 'name', 'number', 'info'] },
        templates: { repo: templateRepo, headers: ['id', 'name', 'template'] },
        schedules: { repo: scheduleRepo, headers: ['id', 'contactId', 'instanceKey', 'intervalDays', 'startDate', 'nextSendDate', 'templateId', 'status', 'lastSentAt'] },
        rules: { repo: ruleRepo, headers: ['id', 'name', 'instanceKey', 'triggerType', 'trigger', 'templateId', 'status', 'createdAt'] },
      };

      function entitiesToCSV(headers, entities) {
        const headerLine = headers.join(';');
        const rows = entities.map(entity => {
          return headers.map(h => {
            const val = entity[h] ?? '';
            const str = String(val);
            if (str.includes(';') || str.includes(',') || str.includes('"') || str.includes('\n')) {
              return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
          }).join(';');
        });
        return headerLine + '\n' + rows.join('\n') + '\n';
      }

      if (type === 'all') {
        const sections = [];
        for (const [entityType, config] of Object.entries(repoMap)) {
          const entities = await config.repo.findAll();
          const csv = entitiesToCSV(config.headers, entities);
          const sectionHeader = entityType === 'rules' ? 'AUTO_REPLY_RULES' : entityType.toUpperCase();
          sections.push(`# === ${sectionHeader}.CSV ===\n${csv}`);
        }
        const csvContent = sections.join('\n') + '\n';
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="backup_all.csv"');
        return res.send(csvContent);
      }

      const config = repoMap[type];
      const entities = await config.repo.findAll();
      const csvContent = entitiesToCSV(config.headers, entities);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${type}.csv"`);
      return res.send(csvContent);
    } catch (error) {
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  backupRouter.post('/import', upload.single('file'), async (req, res) => {
    try {
      const { type } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ success: false, error: 'No CSV file provided.' });
      }

      if (!['contacts', 'templates', 'schedules', 'rules', 'all'].includes(type)) {
        fs.unlinkSync(file.path);
        return res.status(400).json({ success: false, error: 'Invalid type parameter in body.' });
      }

      if (type === 'all') {
        const content = fs.readFileSync(file.path, 'utf-8');
        const sectionMap = parseMultiSectionCSV(content);
        
        let totalImported = 0;
        if (sectionMap.contacts && sectionMap.contacts.length > 0) {
          await contactRepo.upsertMany(sectionMap.contacts);
          totalImported += sectionMap.contacts.length;
        }
        if (sectionMap.templates && sectionMap.templates.length > 0) {
          await templateRepo.upsertMany(sectionMap.templates);
          totalImported += sectionMap.templates.length;
        }
        if (sectionMap.schedules && sectionMap.schedules.length > 0) {
          await scheduleRepo.upsertMany(sectionMap.schedules);
          totalImported += sectionMap.schedules.length;
        }
        if (sectionMap.rules && sectionMap.rules.length > 0) {
          await ruleRepo.upsertMany(sectionMap.rules);
          totalImported += sectionMap.rules.length;
        }

        fs.unlinkSync(file.path);
        return res.json({ success: true, message: `Successfully imported ${totalImported} records across all entities.` });
      }

      const rawRecords = CSVEngine.readCSV(file.path);
      
      if (type === 'contacts') {
        await contactRepo.upsertMany(rawRecords);
      } else if (type === 'templates') {
        await templateRepo.upsertMany(rawRecords);
      } else if (type === 'schedules') {
        await scheduleRepo.upsertMany(rawRecords);
      } else if (type === 'rules') {
        await ruleRepo.upsertMany(rawRecords);
      }

      fs.unlinkSync(file.path);
      res.json({ success: true, message: `Successfully imported ${rawRecords.length} records into ${type}.` });
    } catch (error) {
      if (req.file) {
        try { fs.unlinkSync(req.file.path); } catch (_) { /* ignore */ }
      }
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return backupRouter;
}
