import crypto from 'crypto';
import type { Request, RequestHandler, Response } from 'express';
import { db, insertEnterpriseAuditLog } from './db.ts';
import { getSmtpStatus } from './emailService.ts';
import type {
  EnterpriseStatusResponse,
  MetricsJsonResponse,
  RbacRole,
} from './m4Types.ts';

const ROLE_RANK: Record<RbacRole, number> = {
  VIEWER: 1,
  ANALYST: 2,
  FACILITY_MANAGER: 3,
  ADMIN: 4,
};

const VALID_ROLES = new Set<RbacRole>([
  'VIEWER',
  'ANALYST',
  'FACILITY_MANAGER',
  'ADMIN',
]);

const startedAtMs = Date.now();

interface MetricsState {
  requestsTotal: number;
  errorsTotal: number;
  totalDurationMs: number;
}

const metricsState: MetricsState = {
  requestsTotal: 0,
  errorsTotal: 0,
  totalDurationMs: 0,
};

const rateLimitStore = new Map<string, number[]>();

export function resetEnterpriseMetricsForTest(): void {
  metricsState.requestsTotal = 0;
  metricsState.errorsTotal = 0;
  metricsState.totalDurationMs = 0;
  rateLimitStore.clear();
}

function isProbePath(reqPath: string): boolean {
  return reqPath === '/api/health' || reqPath === '/api/ready';
}

function getRateLimitConfig(): { windowMs: number; maxRequests: number } {
  const windowMs = Math.max(
    1000,
    Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000
  );
  const maxRequests = Math.max(
    1,
    Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 120
  );
  return { windowMs, maxRequests };
}

function parseApiKeyMap(): Map<string, RbacRole> {
  const keyMap = new Map<string, RbacRole>();
  const rawKeys = process.env.FACILITYOPS_API_KEYS?.trim();

  if (rawKeys) {
    if (rawKeys.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawKeys) as Record<string, unknown>;
        for (const [k, v] of Object.entries(parsed)) {
          const cleanKey = k.trim();
          const role = String(v || '').trim().toUpperCase() as RbacRole;
          if (cleanKey && VALID_ROLES.has(role)) {
            keyMap.set(cleanKey, role);
          }
        }
      } catch {
        // Ignore malformed JSON and fall through to role-specific env vars
      }
    } else {
      for (const pair of rawKeys.split(',')) {
        const trimmed = pair.trim();
        if (!trimmed) continue;
        const sepIdx = trimmed.lastIndexOf(':');
        if (sepIdx <= 0) continue;
        const cleanKey = trimmed.slice(0, sepIdx).trim();
        const role = trimmed.slice(sepIdx + 1).trim().toUpperCase() as RbacRole;
        if (cleanKey && VALID_ROLES.has(role)) {
          keyMap.set(cleanKey, role);
        }
      }
    }
  }

  const individualVars: Array<[string | undefined, RbacRole]> = [
    [process.env.FACILITYOPS_ADMIN_KEY, 'ADMIN'],
    [process.env.FACILITYOPS_MANAGER_KEY, 'FACILITY_MANAGER'],
    [process.env.FACILITYOPS_ANALYST_KEY, 'ANALYST'],
    [process.env.FACILITYOPS_VIEWER_KEY, 'VIEWER'],
  ];

  for (const [rawVal, role] of individualVars) {
    const clean = rawVal?.trim();
    if (clean && !keyMap.has(clean)) {
      keyMap.set(clean, role);
    }
  }

  return keyMap;
}

function extractApiKey(req: Request): string | null {
  const headerKey = req.header('x-api-key')?.trim();
  if (headerKey) return headerKey;

  const authHeader = req.header('authorization')?.trim();
  if (authHeader && /^bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^bearer\s+/i, '').trim();
    if (token) return token;
  }
  return null;
}

