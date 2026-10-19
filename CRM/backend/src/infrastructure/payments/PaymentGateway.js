/**
 * Abstract payment gateway interface.
 * Implementations: MercadoPagoService, Pagos360Service
 */
export class PaymentGateway {
  constructor(providerName) {
    if (new.target === PaymentGateway) {
      throw new Error('PaymentGateway is abstract and cannot be instantiated directly.');
    }
    this.providerName = providerName;
  }

  /**
   * Create a payment link (for WhatsApp link or credit card subscription).
   * @param {Object} params
   * @param {number} params.amount
   * @param {string} params.currency
   * @param {string} params.description
   * @param {string} params.externalReference - Your internal ID for this transaction
   * @param {string} params.payerEmail
   * @param {string} [params.callbackUrl]
   * @returns {Promise<{linkUrl: string, externalId: string, raw: Object}>}
   */
  async createPaymentLink(params) {
    throw new Error('createPaymentLink() must be implemented by subclass.');
  }

  /**
   * Create a credit card subscription (recurring payment).
   * @param {Object} params
   * @param {number} params.amount
   * @param {string} params.description
   * @param {string} params.payerEmail
   * @param {string} params.cardToken
   * @param {string} params.externalReference
   * @returns {Promise<{subscriptionId: string, externalId: string, raw: Object}>}
   */
  async createSubscription(params) {
    throw new Error('createSubscription() must be implemented by subclass.');
  }

  /**
   * Submit a batch of CBU direct debit requests.
   * @param {Object} params
   * @param {Array<{cbu: string, amount: number, description: string, externalReference: string}>} params.items
   * @param {Date} params.debitDate
   * @returns {Promise<{batchId: string, raw: Object}>}
   */
  async submitDebitBatch(params) {
    throw new Error('submitDebitBatch() must be implemented by subclass.');
  }

  /**
   * Validate and parse an incoming webhook payload.
   * @param {Object} headers - Request headers
   * @param {Object|string} body - Raw request body
   * @param {string} secret - Webhook secret for HMAC verification
   * @returns {Promise<{isValid: boolean, eventType: string, externalId: string, status: string, raw: Object}>}
   */
  async parseWebhook(headers, body, secret) {
    throw new Error('parseWebhook() must be implemented by subclass.');
  }

  /**
   * Get the status of a payment by its external ID.
   * @param {string} externalId
   * @returns {Promise<{status: string, raw: Object}>}
   */
  async getPaymentStatus(externalId) {
    throw new Error('getPaymentStatus() must be implemented by subclass.');
  }
}
