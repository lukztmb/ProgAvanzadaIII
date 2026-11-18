import express from 'express';
import { CreatePaymentLink } from '../../../application/usecases/CreatePaymentLink.js';
import { GenerateDebitBatch } from '../../../application/usecases/GenerateDebitBatch.js';
import { PaymentGatewayFactory } from '../../payments/PaymentGatewayFactory.js';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

/**
 * @param {Object} transactionRepo
 * @param {Object} clientRepo
 * @param {Object} paymentMethodRepo
 * @param {Object} debitBatchRepo
 * @param {Object} notificationService - PaymentNotificationService
 */
export function createPaymentsRouter(transactionRepo, clientRepo, paymentMethodRepo, debitBatchRepo, notificationService) {
  const router = express.Router();
  const createPaymentLinkUC = new CreatePaymentLink(transactionRepo, clientRepo);
  const generateDebitBatchUC = new GenerateDebitBatch(debitBatchRepo, paymentMethodRepo, transactionRepo, clientRepo);

  // === Payment Methods ===
  router.get('/methods', async (req, res) => {
    try {
      let clientId = null;
      if (req.query.clientId) {
        clientId = parseId(req.query.clientId, res);
        if (clientId === null) return;
      }
      let methods;
      if (clientId) {
        methods = await paymentMethodRepo.findByClientId(clientId);
      } else {
        methods = await paymentMethodRepo.findAll();
      }
      res.json({ success: true, data: methods });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.get('/methods/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const method = await paymentMethodRepo.findById(id);
      if (!method) return res.status(404).json({ success: false, error: 'Payment method not found' });
      res.json({ success: true, data: method });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.post('/methods', async (req, res) => {
    try {
      const method = await paymentMethodRepo.create(req.body);
      res.status(201).json({ success: true, data: method });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  router.put('/methods/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const updated = await paymentMethodRepo.update(id, req.body);
      if (!updated) return res.status(404).json({ success: false, error: 'Payment method not found' });
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  router.delete('/methods/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const deleted = await paymentMethodRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Payment method not found' });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // === Transactions ===
  router.get('/transactions', async (req, res) => {
    try {
      let clientId = null;
      if (req.query.clientId) {
        clientId = parseId(req.query.clientId, res);
        if (clientId === null) return;
      }
      let txs;
      if (clientId) {
        txs = await transactionRepo.findByClientId(clientId);
      } else {
        txs = await transactionRepo.findAll();
      }
      if (req.query.status) {
        txs = txs.filter(t => t.status === req.query.status);
      }
      res.json({ success: true, data: txs });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.get('/transactions/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const tx = await transactionRepo.findById(id);
      if (!tx) return res.status(404).json({ success: false, error: 'Transaction not found' });
      res.json({ success: true, data: tx });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.post('/transactions/payment-link', async (req, res) => {
    try {
      const { clientId, amount, description, provider } = req.body;
      const result = await createPaymentLinkUC.execute({ clientId, amount, description, provider });
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  // Generate link AND send via WhatsApp
  router.post('/transactions/send-link', async (req, res) => {
    try {
      const { clientId, amount, description, provider, instanceKey } = req.body;

      if (!clientId || !amount || !provider) {
        return res.status(400).json({ success: false, error: 'clientId, amount, and provider are required.' });
      }

      // 1. Create the payment link
      const result = await createPaymentLinkUC.execute({ clientId, amount, description, provider });

      // 2. Send via WhatsApp
      let notificationResult = { sent: false, message: 'Notification service not available' };
      if (notificationService && result.linkUrl) {
        notificationResult = await notificationService.sendPaymentLink(
          clientId, result.linkUrl, amount, description, instanceKey
        );
      }

      res.status(201).json({
        success: true,
        data: {
          transaction: result.transaction,
          linkUrl: result.linkUrl,
          whatsappSent: notificationResult.sent,
          whatsappMessage: notificationResult.message
        }
      });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  // Manually synchronize a transaction's payment status with its provider API
  router.post('/transactions/:id/sync', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;

      const tx = await transactionRepo.findById(id);
      if (!tx) {
        return res.status(404).json({ success: false, error: 'Transaction not found' });
      }

      const previousStatus = tx.status;
      const gateway = PaymentGatewayFactory.create(tx.provider);

      let syncResult = { found: false, status: tx.status, paymentId: tx.externalId, raw: null };
      if (typeof gateway.syncTransactionStatus === 'function') {
        syncResult = await gateway.syncTransactionStatus({
          externalId: tx.externalId,
          idempotencyKey: tx.idempotencyKey
        });
      } else if (tx.externalId && typeof gateway.getPaymentStatus === 'function') {
        const resStatus = await gateway.getPaymentStatus(tx.externalId);
        syncResult = {
          found: true,
          status: resStatus.status,
          paymentId: tx.externalId,
          raw: resStatus.raw
        };
      }

      let updatedTx = tx;
      if (syncResult.found && syncResult.status && syncResult.status !== 'unknown') {
        const updatePayload = {
          status: syncResult.status
        };
        if (syncResult.paymentId) {
          updatePayload.externalId = String(syncResult.paymentId);
        }
        if (syncResult.raw) {
          updatePayload.rawWebhookPayload = syncResult.raw;
        }
        if (syncResult.status === 'approved' && !tx.paidAt) {
          updatePayload.paidAt = new Date().toISOString();
        }

        updatedTx = await transactionRepo.update(tx.id, updatePayload);

        if (syncResult.status !== previousStatus && notificationService && (syncResult.status === 'approved' || syncResult.status === 'rejected')) {
          try {
            await notificationService.notifyPaymentResult(tx.clientId, tx.amount, syncResult.status);
          } catch (notifyErr) {
            console.error('[PaymentsRouter] Error sending WhatsApp notification on sync:', notifyErr.message);
          }
        }
      }

      res.json({
        success: true,
        data: {
          transaction: updatedTx,
          synced: true,
          foundInProvider: syncResult.found,
          previousStatus,
          currentStatus: updatedTx.status
        }
      });
    } catch (error) {
      console.error(`[PaymentsRouter] Error syncing transaction ${req.params.id}:`, error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // === Debit Batches ===
  router.get('/batches', async (req, res) => {
    try {
      const batches = await debitBatchRepo.findAll();
      res.json({ success: true, data: batches });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.get('/batches/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const batch = await debitBatchRepo.findById(id);
      if (!batch) return res.status(404).json({ success: false, error: 'Batch not found' });

      // Include transactions for this batch
      const transactions = await transactionRepo.findByBatchId(id);
      res.json({ success: true, data: { ...batch, transactions } });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.post('/batches/generate', async (req, res) => {
    try {
      const { provider, debitDate } = req.body;
      const result = await generateDebitBatchUC.execute({ provider, debitDate });
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  return router;
}