function resolveRequiredRole(method: string, reqPath: string): RbacRole {
  const m = method.toUpperCase();
  const isMutating = m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE';

  // ADMIN routes
  if (
    reqPath === '/api/enterprise/status' ||
    reqPath === '/api/enterprise/audit-logs'
  ) {
    return 'ADMIN';
  }
  if (reqPath.startsWith('/api/department-heads') && isMutating) {
    return 'ADMIN';
  }
  if (reqPath === '/api/notifications/verify-smtp' && m === 'POST') {
    return 'ADMIN';
  }

  // FACILITY_MANAGER routes
  if (
    m === 'POST' &&
    (/^\/api\/m4\/recommendations\/[^/]+\/execute$/.test(reqPath) ||
      /^\/api\/m4\/vendors\/[^/]+\/optimize$/.test(reqPath) ||
      reqPath === '/api/m4/orchestrate' ||
      reqPath === '/api/reports/email' ||
      reqPath === '/api/notifications/dispatch')
  ) {
    return 'FACILITY_MANAGER';
  }
  if (
    isMutating &&
    (reqPath.startsWith('/api/energy/') ||
      reqPath.startsWith('/api/simulator/') ||
      reqPath.startsWith('/api/m2/') ||
      reqPath.startsWith('/api/m3/'))
  ) {
    return 'FACILITY_MANAGER';
  }

  // ANALYST routes
  if (m === 'GET' && /^\/api\/m2\/assets\/[^/]+\/diagnostics$/.test(reqPath)) {
    return 'ANALYST';
  }
  if (
    m === 'POST' &&
    (reqPath === '/api/m4/analyze' ||
      reqPath === '/api/agent/analyze' ||
      reqPath === '/api/reports/preview' ||
      reqPath === '/api/reports/download' ||
      reqPath === '/api/reports/facility-intelligence')
  ) {
    return 'ANALYST';
  }

  // Fallback for any other mutating API route vs read-only VIEWER route
  if (isMutating) {
    return 'FACILITY_MANAGER';
  }
  return 'VIEWER';
}

function extractFacilityIdFromRequest(req: Request): string | null {
  const qFac =
    typeof req.query?.facility_id === 'string'
      ? req.query.facility_id
      : typeof req.query?.facilityId === 'string'
      ? req.query.facilityId
      : null;
  if (qFac && qFac.trim()) return qFac.trim();

  if (req.body && typeof req.body === 'object') {
    const bodyObj = req.body as Record<string, unknown>;
    const bFac =
      typeof bodyObj.facility_id === 'string'
        ? bodyObj.facility_id
        : typeof bodyObj.facilityId === 'string'
        ? bodyObj.facilityId
        : null;
    if (bFac && bFac.trim()) return bFac.trim();
  }
  return null;
}

function shouldWriteAuditLog(method: string, reqPath: string, statusCode: number): boolean {
  if (!reqPath.startsWith('/api/')) return false;
  if ((reqPath === '/api/health' || reqPath === '/api/ready' || reqPath === '/api/metrics') && statusCode < 400) {
    return false;
  }
  if (reqPath === '/api/enterprise/audit-logs' && method === 'GET' && statusCode < 400) {
    return false;
  }
  if (method !== 'GET') return true;
  if (statusCode === 401 || statusCode === 403 || statusCode === 429 || statusCode >= 500) {
    return true;
  }
  if (
    reqPath.startsWith('/api/m4/') ||
    reqPath.startsWith('/api/reports/') ||
    reqPath === '/api/enterprise/status'
  ) {
    return true;
  }
  return false;
}

