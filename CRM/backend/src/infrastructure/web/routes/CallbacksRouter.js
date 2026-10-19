import express from 'express';
import { ProcessWebhook } from '../../../application/usecases/ProcessWebhook.js';
import { ProcessMpSubscriptionWebhook } from '../../../application/usecases/ProcessMpSubscriptionWebhook.js';

/**
 * Creates the webhook callbacks router.
 * @param {Object} transactionRepo - PgPaymentTransactionRepository instance
 * @param {Object} clientRepo - PgClientRepository instance
 * @param {Object} notificationService - PaymentNotificationService instance
 * @param {Object} [subscriptionRepo] - PgSubscriptionRepository instance
 * @param {Object} [mpSubscriptionService] - MpSubscriptionService instance
 * @returns {express.Router}
 */
export function createCallbacksRouter(transactionRepo, clientRepo, notificationService, subscriptionRepo, mpSubscriptionService) {
  const router = express.Router();
  const processWebhookUC = new ProcessWebhook(transactionRepo, clientRepo);

  let processMpSubWebhookUC = null;
  if (subscriptionRepo && mpSubscriptionService) {
    processMpSubWebhookUC = new ProcessMpSubscriptionWebhook(
      subscriptionRepo,
      transactionRepo,
      clientRepo,
      mpSubscriptionService,
      notificationService
    );
  }

  router.post('/mercadopago', async (req, res) => {
    console.log('[Webhook:MP] Received callback');
    res.status(200).json({ received: true });

    try {
      const type = req.body?.type || req.body?.topic;

      // If type is subscription_preapproval or preapproval, delegate to subscription processor
      if (type === 'subscription_preapproval' || type === 'preapproval') {
        if (processMpSubWebhookUC) {
          const subResult = await processMpSubWebhookUC.execute({
            headers: req.headers,
            body: req.body
          });
          console.log(`[Webhook:MP] Processed subscription preapproval:`, subResult);
          return;
        } else {
          console.warn('[Webhook:MP] Subscription webhook received but ProcessMpSubscriptionWebhook not initialized');
        }
      }

      // If type is payment, check if it belongs to a subscription first
      if (type === 'payment' && processMpSubWebhookUC) {
        try {
          const subResult = await processMpSubWebhookUC.execute({
            headers: req.headers,
            body: req.body
          });
          if (subResult.processed) {
            console.log(`[Webhook:MP] Processed recurring subscription payment:`, subResult);
            return;
          }
        } catch (subErr) {
          // If signature check failed or unexpected error, log and fall through or halt if signature invalid
          if (subErr.message === 'Invalid webhook signature') {
            console.error('[Webhook:MP] Invalid signature on subscription payment check:', subErr.message);
            return;
          }
          console.log('[Webhook:MP] Subscription check skipped, falling back to standard webhook:', subErr.message);
        }
      }

      // Existing standard payment webhook handling
      const result = await processWebhookUC.execute({
        provider: 'mercadopago',
        headers: req.headers,
        body: req.body
      });
      console.log(`[Webhook:MP] Processed: ${result.eventType}, txn: ${result.transaction?.id}, isNew: ${result.isNew}`);

      // Send WhatsApp notification for new payment results
      if (result.isNew && result.transaction && notificationService) {
        await notificationService.notifyPaymentResult(
          result.transaction.clientId,
          result.transaction.amount,
          result.transaction.status
        );
      }
    } catch (error) {
      console.error('[Webhook:MP] Processing error:', error.message);
    }
  });

  router.post('/pagos360', async (req, res) => {
    console.log('[Webhook:P360] Received callback');
    res.status(200).json({ received: true });

    try {
      const result = await processWebhookUC.execute({
        provider: 'pagos360',
        headers: req.headers,
        body: req.body
      });
      console.log(`[Webhook:P360] Processed: ${result.eventType}, txn: ${result.transaction?.id}, isNew: ${result.isNew}`);

      if (result.isNew && result.transaction && notificationService) {
        await notificationService.notifyPaymentResult(
          result.transaction.clientId,
          result.transaction.amount,
          result.transaction.status
        );
      }
    } catch (error) {
      console.error('[Webhook:P360] Processing error:', error.message);
    }
  });

  return router;
}
