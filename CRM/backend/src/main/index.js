import dotenv from 'dotenv';
dotenv.config();

import { BaileysClient } from '../infrastructure/baileys/BaileysClient.js';
import { PgBaileysAuthStore } from '../infrastructure/baileys/PgBaileysAuthStore.js';
import { SessionEventBus } from '../infrastructure/baileys/SessionEventBus.js';
import { createServer } from '../infrastructure/web/server.js';
import { BreeScheduler } from '../infrastructure/scheduler/BreeScheduler.js';
import { AutoReplyService } from '../infrastructure/services/AutoReplyService.js';
import { PaymentNotificationService } from '../infrastructure/services/PaymentNotificationService.js';
import { MessageDispatcher } from '../infrastructure/services/MessageDispatcher.js';
import { getListeningAddressLabel } from '../infrastructure/config/appConfig.js';

// PostgreSQL repositories
import { initialize as initDb, close as closeDb } from '../infrastructure/database/PostgresConnection.js';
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

    // 1. Initialize PostgreSQL (includes whatsapp_instances & whatsapp_auth_state tables)
    console.log('[Bootstrap] Initializing PostgreSQL connection...');
    await initDb();
    console.log('[Bootstrap] PostgreSQL ready.');

    // 2. Instantiate repositories
    const ruleRepo = new PgAutoReplyRuleRepository();
    const templateRepo = new PgTemplateRepository();
    const contactRepo = new PgContactRepository();
    const scheduleRepo = new PgScheduleRepository();
    const clientRepo = new PgClientRepository();
    const paymentMethodRepo = new PgPaymentMethodRepository();
    const transactionRepo = new PgPaymentTransactionRepository();
    const debitBatchRepo = new PgDebitBatchRepository();
    const subscriptionRepo = new PgSubscriptionRepository();

    // 3. Instantiate WhatsApp session bus, PostgreSQL auth store, BaileysClient & MessageDispatcher
    const eventBus = new SessionEventBus();
    const authStore = new PgBaileysAuthStore();
    const baileysClient = new BaileysClient({ authStore, eventBus });
    const messageDispatcher = new MessageDispatcher(baileysClient);

    // 4. Initialize Auto-reply & Payment notification services BEFORE restoring sessions
    //    so zero incoming/offline messages are dropped during cold start.
    const autoReplyService = new AutoReplyService(
      baileysClient,
      ruleRepo,
      templateRepo,
      contactRepo,
      messageDispatcher
    );
    await autoReplyService.loadAllActiveRules();
    autoReplyService.bindToEventBus(eventBus);

    const notificationService = new PaymentNotificationService(
      baileysClient,
      clientRepo,
      messageDispatcher
    );

    // 5. Mercado Pago subscription service (SDK v2/v3)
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

    // 6. Create and start Express server FIRST so Render /health passes immediately
    const repos = {
      contactRepo, templateRepo, scheduleRepo, ruleRepo,
      clientRepo, paymentMethodRepo, transactionRepo, debitBatchRepo,
      subscriptionRepo
    };
    const services = { notificationService, mpSubscriptionService, messageDispatcher };
    const app = createServer(baileysClient, autoReplyService, repos, services);

    const server = app.listen(port, () => {
        console.log(`Backend CRM WhatsApp server running on ${getListeningAddressLabel(port)}`);
    });

    // 7. Start Bree scheduler with MessageDispatcher
    const scheduler = new BreeScheduler(baileysClient, {
        databaseUrl: process.env.DATABASE_URL,
        messageDispatcher
    });
    scheduler.start();

    // 8. Restore registered WhatsApp sessions asynchronously (non-blocking)
    baileysClient.loadSavedInstances().catch((err) => {
        console.error('[Bootstrap] Background WhatsApp session restoration error:', err?.message || err);
    });

    // 9. Graceful shutdown (Render SIGTERM / local SIGINT)
    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`[Bootstrap] Received ${signal}. Starting graceful shutdown...`);

        try {
            await scheduler.stop();
        } catch (err) {
            console.error('[Bootstrap] Error stopping scheduler:', err?.message || err);
        }

        await new Promise((resolve) => {
            server.close(() => resolve());
            setTimeout(resolve, 3000);
        });

        try {
            messageDispatcher.shutdown();
        } catch (err) {
            console.error('[Bootstrap] Error shutting down MessageDispatcher:', err?.message || err);
        }

        try {
            await baileysClient.shutdown();
        } catch (err) {
            console.error('[Bootstrap] Error shutting down BaileysClient:', err?.message || err);
        }

        try {
            await closeDb();
        } catch (err) {
            console.error('[Bootstrap] Error closing PostgreSQL pool:', err?.message || err);
        }

        console.log('[Bootstrap] Graceful shutdown complete.');
        process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch(console.error);