function describeAuditAction(method: string, reqPath: string, statusCode: number): string {
  if (statusCode === 401) return 'AUTH_UNAUTHORIZED';
  if (statusCode === 403) return 'RBAC_FORBIDDEN';
  if (statusCode === 429) return 'RATE_LIMIT_EXCEEDED';
  if (reqPath === '/api/m4/orchestrate') return 'M4_ORCHESTRATE';
  if (/^\/api\/m4\/recommendations\/[^/]+\/execute$/.test(reqPath)) {
    return 'M4_RECOMMENDATION_EXECUTE';
  }
  if (/^\/api\/m4\/vendors\/[^/]+\/optimize$/.test(reqPath)) {
    return 'M4_VENDOR_OPTIMIZE';
  }
  if (reqPath === '/api/m4/analyze' || reqPath === '/api/agent/analyze') {
    return 'AI_ANALYZE';
  }
  if (reqPath.startsWith('/api/reports/')) {
    return 'REPORT_OPERATION';
  }
  return `${method.toUpperCase()}_${reqPath.replace(/^\/api\//, '').replace(/[^a-zA-Z0-9]+/g, '_').toUpperCase()}`;
}

export function createEnterpriseMiddleware(): {
  requestContextAndLogger: RequestHandler;
  securityHeaders: RequestHandler;
  rateLimiter: RequestHandler;
  authenticateAndAuthorize: RequestHandler;
} {
  const securityHeaders: RequestHandler = (req, res, next) => {
    const incomingId = req.header('x-request-id')?.trim();
    const requestId =
      typeof res.locals.requestId === 'string' && res.locals.requestId
        ? res.locals.requestId
        : incomingId || crypto.randomUUID();
    res.locals.requestId = requestId;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Request-ID', requestId);
    next();
  };

  const requestContextAndLogger: RequestHandler = (req, res, next) => {
    const incomingId = req.header('x-request-id')?.trim();
    const requestId =
      typeof res.locals.requestId === 'string' && res.locals.requestId
        ? res.locals.requestId
        : incomingId || crypto.randomUUID();
    res.locals.requestId = requestId;
    if (!res.getHeader('X-Request-ID')) {
      res.setHeader('X-Request-ID', requestId);
    }

    const startedNs = process.hrtime.bigint();
    let finalized = false;

    const finalizeRequest = () => {
      if (finalized) return;
      finalized = true;

      const durationMs =
        Number(process.hrtime.bigint() - startedNs) / 1_000_000;
      const statusCode = res.statusCode || 200;
      const actorRole =
        typeof res.locals.actorRole === 'string'
          ? res.locals.actorRole
          : process.env.FACILITYOPS_AUTH_ENABLED === 'true'
          ? 'ANONYMOUS'
          : 'LOCAL_ADMIN';

      metricsState.requestsTotal += 1;
      metricsState.totalDurationMs += durationMs;
      if (statusCode >= 400) {
        metricsState.errorsTotal += 1;
      }

      if (req.path.startsWith('/api/')) {
        console.log(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
            request_id: requestId,
            method: req.method,
            path: req.path,
            status_code: statusCode,
            duration_ms: Math.round(durationMs * 100) / 100,
            actor_role: actorRole,
          })
        );
      }

      if (shouldWriteAuditLog(req.method, req.path, statusCode)) {
        try {
          insertEnterpriseAuditLog({
            request_id: requestId,
            actor_role: actorRole,
            method: req.method,
            path: req.path,
            status_code: statusCode,
            facility_id: extractFacilityIdFromRequest(req),
            action: describeAuditAction(req.method, req.path, statusCode),
            details: `duration_ms=${Math.round(durationMs * 100) / 100}`,
          });
        } catch {
          // Do not fail HTTP responses if audit persistence is unavailable (e.g. during shutdown)
        }
      }
    };

    const originalEnd = res.end;
    (res as unknown as { end: (...args: unknown[]) => Response }).end = function (
      this: Response,
      ...args: unknown[]
    ) {
      finalizeRequest();
      return originalEnd.apply(this, args as Parameters<typeof originalEnd>);
    };

    next();
  };

  const rateLimiter: RequestHandler = (req, res, next) => {
    if (!req.path.startsWith('/api/') || isProbePath(req.path)) {
      next();
      return;
    }

    const { windowMs, maxRequests } = getRateLimitConfig();
    const now = Date.now();
    const cutoff = now - windowMs;
    const clientKey = req.ip || req.socket?.remoteAddress || '127.0.0.1';

    if (rateLimitStore.size > 5000) {
      for (const [k, stamps] of rateLimitStore.entries()) {
        const active = stamps.filter((t) => t > cutoff);
        if (active.length === 0) {
          rateLimitStore.delete(k);
        } else {
          rateLimitStore.set(k, active);
        }
      }
    }

    const existing = (rateLimitStore.get(clientKey) || []).filter((t) => t > cutoff);
    if (existing.length >= maxRequests) {
      const oldest = existing[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldest + windowMs - now) / 1000)
      );
      rateLimitStore.set(clientKey, existing);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader(
        'X-RateLimit-Reset',
        String(Math.ceil((oldest + windowMs) / 1000))
      );
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Rate limit exceeded. Please retry after the cooldown window.',
        retry_after_sec: retryAfterSec,
      });
      return;
    }

    existing.push(now);
    rateLimitStore.set(clientKey, existing);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader(
      'X-RateLimit-Remaining',
      String(Math.max(0, maxRequests - existing.length))
    );
    res.setHeader(
      'X-RateLimit-Reset',
      String(Math.ceil((now + windowMs) / 1000))
    );
    next();
  };

  const authenticateAndAuthorize: RequestHandler = (req, res, next) => {
    if (!req.path.startsWith('/api/') || isProbePath(req.path)) {
      next();
      return;
    }

    const authEnabled = process.env.FACILITYOPS_AUTH_ENABLED === 'true';
    if (!authEnabled) {
      res.locals.actorRole = 'LOCAL_ADMIN';
      next();
      return;
    }

    const keyMap = parseApiKeyMap();
    const apiKey = extractApiKey(req);
    if (!apiKey || !keyMap.has(apiKey)) {
      res.locals.actorRole = 'ANONYMOUS';
      res.status(401).json({
        error: 'Unauthorized: missing or invalid API key.',
      });
      return;
    }

    const actorRole = keyMap.get(apiKey)!;
    res.locals.actorRole = actorRole;

    const requiredRole = resolveRequiredRole(req.method, req.path);
    if (ROLE_RANK[actorRole] < ROLE_RANK[requiredRole]) {
      res.status(403).json({
        error: 'Forbidden: insufficient role permissions for this endpoint.',
        actor_role: actorRole,
        required_role: requiredRole,
      });
      return;
    }

    next();
  };

  return {
    requestContextAndLogger,
    securityHeaders,
    rateLimiter,
    authenticateAndAuthorize,
  };
}

