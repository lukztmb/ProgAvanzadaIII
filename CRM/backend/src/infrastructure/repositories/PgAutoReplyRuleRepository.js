import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { AutoReplyRule } from '../../domain/entities/AutoReplyRule.js';
import { query } from '../database/PostgresConnection.js';

export class PgAutoReplyRuleRepository extends PostgresBaseRepository {
  constructor() {
    super('auto_reply_rules');
  }
  
  get columns() {
    return ['id', 'name', 'instance_key', 'trigger_type', 'trigger_text', 'template_id', 'status', 'created_at'];
  }
  
  mapToEntity(row) {
    return new AutoReplyRule({
      id: row.id,
      name: row.name,
      instanceKey: row.instance_key,
      triggerType: row.trigger_type,
      trigger: row.trigger_text,
      templateId: row.template_id,
      status: row.status,
      createdAt: row.created_at
    });
  }
  
  mapToRaw(entity) {
    return {
      name: entity.name,
      instance_key: entity.instanceKey,
      trigger_type: entity.triggerType,
      trigger_text: entity.trigger,
      template_id: entity.templateId,
      status: entity.status,
      created_at: entity.createdAt
    };
  }

  async findByInstanceKey(instanceKey) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE instance_key = $1`, [instanceKey]);
    return result.rows.map(r => this.mapToEntity(r));
  }
  
  async findActiveByInstanceKey(instanceKey) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE instance_key = $1 AND status = 'active' ORDER BY id`, [instanceKey]);
    return result.rows.map(r => this.mapToEntity(r));
  }
  
  async countActiveByInstance(instanceKey) {
    const result = await query(`SELECT COUNT(*) FROM ${this.tableName} WHERE instance_key = $1 AND status = 'active'`, [instanceKey]);
    return parseInt(result.rows[0].count, 10);
  }
  
  async findByTemplateId(templateId) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE template_id = $1`, [templateId]);
    return result.rows.map(r => this.mapToEntity(r));
  }
  
  async deleteByInstanceKey(instanceKey) {
    const result = await query(`DELETE FROM ${this.tableName} WHERE instance_key = $1`, [instanceKey]);
    return result.rowCount > 0;
  }
}
