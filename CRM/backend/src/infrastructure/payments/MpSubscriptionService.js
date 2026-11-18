import crypto from 'crypto';
import { MercadoPagoConfig, PreApprovalPlan, PreApproval, Payment } from 'mercadopago';

/**
 * Service encapsulating Mercado Pago Preapproval Plans and Subscriptions
 * using the official SDK v2/v3. Handles plan creation, preapproval lookups,
 * payment details, and cryptographic webhook signature validation.
 */
export class MpSubscriptionService {
  /**
   * @param {Object} config
   * @param {string} config.accessToken - MP production/sandbox access token
   * @param {string} [config.webhookSecret] - Optional MP webhook secret for HMAC validation
   */
  constructor({ accessToken, webhookSecret = null } = {}) {
    if (!accessToken) {
      throw new Error('MpSubscriptionService: accessToken is required');
    }

    this.webhookSecret = webhookSecret ? String(webhookSecret).trim() : null;
    if (!this.webhookSecret) {
      console.warn('[MpSubscriptionService] webhookSecret not provided — operating in Direct-API verification mode.');
    }

    this.mpConfig = new MercadoPagoConfig({ accessToken });
    this.preApprovalPlanApi = new PreApprovalPlan(this.mpConfig);
    this.preApprovalApi = new PreApproval(this.mpConfig);
    this.paymentApi = new Payment(this.mpConfig);
  }

  /**
   * Create a Preapproval Plan (monthly recurring) in Mercado Pago.
   * The plan generates an init_point URL for the payer to subscribe.
   *
   * @param {Object} params
   * @param {number} params.amount - Monthly amount in ARS
   * @param {string} params.reason - Description shown to payer
   * @param {string} params.externalReference - Client ID for cross-reference
   * @param {string} params.backUrl - URL to redirect after subscription
   * @returns {Promise<{planId: string, initPoint: string, raw: Object}>}
   */
  async createPreapprovalPlan({ amount, reason, externalReference, backUrl }) {
    try {
      if (!amount || amount <= 0) {
        throw new Error('Amount must be greater than zero');
      }
      if (!reason) {
        throw new Error('Reason is required');
      }

      console.log(`[MpSubscriptionService] Creating Preapproval Plan for externalReference: ${externalReference}, amount: ${amount}`);

      const result = await this.preApprovalPlanApi.create({
        body: {
          reason,
          auto_recurring: {
            frequency: 1,
            frequency_type: 'months',
            transaction_amount: Number(amount),
            currency_id: 'ARS'
          },
          back_url: backUrl,
          external_reference: externalReference ? String(externalReference) : undefined
        }
      });

      console.log(`[MpSubscriptionService] Preapproval Plan created successfully: ${result.id}`);

      return {
        planId: result.id,
        initPoint: result.init_point,
        raw: result
      };
    } catch (error) {
      console.error('[MpSubscriptionService] Error creating preapproval plan:', error?.message || error, error?.cause || '');
      throw error;
    }
  }

