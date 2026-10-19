import path from 'node:path';
import fs from 'node:fs';
import { CSVEngine } from '../repositories/CSVEngine.js';

export const ENTITY_CONFIG = {
  contacts: {
    fileName: 'contacts.csv',
    headers: ['id', 'name', 'number', 'info']
  },
  templates: {
    fileName: 'templates.csv',
    headers: ['id', 'name', 'template']
  },
  schedules: {
    fileName: 'schedules.csv',
    headers: [
      'id', 'contactId', 'instanceKey', 'intervalDays',
      'startDate', 'nextSendDate', 'templateId', 'status', 'lastSentAt'
    ]
  },
  rules: {
    fileName: 'auto_reply_rules.csv',
    headers: ['id', 'name', 'instanceKey', 'triggerType', 'trigger', 'templateId', 'status', 'createdAt']
  }
};

/**
 * Service to manage clean entity CSV data exports and multi-section backups.
 */
export class ExportService {
  /**
   * Ensures that the CSV file exists with its header line so exports don't 404.
   * @param {string} type 
   * @param {string} dataDir 
   * @returns {string|null} Absolute path to the CSV file
   */
  static ensureEntityFile(type, dataDir) {
    const config = ENTITY_CONFIG[type];
    if (!config) return null;

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const filePath = path.join(dataDir, config.fileName);
    if (!fs.existsSync(filePath)) {
      CSVEngine.writeCSV(filePath, config.headers, []);
    }
    return filePath;
  }

  /**
   * Retrieves file path and file name for single entity CSV export.
   * @param {string} type 
   * @param {string} dataDir 
   * @returns {{ filePath?: string, fileName?: string, error?: string }}
   */
  static getExportFile(type, dataDir) {
    const config = ENTITY_CONFIG[type];
    if (!config) {
      return { error: 'Invalid type parameter. Supported types: contacts, templates, schedules, rules.' };
    }

    const filePath = this.ensureEntityFile(type, dataDir);
    return { filePath, fileName: config.fileName };
  }

  /**
   * Generates a unified plain-text CSV string containing all entities clearly separated by section headers.
   * 100% human-readable plain text, RFC 4180 compatible, readable in Excel/Notepad.
   * @param {string} dataDir 
   * @returns {{ csvContent: string, fileName: string }}
   */
  static getExportAllCSV(dataDir) {
    const sections = [];

    for (const [type, config] of Object.entries(ENTITY_CONFIG)) {
      const filePath = this.ensureEntityFile(type, dataDir);
      const content = fs.readFileSync(filePath, 'utf-8').trim();
      sections.push(`# === ${config.fileName.toUpperCase()} ===\n${content}`);
    }

    const csvContent = sections.join('\n\n') + '\n';
    return {
      csvContent,
      fileName: 'backup_all.csv'
    };
  }

  /**
   * Parses a multi-section backup CSV into raw entity records.
   * @param {string} rawContent 
   * @returns {Object<string, Array<Object>>} map of entity type to records
   */
  static parseMultiSectionCSV(rawContent) {
    const sectionMap = {};
    const lines = rawContent.split(/\r?\n/);
    let currentEntity = null;
    let currentSectionLines = [];

    for (const line of lines) {
      const match = line.match(/^# === (CONTACTS|TEMPLATES|SCHEDULES|AUTO_REPLY_RULES)\.CSV ===/i);
      if (match) {
        if (currentEntity && currentSectionLines.length > 0) {
          sectionMap[currentEntity] = this._parseRawSection(currentSectionLines);
        }
        const name = match[1].toLowerCase();
        currentEntity = name === 'auto_reply_rules' ? 'rules' : name;
        currentSectionLines = [];
      } else if (currentEntity) {
        currentSectionLines.push(line);
      }
    }

    if (currentEntity && currentSectionLines.length > 0) {
      sectionMap[currentEntity] = this._parseRawSection(currentSectionLines);
    }

    return sectionMap;
  }

  /**
   * @private
   * @param {Array<string>} lines 
   * @returns {Array<Object>}
   */
  static _parseRawSection(lines) {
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
}
