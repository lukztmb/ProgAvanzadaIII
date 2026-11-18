import { query } from '../../infrastructure/database/PostgresConnection.js';

/**
 * Use case: Cancel or pause an active/pending Mercado Pago subscription.
 * Updates the preapproval status in Mercado Pago (if a preapproval exists)
 * and persists the updated status in the local database.
 */
export class CancelMpSubscription {
  /**
   * @param {Object} subscriptionRepo - PgSubscriptionRepository instance
   * @param {Object} mpSubscriptionService - MpSubscriptionService instance
   */
  constructor(subscriptionRepo, mpSubscriptionService) {
    if (!subscriptionRepo) {
      throw new Error('CancelMpSubscription: subscriptionRepo is required');
    }
    if (!mpSubscriptionService) {
      throw new Error('CancelMpSubscription: mpSubscriptionService is required');
    }

    this.subscriptionRepo = subscriptionRepo;
    this.mpSubscriptionService = mpSubscriptionService;
  }

  /**
   * @param {Object} params
   * @param {number} params.subscriptionId - Local subscription ID
   * @param {'cancelled' | 'paused' | 'authorized'} [params.status='cancelled'] - Target status
   * @returns {Promise<{subscription: Object, changed: boolean}>}
   */
  async execute({ subscriptionId, status = 'cancelled' }) {
    if (!subscriptionId || Number(subscriptionId) <= 0) {
      throw new Error('subscriptionId must be a positive integer');
    }

    const validStatuses = ['cancelled', 'paused', 'authorized'];
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status "${status}". Must be one of: ${validStatuses.join(', ')}`);
    }

    const subscription = await this.subscriptionRepo.findById(Number(subscriptionId));
    if (!subscription) {
      throw new Error(`Subscription not found with ID: ${subscriptionId}`);
    }

    if (subscription.status === status) {
      return { subscription, changed: false };
    }

    let preapprovalId = subscription.mpPreapprovalId || null;

    // If we don't have mpPreapprovalId yet, try finding it by plan ID in Mercado Pago
    if (!preapprovalId && subscription.mpPreapprovalPlanId && typeof this.mpSubscriptionService.searchPreapprovalsByPlanId === 'function') {
      const results = await this.mpSubscriptionService.searchPreapprovalsByPlanId(subscription.mpPreapprovalPlanId);
      if (Array.isArray(results) && results.length > 0 && results[0].id) {
        preapprovalId = String(results[0].id);
      }
    }

    // If an active Preapproval exists in Mercado Pago, update its status there
    if (preapprovalId) {
      await this.mpSubscriptionService.updatePreapprovalStatus(preapprovalId, status);
    }

    const updatePayload = { status };
    if (preapprovalId && !subscription.mpPreapprovalId) {
      updatePayload.mpPreapprovalId = preapprovalId;
    }

    const updatedSubscription = await this.subscriptionRepo.update(subscription.id, updatePayload);

    // Sync client's mp_subscription_status column
    try {
      await query(
        'UPDATE clients SET mp_subscription_status = $1, updated_at = NOW() WHERE id = $2',
        [status, subscription.clientId]
      );
    } catch (err) {
      console.warn(`[CancelMpSubscription] Could not update client ${subscription.clientId} mp_subscription_status:`, err.message);
    }

    console.log(`[CancelMpSubscription] Subscription #${subscription.id} updated to status "${status}"`);

    return {
      subscription: updatedSubscription,
      changed: true
    };
  }
}
