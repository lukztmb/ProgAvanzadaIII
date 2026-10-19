import { query } from '../../infrastructure/database/PostgresConnection.js';

/**
 * Use case: Process incoming Mercado Pago webhook events for subscriptions.
 * Handles two event types:
 * - `preapproval`: Subscription lifecycle (created, authorized, paused, cancelled)
 * - `payment`: Recurring payment result (approved, rejected)
 *
 * Guarantees:
 * - Cryptographic signature validation (fail-closed)
 * - Idempotency: duplicate webhooks with same status are skipped
 * - Traceability via external_reference mapped to client ID
 */
export class ProcessMpSubscriptionWebhook {
  /**
   * @param {Object} subscriptionRepo - PgSubscriptionRepository instance
   * @param {Object} transactionRepo - PgPaymentTransactionRepository instance
   * @param {Object} clientRepo - PgClientRepository instance
   * @param {Object} mpSubscriptionService - MpSubscriptionService instance
   * @param {Object} [notificationService] - PaymentNotificationService instance
   */
  constructor(subscriptionRepo, transactionRepo, clientRepo, mpSubscriptionService, notificationService = null) {
    if (!subscriptionRepo) throw new Error('ProcessMpSubscriptionWebhook: subscriptionRepo is required');
    if (!transactionRepo) throw new Error('ProcessMpSubscriptionWebhook: transactionRepo is required');
    if (!clientRepo) throw new Error('ProcessMpSubscriptionWebhook: clientRepo is required');
    if (!mpSubscriptionService) throw new Error('ProcessMpSubscriptionWebhook: mpSubscriptionService is required');

    this.subscriptionRepo = subscriptionRepo;
    this.transactionRepo = transactionRepo;
    this.clientRepo = clientRepo;
    this.mpSubscriptionService = mpSubscriptionService;
    this.notificationService = notificationService;
  }

  /**
   * @param {Object} params
   * @param {Object} params.headers - Express request headers
   * @param {Object} params.body - Webhook body
   * @returns {Promise<{processed: boolean, eventType: string, detail: string}>}
   */
  async execute({ headers, body }) {
    console.log('[ProcessMpSubscriptionWebhook] Received webhook');

    // 1. Validate signature (fail-closed)
    const isValid = this.mpSubscriptionService.validateWebhookSignature(headers, body);
    if (!isValid) {
      console.error('[ProcessMpSubscriptionWebhook] Invalid webhook signature');
      throw new Error('Invalid webhook signature');
    }

    // 2. Extract type and data.id from body
    const type = body?.type || body?.topic;
    const dataId = body?.data?.id;
    if (!dataId) {
      console.warn('[ProcessMpSubscriptionWebhook] No data.id in webhook body');
      return { processed: false, eventType: type || 'unknown', detail: 'No data.id in webhook' };
    }

    // 3. Discriminate by type
    if (type === 'subscription_preapproval' || type === 'preapproval') {
      return this._handlePreapproval(dataId);
    } else if (type === 'payment') {
      return this._handlePayment(dataId);
    } else {
      console.log(`[ProcessMpSubscriptionWebhook] Ignoring event type: ${type}`);
      return { processed: false, eventType: type, detail: 'Unhandled event type' };
    }
  }

  /**
   * Handle preapproval events (subscription lifecycle).
   * Fetches preapproval details from MP, finds/creates subscription in DB.
   *
   * @param {string|number} preapprovalId
   * @returns {Promise<{processed: boolean, eventType: string, detail: string}>}
   */
  async _handlePreapproval(preapprovalId) {
    const idStr = preapprovalId.toString();
    console.log(`[ProcessMpSubscriptionWebhook] Handling preapproval ID: ${idStr}`);

    // 1. Fetch preapproval details from MP API
    const preapprovalData = await this.mpSubscriptionService.getPreapproval(idStr);

    // 2. Find existing subscription by mp_preapproval_id
    let subscription = await this.subscriptionRepo.findByMpPreapprovalId(idStr);

    // 3. Map MP status to internal status
    const newStatus = this._mapPreapprovalStatus(preapprovalData.status);

    // 4. If not found, try by external_reference and update with mp_preapproval_id
    if (!subscription && preapprovalData.externalReference) {
      subscription = await this.subscriptionRepo.findByExternalReference(preapprovalData.externalReference);
      if (subscription) {
        subscription = await this.subscriptionRepo.update(subscription.id, {
          mpPreapprovalId: idStr
        });
      }
    }

    // 5. Idempotency check: if status unchanged, skip
    if (subscription && subscription.status === newStatus) {
      console.log(`[ProcessMpSubscriptionWebhook] Subscription #${subscription.id} already in status ${newStatus}, skipping`);
      return { processed: false, eventType: 'preapproval', detail: `Already in status ${newStatus}` };
    }

    // 6. Update subscription status
    if (subscription) {
      await this.subscriptionRepo.update(subscription.id, {
        status: newStatus,
        mpPreapprovalId: idStr
      });

      // Also update client's mp_subscription_status
      try {
        await query(
          'UPDATE clients SET mp_subscription_status = $1, updated_at = NOW() WHERE id = $2',
          [newStatus, subscription.clientId]
        );
      } catch (err) {
        console.error(`[ProcessMpSubscriptionWebhook] Failed to update client ${subscription.clientId} mp_subscription_status:`, err.message);
      }
    } else {
      console.warn(`[ProcessMpSubscriptionWebhook] No subscription found in DB for preapproval ${idStr} or ref ${preapprovalData.externalReference}`);
      return { processed: false, eventType: 'preapproval', detail: `No subscription record found for preapproval ${idStr}` };
    }

    return { processed: true, eventType: 'preapproval', detail: `Status → ${newStatus}` };
  }

