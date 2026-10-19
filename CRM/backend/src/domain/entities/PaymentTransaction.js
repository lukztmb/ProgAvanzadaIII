/**
 * PaymentTransaction entity representing a single payment transaction.
 */
export class PaymentTransaction {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {number|null} [params.paymentMethodId=null]
   * @param {number} params.clientId
   * @param {string|null} [params.externalId=null]
   * @param {string} params.provider
   * @param {string} params.type
   * @param {number} params.amount
   * @param {string} [params.currency='ARS']
   * @param {string} [params.status='pending']
   * @param {string|null} [params.idempotencyKey=null]
   * @param {number|null} [params.batchId=null]
   * @param {Object|null} [params.rawWebhookPayload=null]
   * @param {string|null} [params.description=null]
   * @param {string|null} [params.createdAt=null]
   * @param {string|null} [params.paidAt=null]
   */
  constructor({
    id,
    paymentMethodId = null,
    clientId,
    externalId = null,
    provider,
    type,
    amount,
    currency = 'ARS',
    status = 'pending',
    idempotencyKey = null,
    batchId = null,
    rawWebhookPayload = null,
    description = null,
    createdAt = null,
    paidAt = null
  }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('PaymentTransaction "id" must be a positive integer.');
    }

    if (paymentMethodId !== null && (!Number.isInteger(paymentMethodId) || paymentMethodId <= 0)) {
      throw new Error('PaymentTransaction "paymentMethodId" must be a positive integer or null.');
    }

    if (!Number.isInteger(clientId) || clientId <= 0) {
      throw new Error('PaymentTransaction "clientId" must be a positive integer.');
    }

    if (externalId !== null) {
      if (typeof externalId !== 'string' || !externalId.trim()) {
        throw new Error('PaymentTransaction "externalId" must be a non-empty string or null.');
      }
    }

    const validProviders = ['pagos360', 'mercadopago'];
    if (!validProviders.includes(provider)) {
      throw new Error(`PaymentTransaction "provider" must be one of: ${validProviders.join(', ')}.`);
    }

    const validTypes = ['debit', 'link', 'subscription'];
    if (!validTypes.includes(type)) {
      throw new Error(`PaymentTransaction "type" must be one of: ${validTypes.join(', ')}.`);
    }

    if (typeof amount !== 'number' || amount <= 0 || Number.isNaN(amount)) {
      throw new Error('PaymentTransaction "amount" must be a number greater than 0.');
    }

    if (typeof currency !== 'string' || currency.length > 3) {
      throw new Error('PaymentTransaction "currency" must be a string up to 3 characters.');
    }

    const validStatuses = ['pending', 'approved', 'rejected', 'refunded', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new Error(`PaymentTransaction "status" must be one of: ${validStatuses.join(', ')}.`);
    }

    if (idempotencyKey !== null && typeof idempotencyKey !== 'string') {
      throw new Error('PaymentTransaction "idempotencyKey" must be a string or null.');
    }

    if (batchId !== null && (!Number.isInteger(batchId) || batchId <= 0)) {
      throw new Error('PaymentTransaction "batchId" must be a positive integer or null.');
    }

    if (rawWebhookPayload !== null) {
      if (typeof rawWebhookPayload !== 'object' || Array.isArray(rawWebhookPayload)) {
        throw new Error('PaymentTransaction "rawWebhookPayload" must be an object or null.');
      }
    }

    if (description !== null && typeof description !== 'string') {
      throw new Error('PaymentTransaction "description" must be a string or null.');
    }

    if (createdAt !== null && typeof createdAt !== 'string') {
      throw new Error('PaymentTransaction "createdAt" must be a string or null.');
    }

    if (paidAt !== null && typeof paidAt !== 'string') {
      throw new Error('PaymentTransaction "paidAt" must be a string or null.');
    }

    this.id = id;
    this.paymentMethodId = paymentMethodId;
    this.clientId = clientId;
    this.externalId = externalId;
    this.provider = provider;
    this.type = type;
    this.amount = amount;
    this.currency = currency;
    this.status = status;
    this.idempotencyKey = idempotencyKey;
    this.batchId = batchId;
    this.rawWebhookPayload = rawWebhookPayload;
    this.description = description;
    this.createdAt = createdAt;
    this.paidAt = paidAt;
  }
}
