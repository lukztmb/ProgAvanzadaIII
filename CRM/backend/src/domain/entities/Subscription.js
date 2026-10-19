/**
 * Subscription entity representing a Mercado Pago recurring subscription (Preapproval).
 */
export class Subscription {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {number} params.clientId
   * @param {string|null} [params.mpPreapprovalPlanId=null]
   * @param {string|null} [params.mpPreapprovalId=null]
   * @param {string} [params.status='pending']
   * @param {string} params.reason
   * @param {number} params.amount
   * @param {number} [params.frequency=1]
   * @param {string} [params.frequencyType='months']
   * @param {string|null} [params.initPoint=null]
   * @param {string} params.externalReference
   * @param {string|null} [params.lastPaymentStatus=null]
   * @param {string|null} [params.lastPaymentDate=null]
   * @param {string|null} [params.createdAt=null]
   * @param {string|null} [params.updatedAt=null]
   */
  constructor({
    id,
    clientId,
    mpPreapprovalPlanId = null,
    mpPreapprovalId = null,
    status = 'pending',
    reason,
    amount,
    frequency = 1,
    frequencyType = 'months',
    initPoint = null,
    externalReference,
    lastPaymentStatus = null,
    lastPaymentDate = null,
    createdAt = null,
    updatedAt = null
  }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Subscription "id" must be a positive integer.');
    }

    if (!Number.isInteger(clientId) || clientId <= 0) {
      throw new Error('Subscription "clientId" must be a positive integer.');
    }

    if (mpPreapprovalPlanId !== null && typeof mpPreapprovalPlanId !== 'string') {
      throw new Error('Subscription "mpPreapprovalPlanId" must be a string or null.');
    }

    if (mpPreapprovalId !== null && typeof mpPreapprovalId !== 'string') {
      throw new Error('Subscription "mpPreapprovalId" must be a string or null.');
    }

    const validStatuses = ['pending', 'authorized', 'paused', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Subscription "status" must be one of: ${validStatuses.join(', ')}.`);
    }

    if (typeof reason !== 'string' || !reason.trim() || reason.length > 255) {
      throw new Error('Subscription "reason" must be a non-empty string up to 255 characters.');
    }

    if (typeof amount !== 'number' || amount <= 0 || Number.isNaN(amount)) {
      throw new Error('Subscription "amount" must be a number greater than 0.');
    }

    if (!Number.isInteger(frequency) || frequency <= 0) {
      throw new Error('Subscription "frequency" must be a positive integer.');
    }

    const validFrequencyTypes = ['months', 'days'];
    if (!validFrequencyTypes.includes(frequencyType)) {
      throw new Error(`Subscription "frequencyType" must be one of: ${validFrequencyTypes.join(', ')}.`);
    }

    if (initPoint !== null && typeof initPoint !== 'string') {
      throw new Error('Subscription "initPoint" must be a string or null.');
    }

    if (typeof externalReference !== 'string' || !externalReference.trim()) {
      throw new Error('Subscription "externalReference" must be a non-empty string.');
    }

    if (lastPaymentStatus !== null && typeof lastPaymentStatus !== 'string') {
      throw new Error('Subscription "lastPaymentStatus" must be a string or null.');
    }

    if (lastPaymentDate !== null && typeof lastPaymentDate !== 'string') {
      throw new Error('Subscription "lastPaymentDate" must be a string or null.');
    }

    if (createdAt !== null && typeof createdAt !== 'string') {
      throw new Error('Subscription "createdAt" must be a string or null.');
    }

    if (updatedAt !== null && typeof updatedAt !== 'string') {
      throw new Error('Subscription "updatedAt" must be a string or null.');
    }

    this.id = id;
    this.clientId = clientId;
    this.mpPreapprovalPlanId = mpPreapprovalPlanId;
    this.mpPreapprovalId = mpPreapprovalId;
    this.status = status;
    this.reason = reason;
    this.amount = amount;
    this.frequency = frequency;
    this.frequencyType = frequencyType;
    this.initPoint = initPoint;
    this.externalReference = externalReference;
    this.lastPaymentStatus = lastPaymentStatus;
    this.lastPaymentDate = lastPaymentDate;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }
}
