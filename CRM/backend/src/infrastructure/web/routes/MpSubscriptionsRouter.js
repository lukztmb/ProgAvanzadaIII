import express from 'express';
import { CreatePreapprovalPlan } from '../../../application/usecases/CreatePreapprovalPlan.js';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

/**
 * Express router for Mercado Pago Subscriptions (Preapproval Plans).
 *
 * @param {Object} subscriptionRepo - PgSubscriptionRepository instance
 * @param {Object} clientRepo - PgClientRepository instance
 * @param {Object} mpSubscriptionService - MpSubscriptionService instance
 * @returns {express.Router}
 */
export function createMpSubscriptionsRouter(subscriptionRepo, clientRepo, mpSubscriptionService) {
  const router = express.Router();
  const createPlanUC = mpSubscriptionService
    ? new CreatePreapprovalPlan(subscriptionRepo, clientRepo, mpSubscriptionService)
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
          error: 'Mercado Pago subscription service is not configured (missing MP_ACCESS_TOKEN or MP_WEBHOOK_SECRET).'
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

  return router;
}
