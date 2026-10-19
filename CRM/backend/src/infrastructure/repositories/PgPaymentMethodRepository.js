import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { PaymentMethod } from '../../domain/entities/PaymentMethod.js';
import { query } from '../database/PostgresConnection.js';

export class PgPaymentMethodRepository extends PostgresBaseRepository {
  constructor() {
    super('payment_methods');
  }

  get columns() {
    return ['id', 'client_id', 'type', 'provider', 'provider_token', 'status', 'meta', 'created_at', 'updated_at'];
  }

  mapToEntity(row) {
    return new PaymentMethod({
      id: row.id,
      clientId: row.client_id,
      type: row.type,
      provider: row.provider,
      providerToken: row.provider_token,
      status: row.status,
      meta: typeof row.meta === 'string' ? JSON.parse(row.meta) : (row.meta || {}),
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      updatedAt: row.updated_at?.toISOString?.() ?? (row.updated_at || null)
    });
  }

  mapToRaw(entity) {
    return {
      client_id: entity.clientId,
      type: entity.type,
      provider: entity.provider,
      provider_token: entity.providerToken,
      status: entity.status,
      meta: JSON.stringify(entity.meta),
      updated_at: new Date().toISOString()
    };
  }

  async findByClientId(clientId) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE client_id = $1 ORDER BY id`, [clientId]
    );
    return result.rows.map(r => this.mapToEntity(r));
  }

  async findActiveByClientId(clientId) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE client_id = $1 AND status = 'active' ORDER BY id`, [clientId]
    );
    return result.rows.map(r => this.mapToEntity(r));
  }

  async findActiveByTypeAndProvider(type, provider) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE type = $1 AND provider = $2 AND status = 'active' ORDER BY id`,
      [type, provider]
    );
    return result.rows.map(r => this.mapToEntity(r));
  }

  async findAllActive() {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE status = 'active' ORDER BY id`
    );
    return result.rows.map(r => this.mapToEntity(r));
  }
}
