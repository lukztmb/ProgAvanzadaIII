/**
 * Use case: Create a Mercado Pago Preapproval Plan for a client.
 * Generates a recurring monthly subscription plan and returns the init_point URL.
 */
export class CreatePreapprovalPlan {
  /**
   * @param {Object} subscriptionRepo - PgSubscriptionRepository instance
   * @param {Object} clientRepo - PgClientRepository instance
   * @param {Object} mpSubscriptionService - MpSubscriptionService instance
   */
  constructor(subscriptionRepo, clientRepo, mpSubscriptionService) {
    if (!subscriptionRepo) {
      throw new Error('CreatePreapprovalPlan: subscriptionRepo is required');
    }
    if (!clientRepo) {
      throw new Error('CreatePreapprovalPlan: clientRepo is required');
    }
    if (!mpSubscriptionService) {
      throw new Error('CreatePreapprovalPlan: mpSubscriptionService is required');
    }

    this.subscriptionRepo = subscriptionRepo;
    this.clientRepo = clientRepo;
    this.mpSubscriptionService = mpSubscriptionService;
  }

  /**
   * @param {Object} params
   * @param {number} params.clientId - Client to create the plan for
   * @param {number} params.amount - Monthly amount in ARS
   * @param {string} params.reason - Description of the subscription
   * @returns {Promise<{subscription: Object, initPoint: string}>}
   */
  async execute({ clientId, amount, reason }) {
    console.log(`[CreatePreapprovalPlan] Starting execution for clientId: ${clientId}, amount: ${amount}, reason: "${reason}"`);

    try {
      if (!clientId) {
        throw new Error('clientId is required');
      }
      if (!amount || Number(amount) <= 0) {
        throw new Error('amount must be a positive number');
      }
      if (!reason || typeof reason !== 'string' || !reason.trim()) {
        throw new Error('reason is required and must be non-empty');
      }

      // 1. Validate client exists via clientRepo.findById
      const client = await this.clientRepo.findById(clientId);
      if (!client) {
        throw new Error(`Client not found with ID: ${clientId}`);
      }

      // 2. Build backUrl from FRONTEND_URL env var (decoupled from backend webhook URL)
      const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost';
      const frontendUrl = rawFrontendUrl.split(',')[0].trim().replace(/\/+$/, '');
      const backUrl = `${frontendUrl}/cobranzas/mercadopago?status=success`;

      // 3. Use externalReference = clientId.toString()
      const externalReference = clientId.toString();

      // 4. Call mpSubscriptionService.createPreapprovalPlan({ amount, reason, externalReference, backUrl })
      const mpResult = await this.mpSubscriptionService.createPreapprovalPlan({
        amount: Number(amount),
        reason: reason.trim(),
        externalReference,
        backUrl
      });

      // 5. Persist to DB via subscriptionRepo.create
      const subscription = await this.subscriptionRepo.create({
        clientId: Number(clientId),
        mpPreapprovalPlanId: mpResult.planId || null,
        status: 'pending',
        reason: reason.trim(),
        amount: Number(amount),
        frequency: 1,
        frequencyType: 'months',
        initPoint: mpResult.initPoint || null,
        externalReference
      });

      console.log(`[CreatePreapprovalPlan] Created subscription #${subscription.id} for client #${clientId} (planId: ${mpResult.planId})`);

      // 6. Return { subscription, initPoint: result.initPoint }
      return {
        subscription,
        initPoint: mpResult.initPoint
      };
    } catch (error) {
      console.error(`[CreatePreapprovalPlan] Error creating plan for clientId ${clientId}:`, error?.message || error);
      throw error;
    }
  }
}
