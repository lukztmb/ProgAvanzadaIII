import { PaymentGatewayFactory } from '../../infrastructure/payments/PaymentGatewayFactory.js';

export class ProcessWebhook {
  constructor(transactionRepo, clientRepo) {
    this.transactionRepo = transactionRepo;
    this.clientRepo = clientRepo;
  }

  async execute({ provider, headers, body }) {
    console.log(`[ProcessWebhook] Processing webhook for provider ${provider}`);

    const gateway = PaymentGatewayFactory.create(provider);
    const secret = provider === 'mercadopago'
      ? (process.env.MP_WEBHOOK_SECRET || process.env.MERCADOPAGO_WEBHOOK_SECRET)
      : process.env.PAGOS360_WEBHOOK_SECRET;

    const webhookData = await gateway.parseWebhook(headers, body, secret);

    if (!webhookData.isValid) {
      console.error('[ProcessWebhook] Invalid webhook signature');
      throw new Error('Invalid webhook signature');
    }

    if (!webhookData.externalId) {
      console.log('[ProcessWebhook] Webhook missing externalId, skipping');
      return { isNew: false };
    }

    let transaction;
    // Prefer idempotencyKey since externalId might be the preference ID
    if (webhookData.idempotencyKey) {
      transaction = await this.transactionRepo.findByIdempotencyKey(webhookData.idempotencyKey);
    }
    
    if (!transaction && webhookData.externalId) {
      transaction = await this.transactionRepo.findByExternalId(webhookData.externalId);
    }

    if (!transaction) {
      console.warn(`[ProcessWebhook] Transaction not found for externalId: ${webhookData.externalId}`);
      return { isNew: false, eventType: webhookData.eventType, transaction: null };
    }

    // Strict State Transition & Idempotency Check
    if (transaction.status === webhookData.status) {
      console.log(`[ProcessWebhook] Transaction ${transaction.id} already processed with status ${transaction.status}`);
      return { transaction, eventType: webhookData.eventType, isNew: false };
    }
    
    // Cannot go backwards from terminal states (approved, refunded, cancelled) unless it's a valid transition
    const terminalStates = ['approved', 'refunded', 'cancelled'];
    if (terminalStates.includes(transaction.status) && webhookData.status === 'pending') {
      console.warn(`[ProcessWebhook] Invalid state transition for ${transaction.id} from ${transaction.status} to pending. Ignoring.`);
      return { transaction, eventType: webhookData.eventType, isNew: false };
    }

    // Update transaction
    const updateData = {
      status: webhookData.status,
      rawWebhookPayload: webhookData.raw
    };

    if (webhookData.status === 'approved') {
      updateData.paidAt = new Date().toISOString();
    }

    const updatedTransaction = await this.transactionRepo.update(transaction.id, updateData);
    console.log(`[ProcessWebhook] Updated transaction ${transaction.id} to status ${webhookData.status}`);

    return {
      transaction: updatedTransaction,
      eventType: webhookData.eventType,
      isNew: true
    };
  }
}
