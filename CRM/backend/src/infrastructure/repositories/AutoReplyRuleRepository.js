import path from 'node:path';
import { BaseRepository } from './BaseRepository.js';
import { AutoReplyRule } from '../../domain/entities/AutoReplyRule.js';

export class AutoReplyRuleRepository extends BaseRepository {
  /**
   * @param {string} [dataDir='backend/data'] 
   */
  constructor(dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data')) {
    super(path.join(dataDir, 'auto_reply_rules.csv'), ['id', 'name', 'instanceKey', 'triggerType', 'trigger', 'templateId', 'status', 'createdAt']);
  }

  /**
   * @param {Object} rawRecord 
   * @returns {AutoReplyRule}
   */
  mapToEntity(rawRecord) {
    return new AutoReplyRule({
      id: parseInt(rawRecord.id, 10),
      name: rawRecord.name,
      instanceKey: rawRecord.instanceKey,
      triggerType: rawRecord.triggerType,
      trigger: rawRecord.trigger,
      templateId: parseInt(rawRecord.templateId, 10),
      status: rawRecord.status,
      createdAt: rawRecord.createdAt
    });
  }

  /**
   * @param {AutoReplyRule} entity 
   * @returns {Object}
   */
  mapToRaw(entity) {
    return {
      id: entity.id.toString(),
      name: entity.name,
      instanceKey: entity.instanceKey,
      triggerType: entity.triggerType,
      trigger: entity.trigger,
      templateId: entity.templateId.toString(),
      status: entity.status,
      createdAt: entity.createdAt
    };
  }

  /**
   * @param {string} instanceKey
   * @returns {AutoReplyRule[]}
   */
  findByInstanceKey(instanceKey) {
    return this.findAll().filter(rule => rule.instanceKey === instanceKey);
  }

  /**
   * @param {string} instanceKey
   * @returns {AutoReplyRule[]}
   */
  findActiveByInstanceKey(instanceKey) {
    return this.findByInstanceKey(instanceKey)
      .filter(rule => rule.status === 'active')
      .sort((a, b) => a.id - b.id);
  }

  /**
   * @param {string} instanceKey
   * @returns {number}
   */
  countActiveByInstance(instanceKey) {
    return this.findActiveByInstanceKey(instanceKey).length;
  }

  /**
   * @param {number} templateId
   * @returns {AutoReplyRule[]}
   */
  findByTemplateId(templateId) {
    return this.findAll().filter(rule => rule.templateId === templateId);
  }

  /**
   * @param {string} instanceKey
   */
  deleteByInstanceKey(instanceKey) {
    const allRecords = this.findAll();
    const remaining = allRecords.filter(rule => rule.instanceKey !== instanceKey);
    
    // Save remaining back to file
    const rawRecords = remaining.map(entity => this.mapToRaw(entity));
    this._writeAllRaw(rawRecords);
  }
}
