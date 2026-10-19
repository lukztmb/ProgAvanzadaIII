import crypto from 'crypto';
import { PaymentGatewayFactory } from '../../infrastructure/payments/PaymentGatewayFactory.js';

export class GenerateDebitBatch {
  constructor(debitBatchRepo, paymentMethodRepo, transactionRepo, clientRepo) {
    this.debitBatchRepo = debitBatchRepo;
    this.paymentMethodRepo = paymentMethodRepo;
    this.transactionRepo = transactionRepo;
    this.clientRepo = clientRepo;
  }

  async execute({ provider = 'pagos360', debitDate = null }) {
    const execDate = debitDate || new Date().toISOString().split('T')[0];
    console.log(`[GenerateDebitBatch] Starting for provider ${provider}, date ${execDate}`);

    const paymentMethods = await this.paymentMethodRepo.findActiveByTypeAndProvider('cbu_debit', provider);

    if (!paymentMethods || paymentMethods.length === 0) {
      console.log('[GenerateDebitBatch] No active CBU payment methods found.');
      return { batch: null, transactions: [] };
    }

    // Create batch record
    let batch = await this.debitBatchRepo.create({
      provider,
      executionDate: execDate,
      status: 'generated',
      totalAmount: 0,
      totalItems: paymentMethods.length,
      successCount: 0,
      failureCount: 0
    });

    const batchItems = [];
    const transactions = [];
    let totalAmount = 0;

    for (const pm of paymentMethods) {
      const client = await this.clientRepo.findById(pm.clientId);
      if (!client) {
        console.warn(`[GenerateDebitBatch] Client ${pm.clientId} not found, skipping.`);
        continue;
      }

      const amount = parseFloat(pm.meta?.monthly_amount) || 0;
      if (amount <= 0) {
        console.warn(`[GenerateDebitBatch] Payment method ${pm.id} has no monthly_amount, skipping.`);
        continue;
      }

      const idempotencyKey = crypto.randomUUID();
      const description = `Débito automático - ${client.name} - ${execDate}`;

      // Create transaction record
      const txn = await this.transactionRepo.create({
        paymentMethodId: pm.id,
        clientId: client.id,
        externalId: null,
        provider,
        type: 'debit',
        amount,
        currency: 'ARS',
        status: 'pending',
        idempotencyKey,
        batchId: batch.id,
        description
      });

      batchItems.push({
        cbu: pm.providerToken,
        amount,
        description,
        externalReference: idempotencyKey
      });

      transactions.push(txn);
      totalAmount += amount;
    }

    if (batchItems.length === 0) {
      console.log('[GenerateDebitBatch] No valid items to process.');
      return { batch, transactions: [] };
    }

    // Update batch totals
    batch = await this.debitBatchRepo.update(batch.id, {
      totalItems: batchItems.length,
      totalAmount
    });

    try {
      const gateway = PaymentGatewayFactory.create(provider);
      const gatewayResponse = await gateway.submitDebitBatch({
        items: batchItems,
        debitDate: new Date(execDate)
      });

      batch = await this.debitBatchRepo.update(batch.id, {
        status: 'submitted',
        providerBatchId: gatewayResponse.batchId || null
      });

      console.log(`[GenerateDebitBatch] Batch ${batch.id} submitted with ${batchItems.length} items, total $${totalAmount}`);
    } catch (error) {
      console.error(`[GenerateDebitBatch] Error submitting batch: ${error.message}`);
      batch = await this.debitBatchRepo.update(batch.id, { status: 'failed' });
      throw error;
    }

    return { batch, transactions };
  }
}
