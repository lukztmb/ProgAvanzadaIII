/**
 * DebitBatch entity representing a batch of payments submitted to a provider.
 */
export class DebitBatch {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {string} params.provider
   * @param {string} params.executionDate
   * @param {string} [params.status='generated']
   * @param {number} [params.totalAmount=0]
   * @param {number} [params.totalItems=0]
   * @param {number} [params.successCount=0]
   * @param {number} [params.failureCount=0]
   * @param {string|null} [params.providerBatchId=null]
   * @param {string|null} [params.createdAt=null]
   * @param {string|null} [params.completedAt=null]
   */
  constructor({
    id,
    provider,
    executionDate,
    status = 'generated',
    totalAmount = 0,
    totalItems = 0,
    successCount = 0,
    failureCount = 0,
    providerBatchId = null,
    createdAt = null,
    completedAt = null
  }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('DebitBatch "id" must be a positive integer.');
    }

    const validProviders = ['pagos360', 'mercadopago'];
    if (!validProviders.includes(provider)) {
      throw new Error(`DebitBatch "provider" must be one of: ${validProviders.join(', ')}.`);
    }

    if (typeof executionDate !== 'string' || !executionDate.trim()) {
      throw new Error('DebitBatch "executionDate" must be a non-empty string.');
    }

    const validStatuses = ['generated', 'submitted', 'partial', 'completed', 'failed'];
    if (!validStatuses.includes(status)) {
      throw new Error(`DebitBatch "status" must be one of: ${validStatuses.join(', ')}.`);
    }

    if (typeof totalAmount !== 'number' || totalAmount < 0 || Number.isNaN(totalAmount)) {
      throw new Error('DebitBatch "totalAmount" must be a non-negative number.');
    }

    if (!Number.isInteger(totalItems) || totalItems < 0) {
      throw new Error('DebitBatch "totalItems" must be a non-negative integer.');
    }

    if (!Number.isInteger(successCount) || successCount < 0) {
      throw new Error('DebitBatch "successCount" must be a non-negative integer.');
    }

    if (!Number.isInteger(failureCount) || failureCount < 0) {
      throw new Error('DebitBatch "failureCount" must be a non-negative integer.');
    }

    if (providerBatchId !== null && (typeof providerBatchId !== 'string' || !providerBatchId.trim())) {
      throw new Error('DebitBatch "providerBatchId" must be a non-empty string or null.');
    }

    if (createdAt !== null && typeof createdAt !== 'string') {
      throw new Error('DebitBatch "createdAt" must be a string or null.');
    }

    if (completedAt !== null && typeof completedAt !== 'string') {
      throw new Error('DebitBatch "completedAt" must be a string or null.');
    }

    this.id = id;
    this.provider = provider;
    this.executionDate = executionDate;
    this.status = status;
    this.totalAmount = totalAmount;
    this.totalItems = totalItems;
    this.successCount = successCount;
    this.failureCount = failureCount;
    this.providerBatchId = providerBatchId;
    this.createdAt = createdAt;
    this.completedAt = completedAt;
  }
}
