import crypto from 'crypto';
import { PaymentGatewayFactory } from '../../infrastructure/payments/PaymentGatewayFactory.js';

export class CreatePaymentLink {
  constructor(transactionRepo, clientRepo) {
    this.transactionRepo = transactionRepo;
    this.clientRepo = clientRepo;
  }

  async execute({ clientId, provider, amount, description, currency = 'ARS' }) {
    console.log(`[CreatePaymentLink] Starting for client ${clientId}, provider ${provider}`);

    const client = await this.clientRepo.findById(clientId);
    if (!client) {
      throw new Error(`Client not found: ${clientId}`);
    }

    const gateway = PaymentGatewayFactory.create(provider);
    const idempotencyKey = crypto.randomUUID();

    const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost';
    const frontendUrl = rawFrontendUrl.split(',')[0].trim().replace(/\/+$/, '');
    const callbackBaseUrl = (process.env.CALLBACK_BASE_URL || '').trim().replace(/\/+$/, '');
    const callbackUrl = callbackBaseUrl ? `${callbackBaseUrl}/api/v1/callbacks/${provider}` : `${frontendUrl}/cobranzas/pagos`;

    const gatewayResponse = await gateway.createPaymentLink({
      amount,
      currency,
      description,
      externalReference: idempotencyKey,
      payerEmail: client.email || '',
      frontendUrl,
      callbackBaseUrl,
      callbackUrl
    });

    const transaction = await this.transactionRepo.create({
      clientId,
      provider,
      type: 'link',
      amount,
      currency,
      status: 'pending',
      externalId: gatewayResponse.externalId,
      idempotencyKey,
      description
    });

    console.log(`[CreatePaymentLink] Created link for client ${clientId}, txn ${transaction.id}`);

    return {
      transaction,
      linkUrl: gatewayResponse.linkUrl
    };
  }
}
