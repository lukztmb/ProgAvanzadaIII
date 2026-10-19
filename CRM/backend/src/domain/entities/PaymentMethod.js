/**
 * PaymentMethod entity representing a client's payment method.
 */
export class PaymentMethod {
  /**
   * @param {Object} params
   * @param {number} params.id
   * @param {number} params.clientId
   * @param {string} params.type
   * @param {string} params.provider
   * @param {string} params.providerToken
   * @param {string} [params.status='active']
   * @param {Object} [params.meta={}]
   * @param {string|null} [params.createdAt=null]
   * @param {string|null} [params.updatedAt=null]
   */
  constructor({
    id,
    clientId,
    type,
    provider,
    providerToken,
    status = 'active',
    meta = {},
    createdAt = null,
    updatedAt = null
  }) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('PaymentMethod "id" must be a positive integer.');
    }
    if (!Number.isInteger(clientId) || clientId <= 0) {
      throw new Error('PaymentMethod "clientId" must be a positive integer.');
    }
    
    const validTypes = ['cbu_debit', 'credit_card_subscription', 'whatsapp_link'];
    if (!validTypes.includes(type)) {
      throw new Error(`PaymentMethod "type" must be one of: ${validTypes.join(', ')}.`);
    }

    const validProviders = ['pagos360', 'mercadopago'];
    if (!validProviders.includes(provider)) {
      throw new Error(`PaymentMethod "provider" must be one of: ${validProviders.join(', ')}.`);
    }

    if (typeof providerToken !== 'string' || !providerToken.trim()) {
      throw new Error('PaymentMethod "providerToken" must be a non-empty string.');
    }

    const validStatuses = ['active', 'suspended', 'cancelled'];
    if (!validStatuses.includes(status)) {
      throw new Error(`PaymentMethod "status" must be one of: ${validStatuses.join(', ')}.`);
    }

    if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) {
      throw new Error('PaymentMethod "meta" must be an object.');
    }

    if (createdAt !== null && typeof createdAt !== 'string') {
      throw new Error('PaymentMethod "createdAt" must be a string or null.');
    }

    if (updatedAt !== null && typeof updatedAt !== 'string') {
      throw new Error('PaymentMethod "updatedAt" must be a string or null.');
    }

    this.id = id;
    this.clientId = clientId;
    this.type = type;
    this.provider = provider;
    this.providerToken = providerToken;
    this.status = status;
    this.meta = meta;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }
}
