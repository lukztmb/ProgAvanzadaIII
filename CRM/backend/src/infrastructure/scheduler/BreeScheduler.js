import Bree from 'bree';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { PaymentGatewayFactory } from '../payments/PaymentGatewayFactory.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const { Pool } = pg;

export class BreeScheduler {
  constructor(baileysClient, options = {}) {
    this.baileysClient = baileysClient;
    this.messageDispatcher = options.messageDispatcher || null;
    this.databaseUrl = options.databaseUrl || process.env.DATABASE_URL || 'postgresql://crm_user:crm_password@localhost:5432/crm_whatsapp';
    this.pgSsl = options.pgSsl ?? (process.env.PG_SSL === 'true');
    this.bree = null;
    this.pool = options.pool || new Pool({
      connectionString: this.databaseUrl,
      ssl: this.pgSsl ? { rejectUnauthorized: false } : false,
      max: 3
    });
  }

  start() {
    this.bree = new Bree({
      root: path.join(__dirname, 'jobs'),
      jobs: [
        {
          name: 'message-cron',
          cron: '0 9 * * *',
          worker: { workerData: { databaseUrl: this.databaseUrl, pgSsl: this.pgSsl } }
        },
        {
          name: 'debit-batch',
          cron: '0 9 1,10 * *',
          worker: { workerData: { databaseUrl: this.databaseUrl, pgSsl: this.pgSsl } }
        }
      ],
      errorHandler: (error, workerMetadata) => {
        console.error(`[BreeScheduler] Job '${workerMetadata.name}' error:`, error);
      }
    });

    this.bree.on('worker message', (name, message) => {
      this._handleWorkerMessage(name, message);
    });

    this.bree.start();
    console.log('[BreeScheduler] Scheduler started with jobs: message-cron (daily 06:00 GMT-3), debit-batch (1st/10th monthly 06:00 GMT-3)');
  }

  async _handleWorkerMessage(jobName, message) {
    if (!message || !message.type) return;

    try {
      switch (message.type) {
        case 'send_messages':
          for (const msg of message.messages) {
            try {
              if (this.messageDispatcher) {
                await this.messageDispatcher.send({
                  instanceKey: msg.instanceKey,
                  to: msg.number,
                  text: msg.text,
                  mode: 'queued'
                });
              } else if (this.baileysClient) {
                await this.baileysClient.sendMessage(msg.instanceKey, msg.number, msg.text);
              } else {
                console.warn(`[BreeScheduler] BaileysClient not available for ${msg.number}`);
                continue;
              }

              // Advance schedule_configs ONLY after confirmed WhatsApp delivery
              if (msg.scheduleId && msg.newNextSendDate && msg.lastSentAt) {
                const pgClient = await this.pool.connect();
                try {
                  await pgClient.query(
                    'UPDATE schedule_configs SET next_send_date = $1, last_sent_at = $2 WHERE id = $3',
                    [msg.newNextSendDate, msg.lastSentAt, msg.scheduleId]
                  );
                } finally {
                  pgClient.release();
                }
              }

              console.log(`[BreeScheduler] Sent message to ${msg.number} via ${msg.instanceKey}`);
            } catch (err) {
              console.error(
                `[BreeScheduler] Error sending to ${msg.number} (schedule #${msg.scheduleId ?? 'n/a'} NOT advanced):`,
                err.message
              );
            }
          }
          break;

        case 'submit_debit_batch': {
          console.log(`[BreeScheduler] Submitting debit batch ${message.batchId} via ${message.provider}`);
          try {
            const gateway = PaymentGatewayFactory.create(message.provider);
            const result = await gateway.submitDebitBatch({
              items: message.items,
              debitDate: new Date()
            });

            const pgClient = await this.pool.connect();
            try {
              await pgClient.query(
                'UPDATE debit_batches SET provider_batch_id = $1, status = $2 WHERE id = $3',
                [result.batchId || null, 'submitted', message.batchId]
              );
              console.log(`[BreeScheduler] Batch ${message.batchId} submitted successfully.`);
            } finally {
              pgClient.release();
            }
          } catch (err) {
            console.error(`[BreeScheduler] Error submitting batch ${message.batchId}:`, err.message);
            const pgClient = await this.pool.connect();
            try {
              await pgClient.query(
                'UPDATE debit_batches SET status = $1 WHERE id = $2',
                ['failed', message.batchId]
              );
            } finally {
              pgClient.release();
            }
          }
          break;
        }

        case 'job_completed':
          console.log(`[BreeScheduler] Job '${jobName}' completed:`, message.stats);
          break;

        case 'job_error':
          console.error(`[BreeScheduler] Job '${jobName}' error:`, message.error);
          break;

        default:
          console.log(`[BreeScheduler] Unknown message type '${message.type}' from '${jobName}'`);
      }
    } catch (error) {
      console.error(`[BreeScheduler] Error handling message from '${jobName}':`, error.message);
    }
  }

  async stop() {
    if (this.bree) {
      await this.bree.stop();
      console.log('[BreeScheduler] Scheduler stopped.');
    }
    if (this.pool) {
      await this.pool.end();
    }
  }

  async runNow(jobName) {
    if (this.bree) {
      await this.bree.run(jobName);
      console.log(`[BreeScheduler] Manually triggered: ${jobName}`);
    }
  }
}
