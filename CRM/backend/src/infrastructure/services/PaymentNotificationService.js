/**
 * Service for sending WhatsApp payment notifications.
 * Uses a configurable WhatsApp instance defined by PAYMENT_NOTIFICATION_INSTANCE env var.
 */
export class PaymentNotificationService {
  /**
   * @param {Object} baileysClient - BaileysClient instance
   * @param {Object} clientRepo - PgClientRepository instance
   * @param {Object} [messageDispatcher] - Optional MessageDispatcher instance for reconnect-safe queuing
   */
  constructor(baileysClient, clientRepo, messageDispatcher = null) {
    this.baileysClient = baileysClient;
    this.clientRepo = clientRepo;
    this.messageDispatcher = messageDispatcher;
    this.instanceKey = process.env.PAYMENT_NOTIFICATION_INSTANCE || null;
  }

  /**
   * @private
   */
  async _dispatch(instanceKey, to, text) {
    if (this.messageDispatcher) {
      return await this.messageDispatcher.send({
        instanceKey,
        to,
        text,
        mode: 'queued'
      });
    }
    return await this.baileysClient.sendMessage(instanceKey, to, text);
  }

  /**
   * Send a WhatsApp notification about a payment result.
   * @param {number} clientId - Client ID
   * @param {number} amount - Payment amount
   * @param {string} status - Payment status ('approved', 'rejected', etc.)
   * @returns {Promise<{sent: boolean, message: string}>}
   */
  async notifyPaymentResult(clientId, amount, status) {
    if (!this.instanceKey) {
      console.warn('[PaymentNotification] PAYMENT_NOTIFICATION_INSTANCE not set, skipping notification.');
      return { sent: false, message: 'Instance not configured' };
    }

    try {
      const client = await this.clientRepo.findById(clientId);
      if (!client) {
        console.warn(`[PaymentNotification] Client ${clientId} not found.`);
        return { sent: false, message: 'Client not found' };
      }

      // Format amount for Argentine locale
      const formattedAmount = new Intl.NumberFormat('es-AR', {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);

      let text;
      if (status === 'approved') {
        text = `¡Hola ${client.name}! Recibimos tu pago de $${formattedAmount}. ¡Gracias!`;
      } else if (status === 'rejected') {
        text = `Hola ${client.name}, tu pago de $${formattedAmount} fue rechazado. Por favor intentá nuevamente o contactanos.`;
      } else {
        // Don't notify for other statuses
        return { sent: false, message: `Status '${status}' does not trigger notification` };
      }

      await this._dispatch(this.instanceKey, client.number, text);
      console.log(`[PaymentNotification] Sent ${status} notification to ${client.number}`);
      return { sent: true, message: text };
    } catch (error) {
      console.error(`[PaymentNotification] Error notifying client ${clientId}:`, error.message);
      return { sent: false, message: error.message };
    }
  }

  /**
   * Send a payment link to a client via WhatsApp.
   * @param {number} clientId - Client ID
   * @param {string} linkUrl - Payment link URL
   * @param {number} amount - Payment amount
   * @param {string} description - Payment description
   * @param {string} [instanceKey] - Override instance key for this message
   * @returns {Promise<{sent: boolean, message: string}>}
   */
  async sendPaymentLink(clientId, linkUrl, amount, description, instanceKey = null) {
    const instance = instanceKey || this.instanceKey;
    if (!instance) {
      console.warn('[PaymentNotification] No instance configured for sending payment link.');
      return { sent: false, message: 'Instance not configured' };
    }

    try {
      const client = await this.clientRepo.findById(clientId);
      if (!client) {
        console.warn(`[PaymentNotification] Client ${clientId} not found.`);
        return { sent: false, message: 'Client not found' };
      }

      const formattedAmount = new Intl.NumberFormat('es-AR', {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);

      const text = `Hola ${client.name}, te enviamos el link de pago por $${formattedAmount}:\n\n${linkUrl}\n\n${description ? `Concepto: ${description}` : ''}`;

      await this._dispatch(instance, client.number, text);
      console.log(`[PaymentNotification] Sent payment link to ${client.number} via ${instance}`);
      return { sent: true, message: text };
    } catch (error) {
      console.error(`[PaymentNotification] Error sending link to client ${clientId}:`, error.message);
      return { sent: false, message: error.message };
    }
  }
}
