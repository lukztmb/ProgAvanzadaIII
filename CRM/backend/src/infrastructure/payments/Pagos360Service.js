import axios from 'axios';
import { PaymentGateway } from './PaymentGateway.js';

export class Pagos360Service extends PaymentGateway {
  constructor({ apiKey, webhookSecret }) {
    super('pagos360');
    if (!apiKey) throw new Error('Pagos360 API key is required');
    this.apiKey = apiKey;
    this.webhookSecret = webhookSecret;
    this.client = axios.create({
      baseURL: 'https://api.pagos360.com',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      }
    });
  }

  async createPaymentLink(params) {
    try {
      const payload = {
        payment_request: {
          description: params.description,
          first_due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          first_total: params.amount,
          payer_name: params.payerEmail.split('@')[0],
          payer_email: params.payerEmail,
          external_reference: params.externalReference,
          back_url_success: params.callbackUrl,
          back_url_pending: params.callbackUrl,
          back_url_rejected: params.callbackUrl
        }
      };

      console.log('[Pagos360Service] Creating payment link', { externalReference: params.externalReference });
      const response = await this.client.post('/payment-request', payload);
      
      return {
        linkUrl: response.data.checkout_url,
        externalId: response.data.id.toString(),
        raw: response.data
      };
    } catch (error) {
      console.error('[Pagos360Service] Error creating payment link', error.response?.data || error.message);
      throw new Error(`Pagos360 error: ${error.message}`);
    }
  }

  async createSubscription(params) {
    try {
      const payload = {
        adhesion: {
          adhesion_id: params.externalReference,
          card_token: params.cardToken,
          description: params.description,
          amount: params.amount,
          payer_email: params.payerEmail,
          payer_name: params.payerEmail.split('@')[0]
        }
      };

      console.log('[Pagos360Service] Creating subscription', { externalReference: params.externalReference });
      const response = await this.client.post('/subscription', payload);

      return {
        subscriptionId: response.data.id.toString(),
        externalId: response.data.id.toString(),
        raw: response.data
      };
    } catch (error) {
      console.error('[Pagos360Service] Error creating subscription', error.response?.data || error.message);
      throw new Error(`Pagos360 error: ${error.message}`);
    }
  }

  async submitDebitBatch(params) {
    try {
      const payload = {
        debit_requests: params.items.map(item => ({
          cbu: item.cbu,
          amount: item.amount,
          description: item.description,
          debit_date: params.debitDate.toISOString().split('T')[0],
          external_reference: item.externalReference
        }))
      };

      console.log('[Pagos360Service] Submitting debit batch', { count: params.items.length });
      const response = await this.client.post('/debit-request', payload);

      return {
        batchId: response.data.id ? response.data.id.toString() : null,
        raw: response.data
      };
    } catch (error) {
      console.error('[Pagos360Service] Error submitting debit batch', error.response?.data || error.message);
      throw new Error(`Pagos360 error: ${error.message}`);
    }
  }

  async parseWebhook(headers, body, secret) {
    try {
      // Very basic validation logic placeholder
      const signatureHeader = headers['authorization'] || headers['x-signature'];
      let isValid = false;

      if (!secret) {
        isValid = true;
      } else if (signatureHeader) {
        const crypto = await import('crypto');
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(JSON.stringify(body));
        const digest = hmac.digest('hex');
        try {
          isValid = crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signatureHeader)) || signatureHeader === `Bearer ${secret}`;
        } catch (e) {
          isValid = false;
        }
      }
      
      const type = body.type;
      let eventType = 'unknown';
      let externalId = null;
      let internalStatus = 'pending';

      if (type === 'payment_request' && body.data) {
        eventType = 'payment';
        externalId = body.data.id.toString();
        internalStatus = this._mapStatus(body.data.state);
      }

      return {
        isValid,
        eventType,
        externalId,
        status: internalStatus,
        raw: body
      };
    } catch (error) {
      console.error('[Pagos360Service] Error parsing webhook', error);
      return { isValid: false, eventType: 'error', externalId: null, status: 'error', raw: body };
    }
  }

  async getPaymentStatus(externalId) {
    try {
      console.log(`[Pagos360Service] Getting payment status for ${externalId}`);
      const response = await this.client.get(`/payment-request/${externalId}`);
      return {
        status: this._mapStatus(response.data.state),
        raw: response.data
      };
    } catch (error) {
      console.error('[Pagos360Service] Error getting payment status', error.response?.data || error.message);
      throw new Error(`Pagos360 error: ${error.message}`);
    }
  }

  _mapStatus(pagos360Status) {
    switch (pagos360Status) {
      case 'paid': return 'approved';
      case 'pending': return 'pending';
      case 'rejected':
      case 'canceled': return 'cancelled';
      case 'reverted': return 'refunded';
      default: return 'unknown';
    }
  }
}
