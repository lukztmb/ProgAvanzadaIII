export class ScheduleConfig {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {number} params.contactId
   * @param {string} params.instanceKey
   * @param {number} params.intervalDays
   * @param {string} params.startDate
   * @param {string} params.nextSendDate
   * @param {number} params.templateId
   * @param {string} params.status
   * @param {string|null} [params.lastSentAt=null]
   */
  constructor({
    id,
    contactId,
    instanceKey,
    intervalDays,
    startDate,
    nextSendDate,
    templateId,
    status,
    lastSentAt = null
  }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('ScheduleConfig "id" must be a positive integer.');
    }
    if (!Number.isInteger(contactId) || contactId <= 0) {
      throw new Error('ScheduleConfig "contactId" must be a positive integer.');
    }
    if (typeof instanceKey !== 'string' || !instanceKey.trim()) {
      throw new Error('ScheduleConfig "instanceKey" must be a non-empty string.');
    }
    if (!Number.isInteger(intervalDays) || intervalDays < 1) {
      throw new Error('ScheduleConfig "intervalDays" must be an integer >= 1.');
    }
    
    const dateRegex = /^\d{2}\/\d{2}\/\d{4}$/;
    if (!dateRegex.test(startDate)) {
      throw new Error('ScheduleConfig "startDate" must be in DD/MM/AAAA format.');
    }
    if (!dateRegex.test(nextSendDate)) {
      throw new Error('ScheduleConfig "nextSendDate" must be in DD/MM/AAAA format.');
    }

    if (!Number.isInteger(templateId) || templateId <= 0) {
      throw new Error('ScheduleConfig "templateId" must be a positive integer.');
    }

    if (status !== 'active' && status !== 'paused') {
      throw new Error('ScheduleConfig "status" must be "active" or "paused".');
    }

    if (lastSentAt !== null) {
      const dateTimeRegex = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/;
      if (!dateTimeRegex.test(lastSentAt)) {
         throw new Error('ScheduleConfig "lastSentAt" must be in DD/MM/AAAA HH:mm:ss format or null.');
      }
    }

    this.id = id;
    this.contactId = contactId;
    this.instanceKey = instanceKey.trim();
    this.intervalDays = intervalDays;
    this.startDate = startDate;
    this.nextSendDate = nextSendDate;
    this.templateId = templateId;
    this.status = status;
    this.lastSentAt = lastSentAt;
  }
}
