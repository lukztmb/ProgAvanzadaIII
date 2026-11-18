import { parentPort, workerData } from 'node:worker_threads';
import pg from 'pg';

const { Pool } = pg;

// Create a dedicated pool for this worker
const pool = new Pool({
  connectionString: workerData.databaseUrl,
  ssl: workerData.pgSsl ? { rejectUnauthorized: false } : false,
  max: 3
});

async function processSchedules() {
  let client;
  try {
    client = await pool.connect();
    // Date formatting for GMT-3
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric', month: 'numeric', day: 'numeric'
    });
    const nowGMT3Str = formatter.format(new Date());
    const nowGMT3 = new Date(nowGMT3Str);
    const day = String(nowGMT3.getDate()).padStart(2, '0');
    const month = String(nowGMT3.getMonth() + 1).padStart(2, '0');
    const year = nowGMT3.getFullYear();
    const todayStr = `${day}/${month}/${year}`;

    const { rows: dueSchedules } = await client.query(`
      SELECT s.*, c.name as contact_name, c.number as contact_number, t.template as template_text
      FROM schedule_configs s
      JOIN contacts c ON s.contact_id = c.id
      JOIN message_templates t ON s.template_id = t.id
      WHERE s.status = 'active' AND (s.next_send_date = $1 OR s.start_date = $1)
    `, [todayStr]);

    if (dueSchedules.length === 0) {
      parentPort.postMessage({ type: 'job_completed', stats: { processed: 0, date: todayStr } });
      return;
    }

    const messagesToSend = [];

    for (const schedule of dueSchedules) {
      const compiledMessage = schedule.template_text.replace(/\{\{name\}\}/g, schedule.contact_name);
      messagesToSend.push({
        instanceKey: schedule.instance_key,
        number: schedule.contact_number,
        text: compiledMessage
      });

      // Calculate new nextSendDate
      const [d, m, y] = schedule.next_send_date.split('/').map(Number);
      const dateObj = new Date(y, m - 1, d);
      dateObj.setDate(dateObj.getDate() + schedule.interval_days);
      const newDay = String(dateObj.getDate()).padStart(2, '0');
      const newMonth = String(dateObj.getMonth() + 1).padStart(2, '0');
      const newYear = dateObj.getFullYear();
      const newNextSendDate = `${newDay}/${newMonth}/${newYear}`;

      // Format lastSentAt
      const timeFormatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hour12: false
      });
      const timeParts = timeFormatter.format(new Date()).split(', ');
      const [tm, td, ty] = timeParts[0].split('/');
      const lastSentAt = `${td.padStart(2, '0')}/${tm.padStart(2, '0')}/${ty} ${timeParts[1]}`;

      await client.query(
        'UPDATE schedule_configs SET next_send_date = $1, last_sent_at = $2 WHERE id = $3',
        [newNextSendDate, lastSentAt, schedule.id]
      );
    }

    // Send messages to main thread
    parentPort.postMessage({ type: 'send_messages', messages: messagesToSend });
    parentPort.postMessage({ type: 'job_completed', stats: { processed: messagesToSend.length, date: todayStr } });
  } catch (error) {
    parentPort.postMessage({ type: 'job_error', error: error.message });
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

processSchedules();
