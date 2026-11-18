import { parentPort, workerData } from 'node:worker_threads';
import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
  connectionString: workerData.databaseUrl,
  ssl: workerData.pgSsl ? { rejectUnauthorized: false } : false,
  max: 3
});

async function processDebitBatch() {
  let client;
  try {
    client = await pool.connect();
    // Get today in GMT-3
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric', month: 'numeric', day: 'numeric'
    });
    const nowGMT3Str = formatter.format(new Date());
    const nowGMT3 = new Date(nowGMT3Str);
    const year = nowGMT3.getFullYear();
    const month = String(nowGMT3.getMonth() + 1).padStart(2, '0');
    const day = String(nowGMT3.getDate()).padStart(2, '0');
    const executionDate = `${year}-${month}-${day}`;

    console.log(`[DebitBatch Worker] Starting batch generation for ${executionDate}`);

    await client.query('BEGIN');

    // 1. Query active CBU debit payment methods with client info
    const { rows: paymentMethods } = await client.query(`
      SELECT pm.id AS method_id, pm.client_id, pm.provider_token, pm.meta, pm.provider,
             cl.contact_id, ct.name AS client_name, ct.number AS client_number
      FROM payment_methods pm
      JOIN clients cl ON pm.client_id = cl.id
      JOIN contacts ct ON cl.contact_id = ct.id
      WHERE pm.type = 'cbu_debit' AND pm.status = 'active'
    `);

    if (paymentMethods.length === 0) {
      await client.query('ROLLBACK');
      console.log('[DebitBatch Worker] No active CBU payment methods found.');
      parentPort.postMessage({ type: 'job_completed', stats: { processed: 0, date: executionDate } });
      return;
    }

    // 2. Create debit_batches record
    const { rows: batchRows } = await client.query(
      `INSERT INTO debit_batches (provider, execution_date, status, total_items, created_at)
       VALUES ($1, $2, 'generated', $3, NOW()) RETURNING id`,
      ['pagos360', executionDate, paymentMethods.length]
    );
    const batchId = batchRows[0].id;

    const items = [];
    let totalAmount = 0;

    // 3. For each payment method, create a transaction and build batch item
    for (const pm of paymentMethods) {
      const meta = typeof pm.meta === 'string' ? JSON.parse(pm.meta) : (pm.meta || {});
      const amount = parseFloat(meta.monthly_amount) || 0;
      const cbu = pm.provider_token;

      if (!cbu || amount <= 0) {
        console.warn(`[DebitBatch Worker] Skipping method ${pm.method_id}: missing CBU or amount.`);
        continue;
      }

      const externalRef = `batch_${batchId}_client_${pm.client_id}_${Date.now()}`;
      const description = `Débito automático - ${pm.client_name} - ${executionDate}`;

      const { rows: txnRows } = await client.query(
        `INSERT INTO payment_transactions
         (payment_method_id, client_id, amount, currency, type, status, external_id, batch_id, description, provider, created_at)
         VALUES ($1, $2, $3, 'ARS', 'debit', 'pending', $4, $5, $6, $7, NOW()) RETURNING id`,
        [pm.method_id, pm.client_id, amount, externalRef, batchId, description, pm.provider]
      );

      items.push({
        cbu,
        amount,
        description,
        externalReference: externalRef,
        transactionId: txnRows[0].id
      });

      totalAmount += amount;
    }

    // Update batch total_amount
    await client.query(
      'UPDATE debit_batches SET total_amount = $1, total_items = $2 WHERE id = $3',
      [totalAmount, items.length, batchId]
    );

    await client.query('COMMIT');

    // 4. Post batch to main thread for submission to payment provider
    if (items.length > 0) {
      parentPort.postMessage({
        type: 'submit_debit_batch',
        batchId,
        provider: 'pagos360',
        items
      });
    }

    console.log(`[DebitBatch Worker] Generated batch ${batchId} with ${items.length} items, total $${totalAmount}`);
    parentPort.postMessage({ type: 'job_completed', stats: { processed: items.length, batchId, totalAmount, date: executionDate } });
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    console.error('[DebitBatch Worker] Error:', error.message);
    parentPort.postMessage({ type: 'job_error', error: error.message });
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

processDebitBatch();
