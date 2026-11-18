import dotenv from 'dotenv';
dotenv.config();

import { BaileysClient } from '../infrastructure/baileys/BaileysClient.js';
import { createServer } from '../infrastructure/web/server.js';
import { BreeScheduler } from '../infrastructure/scheduler/BreeScheduler.js';
import { AutoReplyService } from '../infrastructure/services/AutoReplyService.js';
import { PaymentNotificationService } from '../infrastructure/services/PaymentNotificationService.js';

// PostgreSQL repositories
import { initialize as initDb } from '../infrastructure/database/PostgresConnection.js';
import { PgAutoReplyRuleRepository } from '../infrastructure/repositories/PgAutoReplyRuleRepository.js';
import { PgTemplateRepository } from '../infrastructure/repositories/PgTemplateRepository.js';
import { PgContactRepository } from '../infrastructure/repositories/PgContactRepository.js';
import { PgClientRepository } from '../infrastructure/repositories/PgClientRepository.js';
import { PgPaymentMethodRepository } from '../infrastructure/repositories/PgPaymentMethodRepository.js';
import { PgPaymentTransactionRepository } from '../infrastructure/repositories/PgPaymentTransactionRepository.js';
import { PgDebitBatchRepository } from '../infrastructure/repositories/PgDebitBatchRepository.js';
import { PgScheduleRepository } from '../infrastructure/repositories/PgScheduleRepository.js';
import { PgSubscriptionRepository } from '../infrastructure/repositories/PgSubscriptionRepository.js';
import { MpSubscriptionService } from '../infrastructure/payments/MpSubscriptionService.js';

async function bootstrap() {
    const port = process.env.PORT || 3333;

    // Initialize PostgreSQL
    console.log('[Bootstrap] Initializing PostgreSQL connection...');
    await initDb();
    console.log('[Bootstrap] PostgreSQL ready.');

    // Baileys WhatsApp client
    const baileysClient = new BaileysClient();
    await baileysClient.loadSavedInstances();

    // PostgreSQL repositories
    const ruleRepo = new PgAutoReplyRuleRepository();
    const templateRepo = new PgTemplateRepository();
    const contactRepo = new PgContactRepository();
    const scheduleRepo = new PgScheduleRepository();
    const clientRepo = new PgClientRepository();
    const paymentMethodRepo = new PgPaymentMethodRepository();
    const transactionRepo = new PgPaymentTransactionRepository();
    const debitBatchRepo = new PgDebitBatchRepository();
    const subscriptionRepo = new PgSubscriptionRepository();

    // Auto-reply service
    const autoReplyService = new AutoReplyService(baileysClient, ruleRepo, templateRepo, contactRepo);
    await autoReplyService.loadAllActiveRules();

    baileysClient.setOnMessageReceived((instanceKey, senderJid, text, pushName) => {
        autoReplyService.handleIncomingMessage(instanceKey, senderJid, text, pushName);
    });

    // Payment notification service
    const notificationService = new PaymentNotificationService(baileysClient, clientRepo);

    // Mercado Pago subscription service (SDK v2/v3)
    let mpSubscriptionService = null;
    const mpAccessToken = (process.env.MP_ACCESS_TOKEN || process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
    const mpWebhookSecret = (process.env.MP_WEBHOOK_SECRET || process.env.MERCADOPAGO_WEBHOOK_SECRET || '').trim() || null;

    if (mpAccessToken) {
      mpSubscriptionService = new MpSubscriptionService({
        accessToken: mpAccessToken,
        webhookSecret: mpWebhookSecret
      });
      console.log(`[Bootstrap] Mercado Pago Subscription Service initialized (${mpWebhookSecret ? 'HMAC + API mode' : 'Direct-API verification mode'}).`);
    } else {
      console.warn('[Bootstrap] MP_ACCESS_TOKEN/MERCADOPAGO_ACCESS_TOKEN not provided. Mercado Pago subscription service will operate in unconfigured mode.');
    }

    // Create Express server with repos and services
    const repos = {
      contactRepo, templateRepo, scheduleRepo, ruleRepo,
      clientRepo, paymentMethodRepo, transactionRepo, debitBatchRepo,
      subscriptionRepo
    };
    const services = { notificationService, mpSubscriptionService };
    const app = createServer(baileysClient, autoReplyService, repos, services);

    // Bree scheduler
    const scheduler = new BreeScheduler(baileysClient, {
        databaseUrl: process.env.DATABASE_URL
    });
    scheduler.start();

    app.listen(port, () => {
        console.log(`Backend CRM WhatsApp server running on http://localhost:${port}`);
    });

    // Graceful shutdown
    const shutdown = async () => {
        console.log('[Bootstrap] Shutting down...');
        await scheduler.stop();
        process.exit(0);
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
}

bootstrap().catch(console.error);
