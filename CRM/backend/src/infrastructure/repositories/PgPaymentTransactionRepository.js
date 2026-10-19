import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { PaymentTransaction } from '../../domain/entities/PaymentTransaction.js';
import { query } from '../database/PostgresConnection.js';

export class PgPaymentTransactionRepository extends PostgresBaseRepository {
  constructor() {
    super('payment_transactions');
  }

  get columns() {
    return ['id', 'payment_method_id', 'client_id', 'external_id', 'provider', 'type', 'amount', 'currency', 'status', 'idempotency_key', 'batch_id', 'raw_webhook_payload', 'description', 'created_at', 'paid_at'];
  }

  mapToEntity(row) {
    return new PaymentTransaction({
      id: row.id,
      clientId: row.client_id ?? row.clientId,
      paymentMethodId: row.payment_method_id ?? row.paymentMethodId,
      batchId: row.batch_id ?? row.batchId,
      amount: typeof row.amount === 'string' ? parseFloat(row.amount) : row.amount,
      currency: row.currency,
      status: row.status,
      externalId: row.external_id ?? row.externalId,
      provider: row.provider,
      type: row.type,
      idempotencyKey: row.idempotency_key ?? row.idempotencyKey,
      rawWebhookPayload: typeof row.raw_webhook_payload === 'string' ? JSON.parse(row.raw_webhook_payload) : row.raw_webhook_payload,
      description: row.description,
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      paidAt: row.paid_at?.toISOString?.() ?? (row.paid_at || null)
    });
  }

  mapToRaw(entity) {
    return {
      client_id: entity.clientId,
      payment_method_id: entity.paymentMethodId,
      batch_id: entity.batchId,
      amount: entity.amount,
      currency: entity.currency,
      status: entity.status,
      external_id: entity.externalId,
      provider: entity.provider,
      type: entity.type,
      idempotency_key: entity.idempotencyKey,
      raw_webhook_payload: entity.rawWebhookPayload ? JSON.stringify(entity.rawWebhookPayload) : null,
      description: entity.description,
      paid_at: entity.paidAt
    };
  }

  async findByClientId(clientId) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE client_id = $1 ORDER BY created_at DESC`, [clientId]);
    return result.rows.map(r => this.mapToEntity(r));
  }

  async findByExternalId(externalId) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE external_id = $1`, [externalId]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async findByIdempotencyKey(key) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE idempotency_key = $1`, [key]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async findByBatchId(batchId) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE batch_id = $1`, [batchId]);
    return result.rows.map(r => this.mapToEntity(r));
  }
}
