import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getFrontendUrl,
  buildFrontendPageUrl,
  getCallbackBaseUrl,
  getAllowedCorsOrigins,
  validateAppConfig
} from '../src/infrastructure/config/appConfig.js';
import { CreatePreapprovalPlan } from '../src/application/usecases/CreatePreapprovalPlan.js';
import { MercadoPagoService } from '../src/infrastructure/payments/MercadoPagoService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(__dirname, '../src');

test('appConfig resolves canonical FRONTEND_URL, strips trailing slashes, and avoids localhost when comma-listed', () => {
  // Single Render URL
  assert.strictEqual(
    getFrontendUrl(null, { FRONTEND_URL: 'https://warap-frontend.onrender.com/' }),
    'https://warap-frontend.onrender.com'
  );

  // Legacy comma-separated FRONTEND_URL with localhost listed first -> still picks public HTTPS URL
  assert.strictEqual(
    getFrontendUrl(null, {
      FRONTEND_URL: 'http://localhost:5173,capacitor://localhost,https://warap-frontend.onrender.com/'
    }),
    'https://warap-frontend.onrender.com'
  );

  // buildFrontendPageUrl constructs page routes cleanly
  assert.strictEqual(
    buildFrontendPageUrl(
      '/cobranzas/pagos',
      { status: 'approved' },
      null,
      { FRONTEND_URL: 'https://warap-frontend.onrender.com/' }
    ),
    'https://warap-frontend.onrender.com/cobranzas/pagos?status=approved'
  );

  // Callback URL falls back to RENDER_EXTERNAL_URL
  assert.strictEqual(
    getCallbackBaseUrl(null, { RENDER_EXTERNAL_URL: 'https://warap-api.onrender.com/' }),
    'https://warap-api.onrender.com'
  );
});

test('appConfig separates production CORS origins from dev localhost defaults', () => {
  const prodOrigins = getAllowedCorsOrigins({
    NODE_ENV: 'production',
    FRONTEND_URL: 'https://warap-frontend.onrender.com/',
    CORS_ALLOWED_ORIGINS: 'https://preview.onrender.com',
    RENDER_EXTERNAL_URL: 'https://warap-api.onrender.com'
  });

  assert.ok(prodOrigins.includes('https://warap-frontend.onrender.com'));
  assert.ok(prodOrigins.includes('https://preview.onrender.com'));
  assert.ok(prodOrigins.includes('https://warap-api.onrender.com'));
  assert.ok(prodOrigins.includes('capacitor://localhost'));
  assert.ok(prodOrigins.includes('https://localhost'));
  assert.strictEqual(prodOrigins.includes('http://localhost:5173'), false, 'Dev origin must not be enabled in production');

  const devOrigins = getAllowedCorsOrigins({ NODE_ENV: 'development' });
  assert.ok(devOrigins.includes('http://localhost:5173'));
});

test('validateAppConfig flags missing or localhost FRONTEND_URL in production', () => {
  const missingRes = validateAppConfig({ NODE_ENV: 'production' });
  assert.strictEqual(missingRes.valid, false);
  assert.ok(missingRes.warnings.length > 0);

  const localRes = validateAppConfig({
    NODE_ENV: 'production',
    FRONTEND_URL: 'http://localhost:5173'
  });
  assert.strictEqual(localRes.valid, false);

  assert.throws(
    () => validateAppConfig({ NODE_ENV: 'production', STRICT_ENV_VALIDATION: 'true' }),
    /Invalid production configuration/
  );

  const okRes = validateAppConfig({
    NODE_ENV: 'production',
    FRONTEND_URL: 'https://warap-frontend.onrender.com'
  });
  assert.strictEqual(okRes.valid, true);
});

test('CreatePreapprovalPlan and MercadoPagoService use FRONTEND_URL env var for back_urls', async () => {
  const prevFrontend = process.env.FRONTEND_URL;
  const prevCallback = process.env.CALLBACK_BASE_URL;
  process.env.FRONTEND_URL = 'https://crm-render.onrender.com/';
  process.env.CALLBACK_BASE_URL = 'https://crm-api.onrender.com/';

  try {
    // 1. CreatePreapprovalPlan
    let capturedBackUrl = null;
    const uc = new CreatePreapprovalPlan(
      { create: async (d) => ({ id: 1, ...d }) },
      { findById: async () => ({ id: 10, name: 'Test' }) },
      {
        createPreapprovalPlan: async ({ backUrl }) => {
          capturedBackUrl = backUrl;
          return { planId: 'plan_1', initPoint: 'https://mp.test/init' };
        }
      }
    );
    await uc.execute({ clientId: 10, amount: 5000, reason: 'Plan' });
    assert.strictEqual(capturedBackUrl, 'https://crm-render.onrender.com/cobranzas/mercadopago?status=success');

    // 2. MercadoPagoService.createPaymentLink
    const mp = new MercadoPagoService({ accessToken: 'TEST-123' });
    let capturedPayload = null;
    mp.client = {
      post: async (_url, payload) => {
        capturedPayload = payload;
        return { data: { id: 'pref-1', init_point: 'https://mp.test/checkout' } };
      }
    };
    await mp.createPaymentLink({
      amount: 1000,
      description: 'Cuota',
      payerEmail: 'cliente@test.com',
      externalReference: 'ref-1'
    });
    assert.deepStrictEqual(capturedPayload.back_urls, {
      success: 'https://crm-render.onrender.com/cobranzas/pagos?status=approved',
      pending: 'https://crm-render.onrender.com/cobranzas/pagos?status=pending',
      failure: 'https://crm-render.onrender.com/cobranzas/pagos?status=failure'
    });
    assert.strictEqual(capturedPayload.notification_url, 'https://crm-api.onrender.com/api/v1/callbacks/mercadopago');
  } finally {
    if (prevFrontend === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = prevFrontend;
    if (prevCallback === undefined) delete process.env.CALLBACK_BASE_URL;
    else process.env.CALLBACK_BASE_URL = prevCallback;
  }
});

test('Zero hardcoded localhost or warapex.com URLs remain in application, payments, or web layers', () => {
  const dirsToScan = [
    path.join(SRC_ROOT, 'application'),
    path.join(SRC_ROOT, 'infrastructure', 'payments'),
    path.join(SRC_ROOT, 'infrastructure', 'web')
  ];

  const violations = [];
  const pattern = /(localhost|127\.0\.0\.1|warapex\.com)/i;

  function scanDir(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (entry.name.endsWith('.js')) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (pattern.test(content)) {
          violations.push(path.relative(SRC_ROOT, fullPath));
        }
      }
    }
  }

  for (const d of dirsToScan) scanDir(d);
  assert.deepStrictEqual(violations, [], `Found hardcoded frontend/localhost URLs in: ${violations.join(', ')}`);
});