function safeCountQuery(sql: string): number {
  try {
    if (!db.open) return 0;
    const row = db.prepare(sql).get() as { c?: number } | undefined;
    return Number(row?.c ?? 0);
  } catch {
    return 0;
  }
}

function safeSumQuery(sql: string): number {
  try {
    if (!db.open) return 0;
    const row = db.prepare(sql).get() as { s?: number } | undefined;
    return Math.round((Number(row?.s ?? 0) + Number.EPSILON) * 100) / 100;
  } catch {
    return 0;
  }
}

export function getMetricsJson(): MetricsJsonResponse {
  const avgLatency =
    metricsState.requestsTotal > 0
      ? Math.round(
          (metricsState.totalDurationMs / metricsState.requestsTotal) * 100
        ) / 100
      : 0;

  return {
    requests_total: metricsState.requestsTotal,
    errors_total: metricsState.errorsTotal,
    avg_latency_ms: avgLatency,
    uptime_sec: Math.round((Date.now() - startedAtMs) / 1000),
    db_counts: {
      facilities: safeCountQuery('SELECT COUNT(*) as c FROM FACILITIES'),
      alerts: safeCountQuery('SELECT COUNT(*) as c FROM ALERTS'),
      work_orders: safeCountQuery('SELECT COUNT(*) as c FROM WORK_ORDERS'),
      open_security_events: safeCountQuery(
        "SELECT COUNT(*) as c FROM SECURITY_EVENTS WHERE status != 'Resolved'"
      ),
      m4_recommendations_pending: safeCountQuery(
        "SELECT COUNT(*) as c FROM M4_COST_RECOMMENDATIONS WHERE status = 'Pending'"
      ),
      m4_orchestration_events: safeCountQuery(
        'SELECT COUNT(*) as c FROM M4_ORCHESTRATION_LOG'
      ),
    },
    m4_monthly_savings_usd: safeSumQuery(
      'SELECT COALESCE(SUM(ai_savings_usd), 0) as s FROM M4_OPEX_LEDGER'
    ),
    timestamp: new Date().toISOString(),
  };
}