  /**
   * Get details of a Preapproval (active subscription) by its MP ID.
   * Used by webhook processor to get current status and external_reference.
   *
   * @param {string} preapprovalId
   * @returns {Promise<{status: string, externalReference: string, payerEmail: string, raw: Object}>}
   */
  async getPreapproval(preapprovalId) {
    try {
      if (!preapprovalId) {
        throw new Error('preapprovalId is required');
      }

      console.log(`[MpSubscriptionService] Fetching preapproval details for ID: ${preapprovalId}`);

      const result = await this.preApprovalApi.get({ id: preapprovalId });

      return {
        status: result.status,
        externalReference: result.external_reference ? String(result.external_reference) : '',
        payerEmail: result.payer_email || '',
        raw: result
      };
    } catch (error) {
      console.error(`[MpSubscriptionService] Error getting preapproval ${preapprovalId}:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Update the status of an existing Preapproval (subscription) in Mercado Pago.
   *
   * @param {string} preapprovalId - MP Preapproval ID
   * @param {'cancelled' | 'paused' | 'authorized'} status - Target status
   * @returns {Promise<{id: string, status: string, raw: Object}>}
   */
  async updatePreapprovalStatus(preapprovalId, status) {
    try {
      if (!preapprovalId) {
        throw new Error('preapprovalId is required');
      }
      const allowedStatuses = ['cancelled', 'paused', 'authorized'];
      if (!allowedStatuses.includes(status)) {
        throw new Error(`Invalid preapproval status "${status}". Must be one of: ${allowedStatuses.join(', ')}`);
      }

      console.log(`[MpSubscriptionService] Updating preapproval ${preapprovalId} status to: ${status}`);

      const result = await this.preApprovalApi.update({
        id: String(preapprovalId),
        body: { status }
      });

      return {
        id: result.id || String(preapprovalId),
        status: result.status || status,
        raw: result
      };
    } catch (error) {
      console.error(`[MpSubscriptionService] Error updating preapproval ${preapprovalId}:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Search preapprovals (subscriptions) associated with a specific Preapproval Plan ID.
   * Useful for manual synchronization when webhooks are not yet configured.
   *
   * @param {string} planId
   * @returns {Promise<Array<Object>>}
   */
  async searchPreapprovalsByPlanId(planId) {
    try {
      if (!planId) return [];
      console.log(`[MpSubscriptionService] Searching preapprovals for plan ID: ${planId}`);
      const result = await this.preApprovalApi.search({
        options: { preapproval_plan_id: String(planId) }
      });
      return result?.results || [];
    } catch (error) {
      console.error(`[MpSubscriptionService] Error searching preapprovals for plan ${planId}:`, error?.message || error);
      return [];
    }
  }

  /**
   * Search payments by external_reference in Mercado Pago.
   *
   * @param {string} externalReference
   * @returns {Promise<Array<Object>>}
   */
  async searchPaymentsByExternalReference(externalReference) {
    try {
      if (!externalReference) return [];
      console.log(`[MpSubscriptionService] Searching payments for externalReference: ${externalReference}`);
      const result = await this.paymentApi.search({
        options: {
          external_reference: String(externalReference),
          sort: 'date_created',
          criteria: 'desc'
        }
      });
      return result?.results || [];
    } catch (error) {
      console.error(`[MpSubscriptionService] Error searching payments for ref ${externalReference}:`, error?.message || error);
      return [];
    }
  }

  /**
   * Get details of a specific payment by its MP ID.
   * Used by webhook processor for payment event details.
   *
   * @param {string} paymentId
   * @returns {Promise<{status: string, externalReference: string, amount: number, raw: Object}>}
   */
  async getPaymentDetails(paymentId) {
    try {
      if (!paymentId) {
        throw new Error('paymentId is required');
      }

      console.log(`[MpSubscriptionService] Fetching payment details for ID: ${paymentId}`);

      const result = await this.paymentApi.get({ id: paymentId });

      return {
        status: result.status,
        externalReference: result.external_reference ? String(result.external_reference) : '',
        amount: result.transaction_amount || 0,
        raw: result
      };
    } catch (error) {
      console.error(`[MpSubscriptionService] Error getting payment details ${paymentId}:`, error?.message || error);
      throw error;
    }
  }

  /**
   * Validate the HMAC-SHA256 signature of an incoming webhook.
   * Uses x-signature header, x-request-id header, and data.id from body.
   * If webhookSecret is not configured, falls back to Direct-API verification mode
   * (allowing the use case to verify the resource ID directly against Mercado Pago API).
   *
   * Format of x-signature header: ts=[timestamp],v1=[hash]
   * Manifest string format: id:[dataId];request-id:[xRequestId];ts:[ts];
   *
   * @param {Object} headers - Express request headers
   * @param {Object} body - Parsed webhook body
   * @returns {boolean} Whether the signature is valid
   */
  validateWebhookSignature(headers, body) {
    try {
      if (!headers || typeof headers !== 'object') {
        console.warn('[MpSubscriptionService] Signature validation failed: invalid headers object');
        return false;
      }

      if (!body || typeof body !== 'object') {
        console.warn('[MpSubscriptionService] Signature validation failed: invalid body object');
        return false;
      }

      const dataId = body.data?.id || body.id;
      if (!dataId) {
        console.warn('[MpSubscriptionService] Signature validation failed: missing dataId');
        return false;
      }

      // Direct-API verification fallback when MP_WEBHOOK_SECRET is not configured
      if (!this.webhookSecret) {
        console.log(`[MpSubscriptionService] Direct-API verification mode: allowing event for ID ${dataId} to be verified via Mercado Pago API.`);
        return true;
      }

      const signatureHeader = headers['x-signature'] || headers['X-Signature'];
      const xRequestId = headers['x-request-id'] || headers['X-Request-Id'];

      if (!signatureHeader || !xRequestId) {
        console.warn('[MpSubscriptionService] Signature validation failed: missing signatureHeader or xRequestId');
        return false;
      }

      const parts = String(signatureHeader).split(',');
      let ts = '';
      let v1 = '';

      for (const part of parts) {
        const [key, val] = part.split('=');
        if (key && val) {
          const trimmedKey = key.trim().toLowerCase();
          const trimmedVal = val.trim();
          if (trimmedKey === 'ts') ts = trimmedVal;
          if (trimmedKey === 'v1') v1 = trimmedVal;
        }
      }

      if (!ts || !v1) {
        console.warn('[MpSubscriptionService] Signature validation failed: missing ts or v1 in x-signature');
        return false;
      }

      const manifest = `id:${dataId};request-id:${xRequestId};ts:${ts};`;
      const hmac = crypto.createHmac('sha256', this.webhookSecret);
      hmac.update(manifest);
      const digest = hmac.digest('hex');

      const digestBuffer = Buffer.from(digest);
      const v1Buffer = Buffer.from(v1);

      if (digestBuffer.length !== v1Buffer.length) {
        console.warn('[MpSubscriptionService] Signature validation failed: hash length mismatch');
        return false;
      }

      const isValid = crypto.timingSafeEqual(digestBuffer, v1Buffer);
      if (!isValid) {
        console.warn('[MpSubscriptionService] Signature validation failed: HMAC mismatch');
      }

      return isValid;
    } catch (error) {
      console.error('[MpSubscriptionService] Error during webhook signature validation (fail-closed):', error?.message || error);
      return false;
    }
  }
}
