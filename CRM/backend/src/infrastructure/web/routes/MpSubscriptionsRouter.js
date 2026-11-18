import express from 'express';
import { CreatePreapprovalPlan } from '../../../application/usecases/CreatePreapprovalPlan.js';
import { CancelMpSubscription } from '../../../application/usecases/CancelMpSubscription.js';
import { query } from '../../database/PostgresConnection.js';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

function mapPreapprovalStatus(mpStatus) {
  switch (mpStatus) {
    case 'authorized': return 'authorized';
    case 'pending': return 'pending';
    case 'paused': return 'paused';
    case 'cancelled': return 'cancelled';
    default: return 'pending';
  }
}

/**
 * Express router for Mercado Pago Subscriptions (Preapproval Plans).
 *
 * @param {Object} subscriptionRepo - PgSubscriptionRepository instance
 * @param {Object} clientRepo - PgClientRepository instance
 * @param {Object} mpSubscriptionService - MpSubscriptionService instance
 * @param {Object} [transactionRepo] - PgPaymentTransactionRepository instance
 * @param {Object} [notificationService] - PaymentNotificationService instance
 * @returns {express.Router}
 */
export function createMpSubscriptionsRouter(
  subscriptionRepo,
  clientRepo,
  mpSubscriptionService,
  transactionRepo = null,
  notificationService = null
) {
  const router = express.Router();
  const createPlanUC = mpSubscriptionService
    ? new CreatePreapprovalPlan(subscriptionRepo, clientRepo, mpSubscriptionService)
    : null;
  const cancelSubscriptionUC = mpSubscriptionService
    ? new CancelMpSubscription(subscriptionRepo, mpSubscriptionService)
    : null;

  // GET / - List all subscriptions
  router.get('/', async (req, res) => {
    try {
      const subscriptions = await subscriptionRepo.findAll();
      res.json({ success: true, data: subscriptions });
    } catch (error) {
      console.error('[MpSubscriptionsRouter] Error listing subscriptions:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // GET /client/:clientId - Get subscriptions by client (before /:id to prevent route shadowing)
  router.get('/client/:clientId', async (req, res) => {
    try {
      const clientId = parseId(req.params.clientId, res);
      if (clientId === null) return;

      const subscriptions = await subscriptionRepo.findByClientId(clientId);
      res.json({ success: true, data: subscriptions });
    } catch (error) {
      console.error(`[MpSubscriptionsRouter] Error fetching subscriptions for client ${req.params.clientId}:`, error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // GET /:id - Get subscription by ID
  router.get('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;

      const subscription = await subscriptionRepo.findById(id);
      if (!subscription) {
        return res.status(404).json({ success: false, error: 'Subscription not found' });
      }

      res.json({ success: true, data: subscription });
    } catch (error) {
      console.error(`[MpSubscriptionsRouter] Error fetching subscription ${req.params.id}:`, error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // POST /plans - Create a preapproval plan
  router.post('/plans', async (req, res) => {
    try {
      if (!createPlanUC) {
        return res.status(503).json({
          success: false,
          error: 'Mercado Pago subscription service is not configured (missing MP_ACCESS_TOKEN).'
        });
      }

      const { clientId, amount, reason } = req.body;

      if (!clientId || !amount || !reason) {
        return res.status(400).json({
          success: false,
          error: 'clientId, amount, and reason are required.'
        });
      }

      const parsedClientId = parseInt(clientId, 10);
      const parsedAmount = parseFloat(amount);

      if (isNaN(parsedClientId) || parsedClientId <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid clientId.' });
      }

      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Amount must be greater than zero.' });
      }

      const result = await createPlanUC.execute({
        clientId: parsedClientId,
        amount: parsedAmount,
        reason
      });

      res.status(201).json({
        success: true,
        data: {
          subscription: result.subscription,
          initPoint: result.initPoint
        }
      });
    } catch (error) {
      console.error('[MpSubscriptionsRouter] Error creating subscription plan:', error);
      const isClientError = error.message?.includes('Client not found') ||
                            error.message?.includes('required') ||
                            error.message?.includes('positive');
      const statusCode = isClientError ? 400 : 500;
      res.status(statusCode).json({ success: false, error: error.message });
    }
  });

  // PATCH /:id/status - Update subscription status (cancelled / paused / authorized)
  router.patch('/:id/status', async (req, res) => {
    try {
      if (!cancelSubscriptionUC) {
        return res.status(503).json({
          success: false,
          error: 'Mercado Pago subscription service is not configured (missing MP_ACCESS_TOKEN).'
        });
      }

      const id = parseId(req.params.id, res);
      if (id === null) return;

      const status = req.body?.status || 'cancelled';
      const validStatuses = ['cancelled', 'paused', 'authorized'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          error: `Invalid status "${status}". Must be one of: ${validStatuses.join(', ')}`
        });
      }

      const result = await cancelSubscriptionUC.execute({
        subscriptionId: id,
        status
      });

      res.json({
        success: true,
        data: result.subscription
      });
    } catch (error) {
      console.error(`[MpSubscriptionsRouter] Error updating subscription ${req.params.id} status:`, error);
      const statusCode = error.message?.includes('not found') ? 404 : 500;
      res.status(statusCode).json({ success: false, error: error.message });
    }
  });

  // POST /:id/sync - Manually synchronize subscription & payment status with Mercado Pago API
  router.post('/:id/sync', async (req, res) => {
    try {
      if (!mpSubscriptionService) {
        return res.status(503).json({
          success: false,
          error: 'Mercado Pago subscription service is not configured (missing MP_ACCESS_TOKEN).'
        });
      }

      const id = parseId(req.params.id, res);
      if (id === null) return;

      const subscription = await subscriptionRepo.findById(id);
      if (!subscription) {
        return res.status(404).json({ success: false, error: 'Subscription not found' });
      }

      const previousStatus = subscription.status;
      let mpPreapprovalId = subscription.mpPreapprovalId || null;
      let newStatus = subscription.status;

      // 1. Check Preapproval status in Mercado Pago
      if (mpPreapprovalId) {
        const preapprovalData = await mpSubscriptionService.getPreapproval(mpPreapprovalId);
        newStatus = mapPreapprovalStatus(preapprovalData.status);
      } else if (subscription.mpPreapprovalPlanId && typeof mpSubscriptionService.searchPreapprovalsByPlanId === 'function') {
        const results = await mpSubscriptionService.searchPreapprovalsByPlanId(subscription.mpPreapprovalPlanId);
        if (Array.isArray(results) && results.length > 0) {
          const latest = results[0];
          if (latest.id) mpPreapprovalId = String(latest.id);
          if (latest.status) newStatus = mapPreapprovalStatus(latest.status);
        }
      }

      const updatePayload = {
        status: newStatus
      };
      if (mpPreapprovalId && !subscription.mpPreapprovalId) {
        updatePayload.mpPreapprovalId = mpPreapprovalId;
      }

      // 2. Check latest payments by externalReference
      if (subscription.externalReference && typeof mpSubscriptionService.searchPaymentsByExternalReference === 'function') {
        const payments = await mpSubscriptionService.searchPaymentsByExternalReference(subscription.externalReference);
        if (Array.isArray(payments) && payments.length > 0) {
          const latestPayment = payments[0];
          const paymentStatus = latestPayment.status || null;
          const paymentDate = latestPayment.date_approved || latestPayment.date_created || new Date().toISOString();

          if (paymentStatus) {
            updatePayload.lastPaymentStatus = paymentStatus;
            updatePayload.lastPaymentDate = paymentDate;
          }

          if (transactionRepo && latestPayment.id) {
            const paymentIdStr = String(latestPayment.id);
            const idempotencyKey = `mp_sub_pay_${paymentIdStr}`;
            const existingTxn = await transactionRepo.findByIdempotencyKey(idempotencyKey);
            if (!existingTxn) {
              await transactionRepo.create({
                clientId: subscription.clientId,
                paymentMethodId: null,
                batchId: null,
                amount: Number(latestPayment.transaction_amount) || Number(subscription.amount),
                currency: 'ARS',
                status: paymentStatus || 'pending',
                externalId: paymentIdStr,
                provider: 'mercadopago',
                type: 'subscription',
                idempotencyKey,
                rawWebhookPayload: latestPayment,
                description: `Cobro de suscripción MP: ${subscription.reason}`,
                paidAt: paymentStatus === 'approved' ? paymentDate : null
              });

              if (notificationService && (paymentStatus === 'approved' || paymentStatus === 'rejected')) {
                try {
                  await notificationService.notifyPaymentResult(
                    subscription.clientId,
                    Number(latestPayment.transaction_amount) || Number(subscription.amount),
                    paymentStatus
                  );
                } catch (notifyErr) {
                  console.error('[MpSubscriptionsRouter] Error sending WhatsApp notification on sync:', notifyErr.message);
                }
              }
            }
          }
        }
      }

      const updatedSubscription = await subscriptionRepo.update(subscription.id, updatePayload);

      // Update client's mp_subscription_status if changed
      if (newStatus !== previousStatus) {
        try {
          await query(
            'UPDATE clients SET mp_subscription_status = $1, updated_at = NOW() WHERE id = $2',
            [newStatus, subscription.clientId]
          );
        } catch (err) {
          console.warn(`[MpSubscriptionsRouter] Could not update client ${subscription.clientId} mp_subscription_status:`, err.message);
        }
      }

      res.json({
        success: true,
        data: {
          subscription: updatedSubscription,
          synced: true,
          previousStatus,
          currentStatus: updatedSubscription.status
        }
      });
    } catch (error) {
      console.error(`[MpSubscriptionsRouter] Error syncing subscription ${req.params.id}:`, error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
}