export function getMetricsText(): string {
  const m = getMetricsJson();
  const lines = [
    '# HELP facilityops_http_requests_total Total HTTP requests handled by FacilityOps API.',
    '# TYPE facilityops_http_requests_total counter',
    `facilityops_http_requests_total ${m.requests_total}`,
    '# HELP facilityops_http_errors_total Total HTTP 4xx/5xx responses returned by FacilityOps API.',
    '# TYPE facilityops_http_errors_total counter',
    `facilityops_http_errors_total ${m.errors_total}`,
    '# HELP facilityops_http_request_duration_ms_avg Average HTTP request latency in milliseconds.',
    '# TYPE facilityops_http_request_duration_ms_avg gauge',
    `facilityops_http_request_duration_ms_avg ${m.avg_latency_ms}`,
    '# HELP facilityops_m4_monthly_savings_usd Total monthly OPEX savings realized in USD.',
    '# TYPE facilityops_m4_monthly_savings_usd gauge',
    `facilityops_m4_monthly_savings_usd ${m.m4_monthly_savings_usd}`,
    '# HELP facilityops_m4_open_recommendations Pending Milestone 4 cost recommendations count.',
    '# TYPE facilityops_m4_open_recommendations gauge',
    `facilityops_m4_open_recommendations ${m.db_counts.m4_recommendations_pending}`,
    '# HELP facilityops_db_facilities_count Total facilities stored in SQLite.',
    '# TYPE facilityops_db_facilities_count gauge',
    `facilityops_db_facilities_count ${m.db_counts.facilities}`,
    '# HELP facilityops_uptime_seconds Process uptime in seconds.',
    '# TYPE facilityops_uptime_seconds gauge',
    `facilityops_uptime_seconds ${m.uptime_sec}`,
  ];
  return `${lines.join('\n')}\n`;
}

export function getEnterpriseStatus(): EnterpriseStatusResponse {
  const authEnabled = process.env.FACILITYOPS_AUTH_ENABLED === 'true';
  const { windowMs, maxRequests } = getRateLimitConfig();
  const smtpConfigured = getSmtpStatus().configured;
  const geminiRaw = process.env.GEMINI_API_KEY?.trim() || '';
  const geminiConfigured = Boolean(
    geminiRaw && geminiRaw !== 'MY_GEMINI_API_KEY'
  );

  let dbWalMode = false;
  try {
    if (db.open) {
      const walRow = db.pragma('journal_mode', { simple: true });
      dbWalMode = String(walRow).toLowerCase() === 'wal';
    }
  } catch {
    dbWalMode = false;
  }

  const rawCors = process.env.CORS_ORIGINS?.trim();
  const corsOrigins = rawCors
    ? rawCors
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    : ['*'];

  return {
    status: 'operational',
    auth_enabled: authEnabled,
    auth_mode: authEnabled ? 'api_key_rbac' : 'disabled',
    rbac_roles: ['VIEWER', 'ANALYST', 'FACILITY_MANAGER', 'ADMIN'],
    rate_limit: {
      window_ms: windowMs,
      max_requests: maxRequests,
    },
    smtp_configured: smtpConfigured,
    gemini_configured: geminiConfigured,
    db_wal_mode: dbWalMode,
    cors_origins: corsOrigins,
    audit_log_count: safeCountQuery(
      'SELECT COUNT(*) as c FROM M4_ENTERPRISE_AUDIT_LOGS'
    ),
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  };
}
