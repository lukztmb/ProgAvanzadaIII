import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { Subscription } from '../../domain/entities/Subscription.js';
import { query } from '../database/PostgresConnection.js';

/**
 * PostgreSQL repository implementation for Mercado Pago Subscriptions.
 */
export class PgSubscriptionRepository extends PostgresBaseRepository {
  constructor() {
    super('mp_subscriptions');
  }

  get columns() {
    return [
      'id',
      'client_id',
      'mp_preapproval_plan_id',
      'mp_preapproval_id',
      'status',
      'reason',
      'amount',
      'frequency',
      'frequency_type',
      'init_point',
      'external_reference',
      'last_payment_status',
      'last_payment_date',
      'created_at',
      'updated_at'
    ];
  }

  /**
   * Maps a database row (snake_case) to a Subscription domain entity (camelCase).
   * @param {Object} row
   * @returns {Subscription}
   */
  mapToEntity(row) {
    return new Subscription({
      id: row.id,
      clientId: row.client_id ?? row.clientId,
      mpPreapprovalPlanId: row.mp_preapproval_plan_id ?? row.mpPreapprovalPlanId ?? null,
      mpPreapprovalId: row.mp_preapproval_id ?? row.mpPreapprovalId ?? null,
      status: row.status,
      reason: row.reason,
      amount: typeof row.amount === 'string' ? parseFloat(row.amount) : row.amount,
      frequency: row.frequency,
      frequencyType: row.frequency_type ?? row.frequencyType,
      initPoint: row.init_point ?? row.initPoint ?? null,
      externalReference: row.external_reference ?? row.externalReference,
      lastPaymentStatus: row.last_payment_status ?? row.lastPaymentStatus ?? null,
      lastPaymentDate: row.last_payment_date?.toISOString?.() ?? (row.last_payment_date || null),
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      updatedAt: row.updated_at?.toISOString?.() ?? (row.updated_at || null)
    });
  }

  /**
   * Maps a Subscription entity or plain object (camelCase) to database column format (snake_case).
   * @param {Subscription|Object} entity
   * @returns {Object}
   */
  mapToRaw(entity) {
    return {
      client_id: entity.clientId,
      mp_preapproval_plan_id: entity.mpPreapprovalPlanId ?? null,
      mp_preapproval_id: entity.mpPreapprovalId ?? null,
      status: entity.status,
      reason: entity.reason,
      amount: entity.amount,
      frequency: entity.frequency,
      frequency_type: entity.frequencyType,
      init_point: entity.initPoint ?? null,
      external_reference: entity.externalReference,
      last_payment_status: entity.lastPaymentStatus ?? null,
      last_payment_date: entity.lastPaymentDate ?? null,
      updated_at: new Date().toISOString()
    };
  }

  /**
   * Finds all subscriptions ordered by created_at DESC.
   * @returns {Promise<Subscription[]>}
   */
  async findAll() {
    const text = `SELECT * FROM ${this.tableName} ORDER BY created_at DESC`;
    const result = await query(text);
    return result.rows.map(row => this.mapToEntity(row));
  }

  /**
   * Finds all subscriptions for a specific client ordered by created_at DESC.
   * @param {number} clientId
   * @returns {Promise<Subscription[]>}
   */
  async findByClientId(clientId) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE client_id = $1 ORDER BY created_at DESC`,
      [clientId]
    );
    return result.rows.map(r => this.mapToEntity(r));
  }

  /**
   * Finds a subscription by its Mercado Pago preapproval ID.
   * @param {string} mpId
   * @returns {Promise<Subscription|null>}
   */
  async findByMpPreapprovalId(mpId) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE mp_preapproval_id = $1`,
      [mpId]
    );
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  /**
   * Finds a subscription by its external reference.
   * @param {string} ref
   * @returns {Promise<Subscription|null>}
   */
  async findByExternalReference(ref) {
    const result = await query(
      `SELECT * FROM ${this.tableName} WHERE external_reference = $1`,
      [ref]
    );
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  /**
   * Updates a subscription identified by its Mercado Pago preapproval ID.
   * @param {string} mpId
   * @param {Partial<Subscription>|Object} data
   * @returns {Promise<Subscription|null>}
   */
  async updateByMpPreapprovalId(mpId, data) {
    const existing = await this.findByMpPreapprovalId(mpId);
    if (!existing) return null;
    return this.update(existing.id, data);
  }
}
