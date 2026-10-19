import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeNextSendDate, advanceNextSendDate } from '../src/domain/services/DateCalculationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('DateCalculationService - Deep testing using CSV test cases', async (t) => {
  const csvPath = path.join(__dirname, 'date_test_cases.csv');
  const csvData = fs.readFileSync(csvPath, 'utf-8');
  
  const lines = csvData.trim().split('\n');
  const headers = lines[0].split(';');

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const values = line.split(';');
    const startDate = values[0];
    const intervalDays = parseInt(values[1], 10);
    const currentTimeStr = values[2];
    const expectedNextSendDate = values[3];
    const description = values[4];

    await t.test(`Test case: ${description} (start: ${startDate}, now: ${currentTimeStr})`, () => {
      // Usamos el currentTime del CSV
      const mockNow = new Date(currentTimeStr);
      
      const result = computeNextSendDate(startDate, intervalDays, mockNow);
      
      assert.strictEqual(
        result, 
        expectedNextSendDate, 
        `Failed: ${description}. Expected ${expectedNextSendDate}, got ${result}`
      );
    });
  }
});

test('advanceNextSendDate correctly increments date by intervalDays', () => {
  assert.strictEqual(advanceNextSendDate('24/08/2026', 15), '08/09/2026');
  assert.strictEqual(advanceNextSendDate('28/02/2024', 1), '29/02/2024'); // Leap year
  assert.strictEqual(advanceNextSendDate('28/02/2023', 1), '01/03/2023'); // Non-leap year
  assert.strictEqual(advanceNextSendDate('31/12/2026', 1), '01/01/2027'); // Year rollover
});
