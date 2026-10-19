import axios from 'axios';
import crypto from 'crypto';
import { PaymentGateway } from './PaymentGateway.js';

export class MercadoPagoService extends PaymentGateway {
  constructor({ accessToken, webhookSecret }) {
    super('mercadopago');
    if (!accessToken) throw new Error('MercadoPago access token is required');
    this.accessToken = accessToken;
    this.webhookSecret = webhookSecret;
    this.client = axios.create({
      baseURL: 'https://api.mercadopago.com',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json'
      }
    });
  }

  async createPaymentLink(params) {
    try {
      const payload = {
        items: [{
          title: params.description,
          quantity: 1,
          currency_id: params.currency || 'ARS',
          unit_price: params.amount
        }],
        payer: {
          email: params.payerEmail
        },
        external_reference: params.externalReference
      };

      if (params.callbackUrl) {
        payload.back_urls = {
          success: params.callbackUrl,
          pending: params.callbackUrl,
          failure: params.callbackUrl
        };
        payload.auto_return = 'approved';
      }

      console.log('[MercadoPagoService] Creating payment link', { externalReference: params.externalReference });
      const response = await this.client.post('/checkout/preferences', payload);
      
      return {
        linkUrl: response.data.init_point,
        externalId: response.data.id,
        raw: response.data
      };
    } catch (error) {
      console.error('[MercadoPagoService] Error creating payment link', error.response?.data || error.message);
      throw new Error(`MercadoPago error: ${error.response?.data?.message || error.message}`);
    }
  }

  async createSubscription(params) {
    try {
      const payload = {
        preapproval_plan_id: params.externalReference,
        reason: params.description,
        external_reference: params.externalReference,
        payer_email: params.payerEmail,
        card_token_id: params.cardToken,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: params.amount,
          currency_id: 'ARS'
        },
        back_url: 'https://www.mercadopago.com.ar',
        status: 'authorized'
      };

      console.log('[MercadoPagoService] Creating subscription', { externalReference: params.externalReference });
      const response = await this.client.post('/preapproval', payload);

      return {
        subscriptionId: response.data.id,
        externalId: response.data.id,
        raw: response.data
      };
    } catch (error) {
      console.error('[MercadoPagoService] Error creating subscription', error.response?.data || error.message);
      throw new Error(`MercadoPago error: ${error.response?.data?.message || error.message}`);
    }
  }

  async submitDebitBatch(params) {
    throw new Error('MercadoPago does not support direct CBU debit batches. Use Pagos360 for CBU debits.');
  }

  async parseWebhook(headers, body, secret) {
    try {
      const signatureHeader = headers['x-signature'];
      const xRequestId = headers['x-request-id'];
      const dataId = body.data?.id;
      const type = body.type || body.topic;
      
      let isValid = true;
      if (secret && signatureHeader) {
        const parts = signatureHeader.split(',');
        let ts = '';
        let v1 = '';
        for (const part of parts) {
          const [key, val] = part.split('=');
          if (key === 'ts') ts = val;
          if (key === 'v1') v1 = val;
        }

        const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(manifest);
        const digest = hmac.digest('hex');

        try { isValid = crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(v1)); } catch (e) { isValid = false; }
      }

      let internalStatus = 'pending';
      let externalId = null;
      let eventType = 'unknown';

      if (type === 'payment') {
        eventType = 'payment';
        externalId = body.data?.id;
        if (body.action === 'payment.created' || body.action === 'payment.updated') {
            const paymentDetails = await this.getPaymentStatus(externalId);
            internalStatus = paymentDetails.status;
            externalId = paymentDetails.raw.external_reference; // Use the actual reference passed when created
        }
      }

      return {
        isValid,
        eventType,
        externalId: externalId?.toString(),
        idempotencyKey: externalId?.toString(),
        status: internalStatus,
        raw: body
      };
    } catch (error) {
      console.error('[MercadoPagoService] Error parsing webhook', error);
      return { isValid: false, eventType: 'error', externalId: null, status: 'error', raw: body };
    }
  }

  async getPaymentStatus(externalId) {
    try {
      console.log(`[MercadoPagoService] Getting payment status for ${externalId}`);
      const response = await this.client.get(`/v1/payments/${externalId}`);
      return {
        status: this._mapStatus(response.data.status),
        raw: response.data
      };
    } catch (error) {
      console.error('[MercadoPagoService] Error getting payment status', error.response?.data || error.message);
      throw new Error(`MercadoPago error: ${error.response?.data?.message || error.message}`);
    }
  }

  _mapStatus(mpStatus) {
    switch (mpStatus) {
      case 'approved': return 'approved';
      case 'pending':
      case 'in_process': return 'pending';
      case 'rejected': return 'rejected';
      case 'refunded': return 'refunded';
      case 'cancelled': return 'cancelled';
      default: return 'unknown';
    }
  }
}
