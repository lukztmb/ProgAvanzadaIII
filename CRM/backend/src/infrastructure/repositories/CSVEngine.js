import fs from 'node:fs';
import path from 'node:path';

export class CSVEngine {
  /**
   * Reads and parses a CSV file with `;` delimiter and RFC 4180 escaping rules.
   * @param {string} filePath 
   * @returns {Array<Object>}
   */
  static readCSV(filePath) {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    
    const content = fs.readFileSync(filePath, 'utf-8');
    if (!content.trim()) return [];

    const lines = this.parseCSVString(content);
    if (lines.length === 0) return [];

    const headers = lines[0];
    const records = [];

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i];
      if (row.length === 0 || (row.length === 1 && row[0] === '')) continue; // Skip empty rows
      if (row[0] && row[0].startsWith('#')) continue; // Skip comment rows
      
      const record = {};
      headers.forEach((header, index) => {
        let value = row[index] || '';
        // Unescape: if the value is completely wrapped in quotes, remove them
        if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
          value = value.substring(1, value.length - 1);
          // Replace doubled quotes with single quotes
          value = value.replace(/""/g, '"');
        }
        record[header] = value;
      });
      records.push(record);
    }
    return records;
  }

  /**
   * Writes an array of objects to a CSV file using `;` delimiter.
   * @param {string} filePath 
   * @param {Array<string>} headers 
   * @param {Array<Object>} records 
   */
  static writeCSV(filePath, headers, records) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const rows = [headers.join(';')];
    for (const record of records) {
      const row = headers.map(header => {
        let value = record[header];
        if (value === null || value === undefined) {
          value = '';
        } else {
          value = String(value);
        }
        
        // Escape logic for `;`, `"`, or newlines
        if (value.includes(';') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
          value = `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      });
      rows.push(row.join(';'));
    }

    fs.writeFileSync(filePath, rows.join('\n'), 'utf-8');
  }

  /**
   * Internal parser that handles RFC 4180 parsing with `;` delimiter.
   * @param {string} csvStr 
   * @returns {Array<Array<string>>}
   */
  static parseCSVString(csvStr) {
    const result = [];
    let row = [];
    let currentVal = '';
    let inQuotes = false;
    
    for (let i = 0; i < csvStr.length; i++) {
      const char = csvStr[i];
      const nextChar = csvStr[i + 1];

      if (inQuotes) {
        if (char === '"') {
          if (nextChar === '"') {
            currentVal += '"';
            i++; // Skip the escaped quote
          } else {
            inQuotes = false;
            currentVal += '"'; // Keep quote for final unescape phase
          }
        } else {
          currentVal += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
          currentVal += '"'; // Keep quote for final unescape phase
        } else if (char === ';') {
          row.push(currentVal);
          currentVal = '';
        } else if (char === '\n' || (char === '\r' && nextChar === '\n')) {
          if (char === '\r') i++; // Skip \n
          row.push(currentVal);
          result.push(row);
          row = [];
          currentVal = '';
        } else {
          currentVal += char;
        }
      }
    }

    // Add the last value and row if there's no trailing newline
    if (currentVal !== '' || row.length > 0) {
      row.push(currentVal);
      result.push(row);
    }
    
    return result;
  }
}