  /**
   * Handle payment events (recurring charge result).
   * Fetches payment details, updates subscription's lastPaymentStatus,
   * and creates a PaymentTransaction for audit trail.
   *
   * @param {string|number} paymentId
   * @returns {Promise<{processed: boolean, eventType: string, detail: string}>}
   */
  async _handlePayment(paymentId) {
    const idStr = paymentId.toString();
    console.log(`[ProcessMpSubscriptionWebhook] Handling payment ID: ${idStr}`);

    // 1. Fetch payment details from MP API
    const paymentData = await this.mpSubscriptionService.getPaymentDetails(idStr);

    // 2. Find subscription by external_reference
    let subscription = null;
    if (paymentData.externalReference) {
      subscription = await this.subscriptionRepo.findByExternalReference(paymentData.externalReference);
    }

    if (!subscription) {
      console.log(`[ProcessMpSubscriptionWebhook] Payment ${idStr} with externalRef "${paymentData.externalReference}" does not match any subscription.`);
      return { processed: false, eventType: 'payment', detail: 'No subscription matching external_reference' };
    }

    // 3. Update subscription's lastPaymentStatus and lastPaymentDate
    const paymentStatus = paymentData.status; // e.g. 'approved', 'rejected'
    const nowIso = new Date().toISOString();

    await this.subscriptionRepo.update(subscription.id, {
      lastPaymentStatus: paymentStatus,
      lastPaymentDate: nowIso
    });

    // 4. Create PaymentTransaction record for audit trail / traceability
    const idempotencyKey = `mp_sub_pay_${idStr}`;
    let existingTxn = await this.transactionRepo.findByIdempotencyKey(idempotencyKey);
    if (!existingTxn) {
      await this.transactionRepo.create({
        clientId: subscription.clientId,
        paymentMethodId: null,
        batchId: null,
        amount: Number(paymentData.amount) || Number(subscription.amount),
        currency: 'ARS',
        status: paymentStatus,
        externalId: idStr,
        provider: 'mercadopago',
        type: 'subscription',
        idempotencyKey,
        rawWebhookPayload: paymentData.raw || null,
        description: `Cobro de suscripción MP: ${subscription.reason}`,
        paidAt: paymentStatus === 'approved' ? nowIso : null
      });
      console.log(`[ProcessMpSubscriptionWebhook] Created PaymentTransaction for recurring payment ${idStr}`);
    } else {
      console.log(`[ProcessMpSubscriptionWebhook] Transaction already exists for idempotency key ${idempotencyKey}`);
    }

    // 5. Send WhatsApp notification via notificationService if approved/rejected
    if (this.notificationService && (paymentStatus === 'approved' || paymentStatus === 'rejected')) {
      try {
        await this.notificationService.notifyPaymentResult(
          subscription.clientId,
          paymentData.amount || subscription.amount,
          paymentStatus
        );
      } catch (notifyErr) {
        console.error(`[ProcessMpSubscriptionWebhook] Error sending WhatsApp notification:`, notifyErr.message);
      }
    }

    // 6. Return result
    return {
      processed: true,
      eventType: 'payment',
      detail: `Recurring payment ${paymentStatus} for subscription #${subscription.id}`
    };
  }

  /**
   * Map MP preapproval status to domain status.
   * @param {string} mpStatus
   * @returns {string}
   */
  _mapPreapprovalStatus(mpStatus) {
    switch (mpStatus) {
      case 'authorized': return 'authorized';
      case 'pending': return 'pending';
      case 'paused': return 'paused';
      case 'cancelled': return 'cancelled';
      default: return 'pending';
    }
  }
}
