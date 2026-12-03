import axios from 'axios';
import crypto from 'crypto';
import { PaymentGateway } from './PaymentGateway.js';
import {
  getFrontendUrl,
  getCallbackBaseUrl,
  buildFrontendPageUrl
} from '../config/appConfig.js';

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
      const frontendUrl = getFrontendUrl(params.frontendUrl);

      const payload = {
        items: [{
          title: params.description || 'Pago CRM',
          quantity: 1,
          currency_id: params.currency || 'ARS',
          unit_price: Number(params.amount)
        }],
        payer: {
          email: params.payerEmail
        },
        external_reference: params.externalReference,
        back_urls: {
          success: buildFrontendPageUrl('/cobranzas/pagos', { status: 'approved' }, frontendUrl),
          pending: buildFrontendPageUrl('/cobranzas/pagos', { status: 'pending' }, frontendUrl),
          failure: buildFrontendPageUrl('/cobranzas/pagos', { status: 'failure' }, frontendUrl)
        },
        auto_return: 'approved'
      };

      const callbackBaseUrl = getCallbackBaseUrl(params.callbackBaseUrl);
      const notificationUrl = params.notificationUrl || (callbackBaseUrl ? `${callbackBaseUrl}/api/v1/callbacks/mercadopago` : null);
      if (notificationUrl) {
        payload.notification_url = notificationUrl;
      }

      console.log('[MercadoPagoService] Creating payment link', {
        externalReference: params.externalReference,
        backUrls: payload.back_urls,
        notificationUrl: payload.notification_url || '(none - Direct API sync mode)'
      });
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
        back_url: getFrontendUrl(params.frontendUrl),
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
      const signatureHeader = headers['x-signature'] || headers['X-Signature'];
      const xRequestId = headers['x-request-id'] || headers['X-Request-Id'];
      const dataId = body.data?.id || body.id;
      const type = body.type || body.topic;
      const effectiveSecret = secret || this.webhookSecret;

      let isValid = true;
      if (effectiveSecret) {
        if (!signatureHeader || !xRequestId || !dataId) {
          isValid = false;
        } else {
          const parts = String(signatureHeader).split(',');
          let ts = '';
          let v1 = '';
          for (const part of parts) {
            const [key, val] = part.split('=');
            if (key && val) {
              if (key.trim() === 'ts') ts = val.trim();
              if (key.trim() === 'v1') v1 = val.trim();
            }
          }

          const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
          const hmac = crypto.createHmac('sha256', effectiveSecret);
          hmac.update(manifest);
          const digest = hmac.digest('hex');

          try { isValid = crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(v1)); } catch (e) { isValid = false; }
        }
      }

      if (!isValid) {
        return { isValid: false, eventType: type || 'unknown', externalId: null, status: 'error', raw: body };
      }

      let internalStatus = 'pending';
      let externalId = null;
      let eventType = 'unknown';

      if (type === 'payment' && dataId) {
        eventType = 'payment';
        externalId = dataId;
        // Direct-API verification: query Mercado Pago API with our access token to verify payment existence & status
        const paymentDetails = await this.getPaymentStatus(externalId);
        internalStatus = paymentDetails.status;
        externalId = paymentDetails.raw.external_reference || externalId; // Use the actual reference passed when created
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

  /**
   * Synchronizes a transaction's payment status directly with Mercado Pago API
   * using external_reference (idempotencyKey) search or direct payment ID lookup.
   *
   * @param {Object} params
   * @param {string} [params.externalId]
   * @param {string} [params.idempotencyKey]
   * @returns {Promise<{found: boolean, status: string, paymentId: string|null, raw: Object|null}>}
   */
  async syncTransactionStatus({ externalId, idempotencyKey }) {
    try {
      // 1. Search by external_reference (idempotencyKey) first, since checkout preferences store preference ID in externalId
      if (idempotencyKey) {
        console.log(`[MercadoPagoService] Searching payments by external_reference: ${idempotencyKey}`);
        const searchRes = await this.client.get('/v1/payments/search', {
          params: {
            external_reference: idempotencyKey,
            sort: 'date_created',
            criteria: 'desc'
          }
        });
        const results = searchRes.data?.results || [];
        if (results.length > 0) {
          const latestPayment = results[0];
          return {
            found: true,
            status: this._mapStatus(latestPayment.status),
            paymentId: String(latestPayment.id),
            raw: latestPayment
          };
        }
      }

      // 2. Fallback: if externalId is a numeric payment ID (not a preference ID with hyphens), query /v1/payments/{id}
      if (externalId && !String(externalId).includes('-')) {
        const paymentDetails = await this.getPaymentStatus(externalId);
        return {
          found: true,
          status: paymentDetails.status,
          paymentId: String(externalId),
          raw: paymentDetails.raw
        };
      }

      return {
        found: false,
        status: 'pending',
        paymentId: null,
        raw: null
      };
    } catch (error) {
      console.error('[MercadoPagoService] Error syncing transaction status:', error.response?.data || error.message);
      throw new Error(`MercadoPago sync error: ${error.response?.data?.message || error.message}`);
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
