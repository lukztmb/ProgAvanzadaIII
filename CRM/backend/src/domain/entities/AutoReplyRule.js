export class AutoReplyRule {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {string} params.name
   * @param {string} params.instanceKey
   * @param {string} params.triggerType
   * @param {string} params.trigger
   * @param {number} params.templateId
   * @param {string} params.status
   * @param {string} params.createdAt
   */
  constructor({ id, name, instanceKey, triggerType, trigger, templateId, status, createdAt }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('AutoReplyRule "id" must be a positive integer.');
    }

    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('AutoReplyRule "name" must be a non-empty string.');
    }
    const trimmedName = name.trim();
    if (trimmedName.length > 60) {
      throw new Error('AutoReplyRule "name" cannot exceed 60 characters.');
    }

    if (typeof instanceKey !== 'string' || !instanceKey.trim()) {
      throw new Error('AutoReplyRule "instanceKey" must be a non-empty string.');
    }

    if (triggerType !== 'keyword' && triggerType !== 'regex') {
      throw new Error('AutoReplyRule "triggerType" must be "keyword" or "regex".');
    }

    if (typeof trigger !== 'string' || !trigger.trim()) {
      throw new Error('AutoReplyRule "trigger" must be a non-empty string.');
    }
    const trimmedTrigger = trigger.trim();

    if (triggerType === 'regex') {
      try {
        new RegExp(trimmedTrigger);
      } catch (e) {
        throw new Error(`AutoReplyRule "trigger" is not a valid regex: ${e.message}`);
      }
    }

    if (!Number.isInteger(templateId) || templateId <= 0) {
      throw new Error('AutoReplyRule "templateId" must be a positive integer.');
    }

    if (status !== 'active' && status !== 'paused') {
      throw new Error('AutoReplyRule "status" must be "active" or "paused".');
    }

    if (typeof createdAt !== 'string' || !createdAt.trim()) {
      throw new Error('AutoReplyRule "createdAt" must be a non-empty string.');
    }

    this.id = id;
    this.name = trimmedName;
    this.instanceKey = instanceKey.trim();
    this.triggerType = triggerType;
    this.trigger = trimmedTrigger;
    this.templateId = templateId;
    this.status = status;
    this.createdAt = createdAt.trim();
  }
}
