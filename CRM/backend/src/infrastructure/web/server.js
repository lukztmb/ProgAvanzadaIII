import express from 'express';
import cors from 'cors';
import { router as instanceRoutes } from './routes/instanceRoutes.js';
import { router as messageRoutes } from './routes/messageRoutes.js';
import { createTemplatesRouter } from './routes/TemplatesRouter.js';
import { createContactsRouter } from './routes/ContactsRouter.js';
import { createSchedulesRouter } from './routes/SchedulesRouter.js';
import { createBackupRouter } from './routes/BackupRouter.js';
import { createRulesRouter } from './routes/RulesRouter.js';
import { createClientsRouter } from './routes/ClientsRouter.js';
import { createPaymentsRouter } from './routes/PaymentsRouter.js';
import { createMpSubscriptionsRouter } from './routes/MpSubscriptionsRouter.js';
import { createCallbacksRouter } from './routes/CallbacksRouter.js';
import { createAuthRouter } from './routes/AuthRouter.js';
import { requireAuth } from './middlewares/auth.js';
import { getAllowedCorsOrigins, validateAppConfig } from '../config/appConfig.js';

export function createServer(baileysClient, autoReplyService, repos = {}, services = {}) {
    const app = express();

    // Validate & resolve CORS origins from centralized config (FRONTEND_URL + CORS_ALLOWED_ORIGINS)
    validateAppConfig();
    const allowedOrigins = getAllowedCorsOrigins();

    app.use(cors({
      origin: function (origin, callback) {
        const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : origin;
        if (!normalizedOrigin || allowedOrigins.includes(normalizedOrigin) || allowedOrigins.includes('*')) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With']
    }));

    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Request logging middleware
    app.use((req, res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
        next();
    });

    // Dependency injection to request
    app.use((req, res, next) => {
        req.baileysClient = baileysClient;
        req.messageDispatcher = services.messageDispatcher || null;
        req.autoReplyService = autoReplyService;
        req.ruleRepo = repos.ruleRepo;
        next();
    });

    // === HEALTH CHECK ===
    app.get('/health', async (req, res) => {
        // Basic check to see if server is responding
        res.status(200).json({ status: 'UP', timestamp: new Date().toISOString() });
    });

    // === PUBLIC ROUTES ===
    app.use('/api/v1/auth', createAuthRouter());
    if (repos.transactionRepo && repos.clientRepo) {
      app.use('/api/v1/callbacks', createCallbacksRouter(
        repos.transactionRepo, repos.clientRepo,
        services.notificationService,
        repos.subscriptionRepo,
        services.mpSubscriptionService
      ));
    }

    // === PROTECTED ROUTES ===
    app.use(requireAuth);

    app.use('/instance', instanceRoutes);
    app.use('/message', messageRoutes);

    if (repos.contactRepo && repos.scheduleRepo) {
      app.use('/contacts', createContactsRouter(repos.contactRepo, repos.scheduleRepo));
    }
    if (repos.templateRepo && repos.scheduleRepo && repos.ruleRepo) {
      app.use('/templates', createTemplatesRouter(repos.templateRepo, repos.scheduleRepo, repos.ruleRepo));
    }
    if (repos.scheduleRepo && repos.contactRepo && repos.templateRepo) {
      app.use('/schedules', createSchedulesRouter(repos.scheduleRepo, repos.contactRepo, repos.templateRepo));
    }
    if (repos.contactRepo && repos.templateRepo && repos.scheduleRepo && repos.ruleRepo) {
      app.use('/backup', createBackupRouter(repos.contactRepo, repos.templateRepo, repos.scheduleRepo, repos.ruleRepo));
    }
    if (repos.ruleRepo && repos.templateRepo) {
      app.use('/rules', createRulesRouter(autoReplyService, repos.ruleRepo, repos.templateRepo));
    }

    // New payment routes
    if (repos.clientRepo) {
      app.use('/clients', createClientsRouter(repos.clientRepo));
    }
    if (repos.transactionRepo && repos.clientRepo && repos.paymentMethodRepo && repos.debitBatchRepo) {
      app.use('/payments', createPaymentsRouter(
        repos.transactionRepo, repos.clientRepo, repos.paymentMethodRepo, repos.debitBatchRepo,
        services.notificationService
      ));
    }
    if (repos.subscriptionRepo && repos.clientRepo) {
      app.use('/api/v1/mp/subscriptions', createMpSubscriptionsRouter(
        repos.subscriptionRepo,
        repos.clientRepo,
        services.mpSubscriptionService,
        repos.transactionRepo,
        services.notificationService
      ));
    }

    return app;
}
