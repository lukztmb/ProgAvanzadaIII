import { MercadoPagoService } from './MercadoPagoService.js';
import { Pagos360Service } from './Pagos360Service.js';

export class PaymentGatewayFactory {
  /**
   * Creates a payment gateway instance based on provider name.
   * @param {string} provider - 'mercadopago' or 'pagos360'
   * @returns {import('./PaymentGateway.js').PaymentGateway}
   */
  static create(provider) {
    switch (provider) {
      case 'mercadopago':
        return new MercadoPagoService({
          accessToken: process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN,
          webhookSecret: process.env.MP_WEBHOOK_SECRET || process.env.MERCADOPAGO_WEBHOOK_SECRET
        });
      case 'pagos360':
        return new Pagos360Service({
          apiKey: process.env.PAGOS360_API_KEY,
          webhookSecret: process.env.PAGOS360_WEBHOOK_SECRET
        });
      default:
        throw new Error(`Unknown payment provider: ${provider}`);
    }
  }
}
