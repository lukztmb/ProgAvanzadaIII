const fs = require('fs');

let mp = fs.readFileSync('src/infrastructure/payments/MercadoPagoService.js', 'utf8');

mp = mp.replace(
  `const paymentDetails = await this.getPaymentStatus(externalId);
            internalStatus = this._mapStatus(paymentDetails.status);`,
  `const paymentDetails = await this.getPaymentStatus(externalId);
            internalStatus = paymentDetails.status;
            externalId = paymentDetails.raw.external_reference; // Use the actual reference passed when created`
);

mp = mp.replace(
  `return {
        isValid,
        eventType,
        externalId: externalId?.toString(),
        status: internalStatus,
        raw: body
      };`,
  `return {
        isValid,
        eventType,
        externalId: externalId?.toString(),
        idempotencyKey: externalId?.toString(),
        status: internalStatus,
        raw: body
      };`
);

fs.writeFileSync('src/infrastructure/payments/MercadoPagoService.js', mp);

let p360 = fs.readFileSync('src/infrastructure/payments/Pagos360Service.js', 'utf8');

p360 = p360.replace(
  `const signatureHeader = headers['authorization'] || headers['x-signature'];
      let isValid = true;`,
  `const signatureHeader = headers['authorization'] || headers['x-signature'];
      let isValid = false;

      if (!secret) {
        isValid = true;
      } else if (signatureHeader) {
        const crypto = await import('crypto');
        const hmac = crypto.createHmac('sha256', secret);
        hmac.update(JSON.stringify(body));
        const digest = hmac.digest('hex');
        try {
          isValid = crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signatureHeader)) || signatureHeader === \`Bearer \${secret}\`;
        } catch (e) {
          isValid = false;
        }
      }`
);

fs.writeFileSync('src/infrastructure/payments/Pagos360Service.js', p360);

let webhook = fs.readFileSync('src/application/usecases/ProcessWebhook.js', 'utf8');

webhook = webhook.replace(
  `// Find by externalId (the correct method name)
    const transaction = await this.transactionRepo.findByExternalId(webhookData.externalId);`,
  `let transaction;
    // Prefer idempotencyKey since externalId might be the preference ID
    if (webhookData.idempotencyKey) {
      transaction = await this.transactionRepo.findByIdempotencyKey(webhookData.idempotencyKey);
    }
    
    if (!transaction && webhookData.externalId) {
      transaction = await this.transactionRepo.findByExternalId(webhookData.externalId);
    }`
);

webhook = webhook.replace(
  `// Idempotency check
    if (transaction.status === webhookData.status && transaction.status !== 'pending') {
      console.log(\`[ProcessWebhook] Transaction \${transaction.id} already processed with status \${transaction.status}\`);
      return { transaction, eventType: webhookData.eventType, isNew: false };
    }`,
  `// Strict State Transition & Idempotency Check
    if (transaction.status === webhookData.status) {
      console.log(\`[ProcessWebhook] Transaction \${transaction.id} already processed with status \${transaction.status}\`);
      return { transaction, eventType: webhookData.eventType, isNew: false };
    }
    
    // Cannot go backwards from terminal states (approved, refunded, cancelled) unless it's a valid transition
    const terminalStates = ['approved', 'refunded', 'cancelled'];
    if (terminalStates.includes(transaction.status) && webhookData.status === 'pending') {
      console.warn(\`[ProcessWebhook] Invalid state transition for \${transaction.id} from \${transaction.status} to pending. Ignoring.\`);
      return { transaction, eventType: webhookData.eventType, isNew: false };
    }`
);

fs.writeFileSync('src/application/usecases/ProcessWebhook.js', webhook);
