const DEV_LOCAL_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:80',
  'http://localhost',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:80',
  'http://127.0.0.1'
];

const CAPACITOR_ORIGINS = [
  'capacitor://localhost',
  'https://localhost'
];

const DEFAULT_DEV_FRONTEND_URL = 'http://localhost:5173';

let multiFrontendUrlWarned = false;

/**
 * Normalizes a URL string by trimming whitespace and stripping trailing slashes.
 * @param {string|null|undefined} raw
 * @returns {string}
 */
export function normalizeUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Splits a comma-separated list of origins/URLs into normalized non-empty strings.
 * @param {string|null|undefined} raw
 * @returns {string[]}
 */
export function parseUrlList(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => normalizeUrl(entry))
    .filter(Boolean);
}

/**
 * Checks whether an HTTP(S) URL points to a loopback address (localhost / 127.0.0.1).
 * @param {string} urlStr
 * @returns {boolean}
 */
export function isLocalhostUrl(urlStr) {
  if (!urlStr) return false;
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol === 'capacitor:') return false;
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(urlStr);
  }
}

/**
 * Resolves the canonical public Frontend URL from environment or explicit override.
 * Backward-compatible if FRONTEND_URL still contains a comma-separated list: prefers
 * the first non-localhost HTTPS/HTTP URL so Render deployments never emit localhost back_urls.
 *
 * @param {string|null} [overrideUrl=null]
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string}
 */
export function getFrontendUrl(overrideUrl = null, env = process.env) {
  const raw = overrideUrl || env.FRONTEND_URL || '';
  const candidates = parseUrlList(raw);

  if (candidates.length > 1 && !overrideUrl && !multiFrontendUrlWarned) {
    multiFrontendUrlWarned = true;
    console.warn(
      '[AppConfig] FRONTEND_URL contains multiple comma-separated values. ' +
      'Prefer setting a single canonical URL in FRONTEND_URL and moving extra CORS origins to CORS_ALLOWED_ORIGINS.'
    );
  }

  if (candidates.length > 0) {
    const httpsPublic = candidates.find((u) => u.startsWith('https://') && !isLocalhostUrl(u));
    if (httpsPublic) return httpsPublic;

    const httpPublic = candidates.find((u) => u.startsWith('http://') && !isLocalhostUrl(u));
    if (httpPublic) return httpPublic;

    return candidates[0];
  }

  if (env.NODE_ENV === 'production') {
    const renderFallback = normalizeUrl(env.RENDER_EXTERNAL_URL);
    if (renderFallback) {
      console.error(
        '[AppConfig] FRONTEND_URL is not set in production! Falling back to RENDER_EXTERNAL_URL. ' +
        'Set FRONTEND_URL to your deployed frontend URL (e.g. https://your-frontend.onrender.com).'
      );
      return renderFallback;
    }
    console.error('[AppConfig] FRONTEND_URL is not set in production!');
    return '';
  }

  return DEFAULT_DEV_FRONTEND_URL;
}

/**
 * Builds an absolute URL to a frontend page route (e.g. '/cobranzas/pagos') with optional query params.
 *
 * @param {string} pagePath
 * @param {Record<string, string|number|boolean|undefined|null>} [queryParams={}]
 * @param {string|null} [overrideUrl=null]
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string}
 */
export function buildFrontendPageUrl(pagePath, queryParams = {}, overrideUrl = null, env = process.env) {
  const base = getFrontendUrl(overrideUrl, env);
  const cleanPath = pagePath
    ? (pagePath.startsWith('/') ? pagePath : `/${pagePath}`)
    : '';

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams || {})) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }

  const qs = search.toString();
  return `${base}${cleanPath}${qs ? `?${qs}` : ''}`;
}

/**
 * Resolves the public Backend callback base URL (for payment provider webhooks).
 * Falls back to RENDER_EXTERNAL_URL when running on Render.
 *
 * @param {string|null} [overrideUrl=null]
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string}
 */
export function getCallbackBaseUrl(overrideUrl = null, env = process.env) {
  return normalizeUrl(overrideUrl || env.CALLBACK_BASE_URL || env.RENDER_EXTERNAL_URL || '');
}

/**
 * Computes the deduplicated list of allowed CORS origins.
 * Combines FRONTEND_URL, CORS_ALLOWED_ORIGINS, Capacitor native origins, RENDER_EXTERNAL_URL,
 * and local development origins when NODE_ENV !== 'production'.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string[]}
 */
export function getAllowedCorsOrigins(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const frontendEntries = parseUrlList(env.FRONTEND_URL);
  const explicitCors = parseUrlList(env.CORS_ALLOWED_ORIGINS);
  const renderUrl = normalizeUrl(env.RENDER_EXTERNAL_URL);

  const origins = [
    ...frontendEntries,
    ...explicitCors,
    ...CAPACITOR_ORIGINS,
    ...(renderUrl ? [renderUrl] : []),
    ...(isProd ? [] : DEV_LOCAL_ORIGINS)
  ];

  return Array.from(new Set(origins.filter(Boolean)));
}

/**
 * Validates frontend/CORS configuration on startup.
 * Logs clear diagnostics in production if FRONTEND_URL is missing or points to localhost.
 * Throws only when STRICT_ENV_VALIDATION === 'true'.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {{ valid: boolean, warnings: string[], frontendUrl: string, allowedOrigins: string[] }}
 */
export function validateAppConfig(env = process.env) {
  const warnings = [];
  const frontendUrl = getFrontendUrl(null, env);
  const allowedOrigins = getAllowedCorsOrigins(env);

  if (env.NODE_ENV === 'production') {
    if (!env.FRONTEND_URL || !env.FRONTEND_URL.trim()) {
      warnings.push('FRONTEND_URL is missing in production environment.');
    } else if (isLocalhostUrl(frontendUrl)) {
      warnings.push(`FRONTEND_URL resolves to a localhost address ("${frontendUrl}") in production.`);
    }
  }

  for (const w of warnings) {
    console.error(`[AppConfig] WARNING: ${w}`);
  }

  if (warnings.length > 0 && env.STRICT_ENV_VALIDATION === 'true') {
    throw new Error(`[AppConfig] Invalid production configuration: ${warnings.join(' ')}`);
  }

  return {
    valid: warnings.length === 0,
    warnings,
    frontendUrl,
    allowedOrigins
  };
}

/**
 * Human-readable listening address for startup logs (avoids hardcoding localhost in cloud logs).
 *
 * @param {number|string} port
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string}
 */
export function getListeningAddressLabel(port, env = process.env) {
  const external = normalizeUrl(env.RENDER_EXTERNAL_URL || env.CALLBACK_BASE_URL || '');
  return external ? `${external} (port ${port})` : `port ${port}`;
}
