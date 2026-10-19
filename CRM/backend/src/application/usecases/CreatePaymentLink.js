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

    const baseUrl = process.env.CALLBACK_BASE_URL || 'http://localhost:3333';
    const callbackUrl = `${baseUrl}/api/v1/callbacks/${provider}`;

    const gatewayResponse = await gateway.createPaymentLink({
      amount,
      currency,
      description,
      externalReference: idempotencyKey,
      payerEmail: client.email || '',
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
