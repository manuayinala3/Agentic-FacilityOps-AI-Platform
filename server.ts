import 'dotenv/config';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  closeDatabase,
  createDepartmentHead,
  db,
  deleteDepartmentHead,
  EMAIL_REGEX,
  getFacility,
  getFacilityAgentSnapshot,
  initDatabase,
  listDepartmentHeads,
  listEnterpriseAuditLogs,
  listFacilities,
  listNotificationLogs,
  updateDepartmentHead,
  VALID_DEPARTMENT_TYPES,
} from './src/server/db.ts';
import {
  executeCostRecommendation,
  getCostExecutiveOverview,
  getExecutiveAnalytics,
  getRoiReport,
  initCostExecutiveTables,
  isValidM4FacilityScope,
  listCostRecommendations,
  listOrchestrationLogs,
  listVendorContracts,
  normalizeM4FacilityScope,
  optimizeVendorContract,
} from './src/server/costExecutiveEngine.ts';
import {
  dispatchNotificationBatch,
  getSmtpStatus,
  type MaintenanceDetailPayload,
  sendTestEmailToHead,
  verifySmtpConnection,
} from './src/server/emailService.ts';
import {
  detectEnergyAnomalies,
  exportTelemetryCsv,
  forecastFutureDemand,
  getEnergyDistribution,
  getEnergyHeatmap,
  getEnergyRecommendations,
  getLiveReading,
  getPortfolioBenchmark,
  getPreviousWeekComparison,
  getRealTelemetryChartStream,
  getSummaryKpis,
  getTelemetryHistory,
  initEnergyEngineTables,
  normalizeTelemetryZones,
  runAnomalyBenchmark,
  runEnergyAudit,
  seedEnergyDatabase,
  updateRecommendationStatus,
} from './src/server/energyEngine.ts';
import {
  createEnterpriseMiddleware,
  getEnterpriseStatus,
  getMetricsJson,
  getMetricsText,
} from './src/server/enterpriseMiddleware.ts';
import {
  runCostOptimizationGraph,
  runCrossAgentOrchestrationGraph,
  runFacilityAnalystGraph,
} from './src/server/facilityAgentGraph.ts';
import {
  compileReportDataWithAi,
  generateCsvText,
  generateDocxBuffer,
  generateJsonReport,
  generateMarkdownText,
  generatePdfBuffer,
  getDepartmentForReportType,
  listReportHistory,
  saveReportHistory,
} from './src/server/reportGenerator.ts';
import {
  createWorkOrder,
  dispatchWorkOrder,
  getAssetDiagnostics,
  getFleetSummary,
  getMaintenanceAsset,
  getMaintenanceKpis,
  getPipelineMetrics,
  getPredictiveHealthForecast,
  getSensorHistory,
  getWorkOrder,
  initMaintenanceTables,
  listMaintenanceAssets,
  listWorkOrders,
  refreshHealthScores,
  retrainBaselineModel,
  simulateFacilityTelemetry,
  updateMaintenanceAsset,
} from './src/server/maintenanceEngine.ts';
import {
  createVisitorCheckIn,
  getOccupancyForecastBenchmark,
  getOccupancySecurityOverview,
  initOccupancySecurityTables,
  optimizeCrowdedZones,
  optimizeZoneSpaceAndHvac,
  simulateOccupancySecurityTelemetry,
  updateSecurityEventWorkflow,
  updateVisitorStatus,
} from './src/server/occupancySecurityEngine.ts';
import type {
  M4AgentCode,
  ReadinessResponse,
  VendorActionTag,
} from './src/server/m4Types.ts';
import type { TelemetrySnapshotPayload } from './src/types/facility.ts';
import type {
  HealthTier,
  WorkOrderSeverity,
  WorkOrderStatus,
} from './src/types/maintenance.ts';
import type {
  SecurityIncidentStatus,
  VisitorStatus,
} from './src/types/occupancySecurity.ts';
import type {
  DateRangePreset,
  DepartmentType,
  PayloadType,
  ReportDocumentFormat,
  ReportType,
} from './src/types/operations.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REQUIRED_READINESS_TABLES = [
  'FACILITIES',
  'ENERGY_TELEMETRY',
  'ASSETS',
  'OCCUPANCY_ZONES',
  'M4_OPEX_LEDGER',
  'M4_COST_RECOMMENDATIONS',
  'M4_VENDOR_CONTRACTS',
  'M4_ORCHESTRATION_LOG',
] as const;

const VALID_VENDOR_ACTIONS: readonly VendorActionTag[] = [
  'Consolidate',
  'Renegotiate',
  'Optimal',
  'Monitor',
];

const VALID_AGENT_CODES: readonly M4AgentCode[] = ['M1', 'M2', 'M3', 'M4'];

const VALID_REPORT_FORMATS: readonly ReportDocumentFormat[] = [
  'pdf',
  'docx',
  'md',
  'csv',
  'json',
];

const VALID_REPORT_TYPES: readonly ReportType[] = [
  'ENERGY_SUSTAINABILITY',
  'PREDICTIVE_MAINTENANCE',
  'SECURITY_OCCUPANCY',
  'EXECUTIVE_COST_ROI',
  'FACILITY_INTELLIGENCE',
];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function startServer() {
  initDatabase();
  initEnergyEngineTables();
  initMaintenanceTables();
  initOccupancySecurityTables();
  initCostExecutiveTables();

  const app = express();
  const {
    requestContextAndLogger,
    securityHeaders,
    rateLimiter,
    authenticateAndAuthorize,
  } = createEnterpriseMiddleware();

  // CORS support (configurable via CORS_ORIGINS)
  app.use((req, res, next) => {
    const rawCors = process.env.CORS_ORIGINS?.trim();
    const requestOrigin = req.header('origin');
    if (!rawCors || rawCors === '*') {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin) {
      const allowed = rawCors
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      if (allowed.includes(requestOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        res.setHeader('Vary', 'Origin');
      }
    }
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PATCH, PUT, DELETE, OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-API-Key, X-Request-ID'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(securityHeaders);
  app.use(requestContextAndLogger);
  app.use(rateLimiter);
  app.use(express.json({ limit: '2mb' }));

  // Malformed JSON body handler -> 400 JSON
  app.use(
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (
        err instanceof SyntaxError &&
        typeof (err as { status?: number }).status === 'number' &&
        (err as { status?: number }).status === 400 &&
        'body' in (err as object)
      ) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    }
  );

  app.use(authenticateAndAuthorize);

  // Enterprise Probes, Metrics & Governance Routes
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      engine: 'langgraph-gemini',
      database: 'sqlite',
      uptime_sec: Math.round(process.uptime()),
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/ready', (_req, res) => {
    const timestamp = new Date().toISOString();
    try {
      db.prepare('SELECT 1').get();
      const existingRows = db
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${REQUIRED_READINESS_TABLES.map(() => '?').join(', ')})`
        )
        .all(...REQUIRED_READINESS_TABLES) as Array<{ name: string }>;
      const existingSet = new Set(existingRows.map((r) => r.name));
      const tablesVerified: string[] = [];
      const missingTables: string[] = [];

      for (const tbl of REQUIRED_READINESS_TABLES) {
        if (!existingSet.has(tbl)) {
          missingTables.push(tbl);
        } else {
          db.prepare(`SELECT 1 FROM ${tbl} LIMIT 1`).get();
          tablesVerified.push(tbl);
        }
      }

      if (missingTables.length > 0) {
        const payload: ReadinessResponse = {
          ready: false,
          database: 'error',
          missing_tables: missingTables,
          timestamp,
        };
        res.status(503).json(payload);
        return;
      }

      const payload: ReadinessResponse = {
        ready: true,
        database: 'connected',
        tables_verified: tablesVerified,
        timestamp,
      };
      res.json(payload);
    } catch (err) {
      const payload: ReadinessResponse = {
        ready: false,
        database: 'error',
        missing_tables: [...REQUIRED_READINESS_TABLES],
        error: err instanceof Error ? err.message : 'Database readiness check failed.',
        timestamp,
      };
      res.status(503).json(payload);
    }
  });

  app.get('/api/metrics', (req, res) => {
    const formatParam =
      typeof req.query.format === 'string'
        ? req.query.format.trim().toLowerCase()
        : '';
    const acceptHeader = (req.headers.accept || '').toLowerCase();
    if (formatParam === 'json' || acceptHeader.includes('application/json')) {
      res.json(getMetricsJson());
      return;
    }
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(getMetricsText());
  });

  app.get('/api/enterprise/status', (_req, res) => {
    res.json(getEnterpriseStatus());
  });

  app.get('/api/enterprise/audit-logs', (req, res) => {
    const limit = Number(req.query.limit) || 50;
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : undefined;
    const logs = listEnterpriseAuditLogs(limit, facilityId);
    res.json({ count: logs.length, logs });
  });

  // Facilities & Agent Feed
  app.get('/api/facilities', (_req, res) => {
    res.json({ facilities: listFacilities() });
  });

  // Google Drive Backend Energy Intelligence APIs (Milestone 1)
  app.get('/api/energy/live', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const reading = getLiveReading(facilityId);
    if (!reading) {
      res.status(404).json({ error: 'No live telemetry reading found.' });
      return;
    }
    res.json({ live_reading: reading });
  });

  app.get('/api/energy/stream', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getRealTelemetryChartStream(facilityId));
  });

  app.get('/api/energy/portfolio-benchmark', (_req, res) => {
    res.json(getPortfolioBenchmark());
  });

  app.get('/api/energy/history', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const points = Number(req.query.points) || 192;
    res.json({ history: getTelemetryHistory(facilityId, points) });
  });

  app.get('/api/energy/previous-week', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getPreviousWeekComparison(facilityId));
  });

  app.get('/api/energy/kpis', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const windowDays = Number(req.query.window_days) || 7;
    res.json(getSummaryKpis(facilityId, windowDays));
  });

  app.get('/api/energy/distribution', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const windowDays = Number(req.query.window_days) || 7;
    res.json(getEnergyDistribution(facilityId, windowDays));
  });

  app.get(['/api/energy/anomalies', '/api/energy/alerts'], (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const { detected } = detectEnergyAnomalies(facilityId);
    const snapshot = getFacilityAgentSnapshot(facilityId);
    res.json({
      facility_id: facilityId,
      anomalies_count: detected.length,
      anomalies: detected.slice(-25).reverse(),
      alerts: snapshot.alerts,
    });
  });

  app.get('/api/energy/recommendations', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json({ recommendations: getEnergyRecommendations(facilityId) });
  });

  app.post('/api/energy/recommendations/:recId/status', (req, res) => {
    const { recId } = req.params;
    const rawStatus = String((req.body as { status?: string })?.status || 'APPLIED').toUpperCase();
    const status =
      rawStatus === 'DISMISSED'
        ? 'DISMISSED'
        : rawStatus === 'PENDING'
        ? 'PENDING'
        : 'APPLIED';
    const updated = updateRecommendationStatus(recId, status);
    if (!updated) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    res.json({ status: 'SUCCESS', rec_id: recId, new_status: status });
  });

  app.get('/api/energy/forecast', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const hours = Number(req.query.hours) || 24;
    res.json(forecastFutureDemand(facilityId, hours));
  });

  app.get('/api/energy/heatmap', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getEnergyHeatmap(facilityId));
  });

  app.post(['/api/energy/audit', '/api/energy/agent/audit'], (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof (req.body as { facilityId?: string; facility_id?: string })?.facilityId === 'string'
        ? (req.body as { facilityId: string }).facilityId
        : typeof (req.body as { facility_id?: string })?.facility_id === 'string'
        ? (req.body as { facility_id: string }).facility_id
        : 'FAC-001';
    res.json(runEnergyAudit(facilityId));
  });

  app.get(['/api/energy/benchmark', '/api/evaluation'], (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(runAnomalyBenchmark(facilityId));
  });

  app.post(['/api/energy/reseed', '/api/simulator/reseed'], (req, res) => {
    const body = (req.body || {}) as {
      facilityId?: string;
      facility_id?: string;
      days?: number;
    };
    const facilityId =
      body.facilityId ||
      body.facility_id ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'FAC-001');
    const days = Number(body.days || req.query.days) || 14;
    const recordsSeeded = seedEnergyDatabase(facilityId, days);
    const audit = runEnergyAudit(facilityId);
    const benchmark = runAnomalyBenchmark(facilityId);
    res.json({
      status: 'SUCCESS',
      facility_id: facilityId,
      records_seeded: recordsSeeded,
      audit,
      benchmark,
    });
  });

  const parseZonesParam = (raw: unknown): string[] => {
    if (Array.isArray(raw)) {
      return normalizeTelemetryZones(raw.slice(0, 20).map((item) => String(item ?? '')));
    }
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return normalizeTelemetryZones(raw.split(',').slice(0, 20));
    }
    return [];
  };

  const buildReportSlug = (
    reportType: string,
    facilityId: string,
    dateRange: string,
    zones?: string[]
  ): string => {
    const base = `${reportType.toLowerCase()}-${facilityId.toLowerCase()}-${dateRange.toLowerCase()}`;
    if (!zones || zones.length === 0) return base;
    const zoneSlug = zones
      .map((z) => z.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))
      .filter(Boolean)
      .slice(0, 3)
      .join('-');
    return zoneSlug ? `${base}-${zoneSlug}` : base;
  };

  app.get('/api/export/csv', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const zones = parseZonesParam(req.query.zones ?? req.query.zone);
    const dateRange =
      typeof req.query.dateRange === 'string' ? req.query.dateRange : undefined;
    const customStart =
      typeof req.query.customStart === 'string' ? req.query.customStart : undefined;
    const customEnd =
      typeof req.query.customEnd === 'string' ? req.query.customEnd : undefined;

    const csvData = exportTelemetryCsv(facilityId, {
      zones,
      dateRange,
      customStart,
      customEnd,
    });
    const zoneSuffix =
      zones.length > 0
        ? `_${zones
            .map((z) => z.toLowerCase().replace(/[^a-z0-9]+/g, '_'))
            .slice(0, 3)
            .join('-')}`
        : '';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="FacilityOps_Energy_${facilityId}${zoneSuffix}.csv"`
    );
    res.send(csvData);
  });

  // Predictive Maintenance & Asset Intelligence APIs (Milestone 2)
  app.get('/api/m2/kpis', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getMaintenanceKpis(facilityId));
  });

  app.get('/api/m2/fleet', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getFleetSummary(facilityId));
  });

  app.get('/api/m2/predictive-health', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    res.json(getPredictiveHealthForecast(facilityId));
  });

  app.get('/api/m2/pipeline', (_req, res) => {
    res.json(getPipelineMetrics());
  });

  app.get('/api/m2/assets', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const healthTier =
      typeof req.query.health_tier === 'string' && req.query.health_tier !== 'ALL'
        ? (req.query.health_tier as HealthTier)
        : undefined;
    const assets = listMaintenanceAssets(facilityId, healthTier);
    res.json({ facility_id: facilityId, count: assets.length, assets });
  });

  app.get('/api/m2/assets/:assetId', (req, res) => {
    const asset = getMaintenanceAsset(req.params.assetId);
    if (!asset) {
      res.status(404).json({ error: `Asset ${req.params.assetId} not found.` });
      return;
    }
    res.json({ asset });
  });

  app.patch('/api/m2/assets/:assetId', (req, res) => {
    const updated = updateMaintenanceAsset(req.params.assetId, req.body || {});
    if (!updated) {
      res.status(404).json({ error: `Asset ${req.params.assetId} not found.` });
      return;
    }
    res.json({ status: 'updated', asset: updated });
  });

  app.get('/api/m2/assets/:assetId/diagnostics', (req, res) => {
    const report = getAssetDiagnostics(req.params.assetId);
    if (!report) {
      res.status(404).json({ error: `Asset ${req.params.assetId} not found.` });
      return;
    }
    res.json(report);
  });

  app.get('/api/m2/assets/:assetId/history', (req, res) => {
    const asset = getMaintenanceAsset(req.params.assetId);
    if (!asset) {
      res.status(404).json({ error: `Asset ${req.params.assetId} not found.` });
      return;
    }
    const limit = Math.min(Number(req.query.limit) || 336, 1000);
    const readings = getSensorHistory(req.params.assetId, limit);
    res.json({ asset_id: asset.asset_id, count: readings.length, readings });
  });

  app.get('/api/m2/work-orders', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'FAC-001';
    const status =
      typeof req.query.status === 'string' && req.query.status !== 'ALL'
        ? (req.query.status as WorkOrderStatus)
        : undefined;
    const workOrders = listWorkOrders(facilityId, status);
    res.json({ facility_id: facilityId, count: workOrders.length, work_orders: workOrders });
  });

  app.get('/api/m2/work-orders/:workOrderNo', (req, res) => {
    const wo = getWorkOrder(req.params.workOrderNo);
    if (!wo) {
      res.status(404).json({ error: `Work order ${req.params.workOrderNo} not found.` });
      return;
    }
    res.json({ work_order: wo });
  });

  app.post('/api/m2/work-orders', (req, res) => {
    try {
      const body = (req.body || {}) as {
        asset_id?: string;
        issue_type?: string;
        severity?: WorkOrderSeverity;
        maintenance_date?: string;
        assigned_technician?: string;
        estimated_cost_inr?: number;
        downtime_avoided_hours?: number;
        predicted_failure_window?: string;
      };
      if (!body.asset_id || !body.issue_type?.trim() || !body.maintenance_date) {
        res.status(400).json({
          error: 'asset_id, issue_type, and maintenance_date are required.',
        });
        return;
      }
      const workOrder = createWorkOrder({
        asset_id: body.asset_id,
        issue_type: body.issue_type.trim(),
        severity: body.severity || 'HIGH',
        maintenance_date: body.maintenance_date,
        assigned_technician: body.assigned_technician,
        estimated_cost_inr:
          typeof body.estimated_cost_inr === 'number' ? body.estimated_cost_inr : undefined,
        downtime_avoided_hours:
          typeof body.downtime_avoided_hours === 'number'
            ? body.downtime_avoided_hours
            : undefined,
        predicted_failure_window: body.predicted_failure_window,
      });
      res.status(201).json({ status: 'created', work_order: workOrder });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to create work order.',
      });
    }
  });

  app.post('/api/m2/work-orders/dispatch', (req, res) => {
    const body = (req.body || {}) as {
      work_order_no?: string;
      new_status?: WorkOrderStatus;
      assigned_technician?: string;
    };
    if (!body.work_order_no || !body.new_status) {
      res.status(400).json({ error: 'work_order_no and new_status are required.' });
      return;
    }
    const updated = dispatchWorkOrder(
      body.work_order_no,
      body.new_status,
      body.assigned_technician
    );
    if (!updated) {
      res.status(404).json({ error: `Work order ${body.work_order_no} not found.` });
      return;
    }
    res.json({ status: 'dispatched', work_order: updated });
  });

  app.post('/api/m2/refresh-health', (req, res) => {
    const body = (req.body || {}) as { facility_id?: string; facilityId?: string };
    const facilityId =
      body.facility_id ||
      body.facilityId ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'FAC-001');
    const refreshed = refreshHealthScores(facilityId);
    res.json({
      status: 'refreshed',
      facility_id: facilityId,
      assets_evaluated: refreshed.length,
      assets: refreshed,
      kpis: getMaintenanceKpis(facilityId),
    });
  });

  app.post('/api/m2/simulate', (req, res) => {
    const body = (req.body || {}) as {
      facility_id?: string;
      facilityId?: string;
      days?: number;
    };
    const facilityId =
      body.facility_id ||
      body.facilityId ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'FAC-001');
    const days = Math.min(30, Math.max(1, Number(body.days || req.query.days) || 14));
    const simResult = simulateFacilityTelemetry(facilityId, days);
    const pipeline = retrainBaselineModel(facilityId);
    res.json({
      status: 'simulated',
      ...simResult,
      pipeline_metrics: pipeline,
    });
  });

  app.post('/api/m2/retrain', (req, res) => {
    const body = (req.body || {}) as { facility_id?: string; facilityId?: string };
    const facilityId =
      body.facility_id ||
      body.facilityId ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'FAC-001');
    const pipeline = retrainBaselineModel(facilityId);
    res.json({
      status: 'retrained',
      facility_id: facilityId,
      pipeline_metrics: pipeline,
    });
  });

  // Occupancy & Security Intelligence APIs (Milestone 3)
  app.get('/api/m3/overview', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'ALL';
    res.json(getOccupancySecurityOverview(facilityId));
  });

  app.get('/api/m3/benchmark', (req, res) => {
    const facilityId =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : 'ALL';
    res.json(getOccupancyForecastBenchmark(facilityId));
  });

  app.post('/api/m3/simulate', (req, res) => {
    const body = (req.body || {}) as { facility_id?: string; facilityId?: string };
    const facilityId =
      body.facility_id ||
      body.facilityId ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'ALL');
    const result = simulateOccupancySecurityTelemetry(facilityId);
    res.json({
      status: 'simulated',
      facility_id: facilityId,
      ...result,
    });
  });

  app.post('/api/m3/zones/optimize-crowded', (req, res) => {
    const body = (req.body || {}) as { facility_id?: string; facilityId?: string };
    const facilityId =
      body.facility_id ||
      body.facilityId ||
      (typeof req.query.facility_id === 'string' ? req.query.facility_id : 'ALL');
    const result = optimizeCrowdedZones(facilityId);
    res.json({
      status: 'optimized',
      facility_id: facilityId,
      ...result,
    });
  });

  app.post('/api/m3/zones/:zoneId/optimize', (req, res) => {
    const updated = optimizeZoneSpaceAndHvac(req.params.zoneId);
    if (!updated) {
      res.status(404).json({ error: `Zone ${req.params.zoneId} not found.` });
      return;
    }
    res.json({ status: 'optimized', zone: updated });
  });

  app.patch('/api/m3/security-events/:secId', (req, res) => {
    const secId = Number(req.params.secId);
    if (!Number.isInteger(secId) || secId <= 0) {
      res.status(400).json({ error: 'Valid security event ID is required.' });
      return;
    }
    const body = (req.body || {}) as {
      status?: SecurityIncidentStatus;
      assigned_officer?: string;
      investigation_notes?: string;
    };
    const validStatuses: SecurityIncidentStatus[] = [
      'Open',
      'Investigating',
      'Escalated',
      'Resolved',
    ];
    if (body.status && !validStatuses.includes(body.status)) {
      res.status(400).json({ error: 'Invalid security event status.' });
      return;
    }
    const updated = updateSecurityEventWorkflow(secId, body);
    if (!updated) {
      res.status(404).json({ error: `Security event ${secId} not found.` });
      return;
    }
    res.json({ status: 'updated', security_event: updated });
  });

  app.post('/api/m3/visitors', (req, res) => {
    const body = (req.body || {}) as {
      facility_id?: string;
      visitor_name?: string;
      company?: string;
      host_name?: string;
      assigned_zone?: string;
      expected_out_at?: string;
    };
    if (
      !body.facility_id ||
      !getFacility(body.facility_id) ||
      !body.visitor_name?.trim() ||
      !body.host_name?.trim() ||
      !body.assigned_zone?.trim()
    ) {
      res.status(400).json({
        error: 'Valid facility_id, visitor_name, host_name, and assigned_zone are required.',
      });
      return;
    }
    const visitor = createVisitorCheckIn({
      facility_id: body.facility_id,
      visitor_name: body.visitor_name,
      company: body.company || 'External Guest',
      host_name: body.host_name,
      assigned_zone: body.assigned_zone,
      expected_out_at: body.expected_out_at,
    });
    res.status(201).json({ status: 'checked_in', visitor });
  });

  app.patch('/api/m3/visitors/:visitorId', (req, res) => {
    const body = (req.body || {}) as { status?: VisitorStatus };
    const validStatuses: VisitorStatus[] = ['Active', 'Escorted', 'Flagged', 'Checked Out'];
    if (!body.status || !validStatuses.includes(body.status)) {
      res.status(400).json({ error: 'Valid visitor status is required.' });
      return;
    }
    const updated = updateVisitorStatus(req.params.visitorId, body.status);
    if (!updated) {
      res.status(404).json({ error: `Visitor ${req.params.visitorId} not found.` });
      return;
    }
    res.json({ status: 'updated', visitor: updated });
  });

  // Cost Optimization, Executive Analytics & Cross-Agent Orchestration APIs (Milestone 4)
  const getValidatedM4QueryScope = (
    req: Request,
    res: Response
  ): string | null => {
    const rawScope =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : undefined;
    if (!isValidM4FacilityScope(rawScope)) {
      res.status(400).json({
        error: `Invalid facility_id '${rawScope}'. Expected one of: ALL, FAC-001, FAC-002, FAC-003.`,
      });
      return null;
    }
    return normalizeM4FacilityScope(rawScope);
  };

  app.get('/api/m4/overview', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    res.json(getCostExecutiveOverview(scope));
  });

  app.get('/api/m4/analytics', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    res.json(getExecutiveAnalytics(scope));
  });

  app.get('/api/m4/recommendations', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    let statusFilter: 'Pending' | 'Executed' | undefined;
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const lower = req.query.status.trim().toLowerCase();
      if (lower === 'pending') statusFilter = 'Pending';
      else if (lower === 'executed') statusFilter = 'Executed';
      else if (lower !== 'all') {
        res.status(400).json({
          error: `Invalid recommendation status '${req.query.status}'. Expected Pending or Executed.`,
        });
        return;
      }
    }
    const recommendations = listCostRecommendations(scope, statusFilter);
    res.json({
      facility_id: scope,
      count: recommendations.length,
      recommendations,
    });
  });

  app.post('/api/m4/recommendations/:recId/execute', (req, res) => {
    const body = (req.body || {}) as {
      executed_by?: string;
      executedBy?: string;
    };
    const executedBy =
      typeof body.executed_by === 'string'
        ? body.executed_by
        : typeof body.executedBy === 'string'
        ? body.executedBy
        : undefined;
    const result = executeCostRecommendation(req.params.recId, executedBy);
    if (!result) {
      res.status(404).json({
        error: `Cost recommendation ${req.params.recId} not found.`,
      });
      return;
    }
    res.json(result);
  });

  app.get('/api/m4/vendors', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    const vendors = listVendorContracts(scope);
    const totalRetainerUsd = round2(
      vendors.reduce((s, v) => s + v.monthly_retainer_usd, 0)
    );
    const totalReclaimableUsd = round2(
      vendors.reduce((s, v) => s + v.reclaimable_usd, 0)
    );
    res.json({
      facility_id: scope,
      count: vendors.length,
      total_retainer_usd: totalRetainerUsd,
      total_reclaimable_usd: totalReclaimableUsd,
      vendors,
    });
  });

  app.post('/api/m4/vendors/:vendorId/optimize', (req, res) => {
    const body = (req.body || {}) as { action?: unknown };
    let action: VendorActionTag | undefined;
    if (body.action !== undefined) {
      if (
        typeof body.action !== 'string' ||
        !VALID_VENDOR_ACTIONS.includes(body.action as VendorActionTag)
      ) {
        res.status(400).json({
          error: `Invalid vendor action '${String(
            body.action
          )}'. Expected one of: ${VALID_VENDOR_ACTIONS.join(', ')}.`,
        });
        return;
      }
      action = body.action as VendorActionTag;
    }

    const result = optimizeVendorContract(req.params.vendorId, action);
    if (!result) {
      res.status(404).json({
        error: `Vendor contract ${req.params.vendorId} not found.`,
      });
      return;
    }
    res.json(result);
  });

  app.post('/api/m4/orchestrate', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        facility_id?: unknown;
        facilityId?: unknown;
        trigger_agent?: unknown;
        focus?: unknown;
      };
      const rawFac = body.facility_id ?? body.facilityId;
      if (
        rawFac !== undefined &&
        (typeof rawFac !== 'string' || !isValidM4FacilityScope(rawFac))
      ) {
        res.status(400).json({
          error: `Invalid facility_id '${String(
            rawFac
          )}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
        });
        return;
      }

      let triggerAgent: M4AgentCode | undefined;
      if (body.trigger_agent !== undefined) {
        if (
          typeof body.trigger_agent !== 'string' ||
          !VALID_AGENT_CODES.includes(body.trigger_agent as M4AgentCode)
        ) {
          res.status(400).json({
            error: `Invalid trigger_agent '${String(
              body.trigger_agent
            )}'. Expected M1, M2, M3, or M4.`,
          });
          return;
        }
        triggerAgent = body.trigger_agent as M4AgentCode;
      }

      const scope = normalizeM4FacilityScope(
        typeof rawFac === 'string' ? rawFac : undefined
      );
      const result = await runCrossAgentOrchestrationGraph({
        facility_id: scope,
        trigger_agent: triggerAgent,
        focus: typeof body.focus === 'string' ? body.focus : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to run cross-agent orchestration.',
      });
    }
  });

  app.get('/api/m4/orchestration-logs', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    const limit = Number(req.query.limit) || 20;
    const logs = listOrchestrationLogs(scope, limit);
    res.json({ facility_id: scope, count: logs.length, logs });
  });

  app.get('/api/m4/roi-report', (req, res) => {
    const scope = getValidatedM4QueryScope(req, res);
    if (!scope) return;
    res.json(getRoiReport(scope));
  });

  app.post('/api/m4/analyze', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        question?: unknown;
        facility_id?: unknown;
        facilityId?: unknown;
        answerMode?: unknown;
        history?: { role: 'user' | 'assistant'; content: string }[];
      };

      if (typeof body.question !== 'string' || !body.question.trim()) {
        res.status(400).json({
          error: 'A non-empty diagnostic question string is required.',
        });
        return;
      }

      const rawFac = body.facility_id ?? body.facilityId;
      if (
        rawFac !== undefined &&
        (typeof rawFac !== 'string' || !isValidM4FacilityScope(rawFac))
      ) {
        res.status(400).json({
          error: `Invalid facility_id '${String(
            rawFac
          )}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
        });
        return;
      }

      const scope = normalizeM4FacilityScope(
        typeof rawFac === 'string' ? rawFac : undefined
      );
      const result = await runCostOptimizationGraph({
        question: body.question.trim(),
        facility_id: scope,
        history: Array.isArray(body.history) ? body.history : [],
        answerMode: body.answerMode as import('./src/types/facility').AiAnswerMode | undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to execute cost optimization analysis.',
      });
    }
  });

  app.get('/api/operations/feed', (req, res) => {
    const facilityId =
      typeof req.query.facilityId === 'string' && req.query.facilityId
        ? req.query.facilityId
        : 'FAC-001';
    const snapshot = getFacilityAgentSnapshot(facilityId);
    res.json({
      facility: snapshot.facility,
      maintenance: snapshot.maintenance,
      security: snapshot.security,
      alerts: snapshot.alerts,
      occupancy: snapshot.occupancy,
      cost: snapshot.cost,
    });
  });

  // Department Heads Directory CRUD
  app.get('/api/department-heads', (req, res) => {
    const facilityId =
      typeof req.query.facilityId === 'string' && req.query.facilityId !== 'ALL'
        ? req.query.facilityId
        : undefined;
    res.json({ heads: listDepartmentHeads(facilityId) });
  });

  app.post('/api/department-heads', (req, res) => {
    const {
      facility_id,
      department_type,
      head_name,
      email_address,
      role_title,
      notify_on_critical_alerts,
      auto_send_scheduled_reports,
    } = req.body as Record<string, unknown>;

    if (typeof facility_id !== 'string' || !getFacility(facility_id)) {
      res.status(400).json({ error: 'Valid facility_id is required.' });
      return;
    }
    if (
      typeof department_type !== 'string' ||
      !VALID_DEPARTMENT_TYPES.includes(department_type as DepartmentType)
    ) {
      res.status(400).json({ error: 'Invalid department_type.' });
      return;
    }
    if (typeof head_name !== 'string' || !head_name.trim()) {
      res.status(400).json({ error: 'head_name is required.' });
      return;
    }
    if (typeof email_address !== 'string' || !EMAIL_REGEX.test(email_address.trim())) {
      res.status(400).json({ error: 'A valid email_address is required.' });
      return;
    }
    if (typeof role_title !== 'string' || !role_title.trim()) {
      res.status(400).json({ error: 'role_title is required.' });
      return;
    }

    const created = createDepartmentHead({
      facility_id,
      department_type: department_type as DepartmentType,
      head_name,
      email_address,
      role_title,
      notify_on_critical_alerts: Boolean(notify_on_critical_alerts ?? true),
      auto_send_scheduled_reports: Boolean(auto_send_scheduled_reports ?? true),
    });

    res.status(201).json({ head: created });
  });

  app.patch('/api/department-heads/:headId', (req, res) => {
    const headId = Number(req.params.headId);
    if (!Number.isInteger(headId)) {
      res.status(400).json({ error: 'Invalid headId.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    if (
      typeof body.email_address === 'string' &&
      !EMAIL_REGEX.test(body.email_address.trim())
    ) {
      res.status(400).json({ error: 'Invalid email_address format.' });
      return;
    }
    if (
      typeof body.department_type === 'string' &&
      !VALID_DEPARTMENT_TYPES.includes(body.department_type as DepartmentType)
    ) {
      res.status(400).json({ error: 'Invalid department_type.' });
      return;
    }

    const updated = updateDepartmentHead(headId, {
      facility_id: typeof body.facility_id === 'string' ? body.facility_id : undefined,
      department_type:
        typeof body.department_type === 'string'
          ? (body.department_type as DepartmentType)
          : undefined,
      head_name: typeof body.head_name === 'string' ? body.head_name : undefined,
      email_address: typeof body.email_address === 'string' ? body.email_address : undefined,
      role_title: typeof body.role_title === 'string' ? body.role_title : undefined,
      notify_on_critical_alerts:
        typeof body.notify_on_critical_alerts === 'boolean'
          ? body.notify_on_critical_alerts
          : undefined,
      auto_send_scheduled_reports:
        typeof body.auto_send_scheduled_reports === 'boolean'
          ? body.auto_send_scheduled_reports
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ error: 'Department Head not found.' });
      return;
    }

    res.json({ head: updated });
  });

  app.delete('/api/department-heads/:headId', (req, res) => {
    const headId = Number(req.params.headId);
    if (!Number.isInteger(headId)) {
      res.status(400).json({ error: 'Invalid headId.' });
      return;
    }
    const deleted = deleteDepartmentHead(headId);
    if (!deleted) {
      res.status(404).json({ error: 'Department Head not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/department-heads/:headId/test-email', async (req, res) => {
    try {
      const headId = Number(req.params.headId);
      if (!Number.isInteger(headId)) {
        res.status(400).json({ error: 'Invalid headId.' });
        return;
      }
      const { recipientHeadIds, subject, summaryText } = (req.body || {}) as {
        recipientHeadIds?: number[];
        subject?: string;
        summaryText?: string;
      };
      const result = await sendTestEmailToHead(headId, {
        recipientHeadIds,
        subject,
        summaryText,
      });
      res.json({
        log: result.primaryLog,
        logs: result.logs,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        senderEmail: result.senderEmail,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to dispatch test email.',
      });
    }
  });

  // Multi-Format Report & Facility Intelligence Document Generator
  app.post('/api/reports/preview', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        reportType?: ReportType;
        report_type?: ReportType;
        facilityId?: string;
        facility_id?: string;
        dateRange?: DateRangePreset;
        date_range?: DateRangePreset;
        customStart?: string;
        customEnd?: string;
        zones?: string[];
        liveOverrides?: {
          anomalyResolved?: boolean;
          hvacSetpoint?: number;
          electricityKwh?: number;
          peakKw?: number;
        };
      };

      const reportType = (body.reportType ||
        body.report_type ||
        'ENERGY_SUSTAINABILITY') as ReportType;
      if (
        typeof reportType !== 'string' ||
        !VALID_REPORT_TYPES.includes(reportType)
      ) {
        res.status(400).json({
          error: `Unsupported reportType '${String(
            reportType
          )}'. Expected one of: ${VALID_REPORT_TYPES.join(', ')}.`,
        });
        return;
      }

      const rawFac = body.facilityId ?? body.facility_id;
      if (
        rawFac !== undefined &&
        (typeof rawFac !== 'string' || !isValidM4FacilityScope(rawFac))
      ) {
        res.status(400).json({
          error: `Invalid facilityId '${String(
            rawFac
          )}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
        });
        return;
      }
      const resolvedFacilityId =
        typeof rawFac === 'string' && rawFac.trim()
          ? normalizeM4FacilityScope(rawFac)
          : 'FAC-001';

      const parsedZones = parseZonesParam(body.zones);
      const report = await compileReportDataWithAi({
        reportType,
        facilityId: resolvedFacilityId,
        dateRange: body.dateRange || body.date_range || '24H',
        customStart: body.customStart,
        customEnd: body.customEnd,
        zones: parsedZones,
        liveOverrides: body.liveOverrides,
      });

      res.json({ report });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to compile report preview.',
      });
    }
  });

  app.post('/api/reports/download', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        reportType?: ReportType;
        report_type?: ReportType;
        facilityId?: string;
        facility_id?: string;
        dateRange?: DateRangePreset;
        date_range?: DateRangePreset;
        customStart?: string;
        customEnd?: string;
        zones?: string[];
        format?: ReportDocumentFormat;
        liveOverrides?: {
          anomalyResolved?: boolean;
          hvacSetpoint?: number;
          electricityKwh?: number;
          peakKw?: number;
        };
      };

      const reportType = (body.reportType ||
        body.report_type ||
        'ENERGY_SUSTAINABILITY') as ReportType;
      if (
        typeof reportType !== 'string' ||
        !VALID_REPORT_TYPES.includes(reportType)
      ) {
        res.status(400).json({
          error: `Unsupported reportType '${String(
            reportType
          )}'. Expected one of: ${VALID_REPORT_TYPES.join(', ')}.`,
        });
        return;
      }

      const rawFac = body.facilityId ?? body.facility_id;
      if (
        rawFac !== undefined &&
        (typeof rawFac !== 'string' || !isValidM4FacilityScope(rawFac))
      ) {
        res.status(400).json({
          error: `Invalid facilityId '${String(
            rawFac
          )}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
        });
        return;
      }
      const resolvedFacilityId =
        typeof rawFac === 'string' && rawFac.trim()
          ? normalizeM4FacilityScope(rawFac)
          : 'FAC-001';

      const docFormat = (body.format || 'pdf') as ReportDocumentFormat;
      if (!VALID_REPORT_FORMATS.includes(docFormat)) {
        res.status(400).json({
          error: `Unsupported report format '${String(
            docFormat
          )}'. Expected pdf, docx, md, csv, or json.`,
        });
        return;
      }

      const parsedZones = parseZonesParam(body.zones);
      const report = await compileReportDataWithAi({
        reportType,
        facilityId: resolvedFacilityId,
        dateRange: body.dateRange || body.date_range || '24H',
        customStart: body.customStart,
        customEnd: body.customEnd,
        zones: parsedZones,
        liveOverrides: body.liveOverrides,
      });

      saveReportHistory({ report, format: docFormat });

      const slug = buildReportSlug(
        report.reportType,
        report.facilityId,
        report.dateRange,
        report.selectedZones
      );

      if (docFormat === 'json') {
        const jsonText = generateJsonReport(report);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.json"`
        );
        res.send(jsonText);
        return;
      }

      if (docFormat === 'csv') {
        const csv = generateCsvText(report, {
          zones: parsedZones,
          customStart: body.customStart,
          customEnd: body.customEnd,
        });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.csv"`
        );
        res.send(csv);
        return;
      }

      if (docFormat === 'docx') {
        const buffer = await generateDocxBuffer(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.docx"`
        );
        res.send(buffer);
        return;
      }

      if (docFormat === 'md') {
        const md = generateMarkdownText(report);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.md"`
        );
        res.send(md);
        return;
      }

      const pdfBuffer = await generatePdfBuffer(report);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${slug}.pdf"`
      );
      res.send(pdfBuffer);
    } catch (err) {
      console.error('[Report Download Error]', err);
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to generate report document.',
      });
    }
  });

  app.post('/api/reports/facility-intelligence', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        facility_id?: string;
        facilityId?: string;
        date_range?: DateRangePreset;
        dateRange?: DateRangePreset;
        format?: ReportDocumentFormat;
        zones?: string[];
        customStart?: string;
        customEnd?: string;
      };

      const rawFac = body.facility_id ?? body.facilityId;
      if (rawFac !== undefined && !isValidM4FacilityScope(rawFac)) {
        res.status(400).json({
          error: `Invalid facility_id '${rawFac}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
        });
        return;
      }
      const scope = normalizeM4FacilityScope(rawFac);
      const docFormat = (body.format || 'json') as ReportDocumentFormat;
      if (!VALID_REPORT_FORMATS.includes(docFormat)) {
        res.status(400).json({
          error: `Unsupported report format '${String(
            docFormat
          )}'. Expected json, pdf, docx, md, or csv.`,
        });
        return;
      }

      const parsedZones = parseZonesParam(body.zones);
      const dateRange = body.dateRange || body.date_range || '7D';

      const report = await compileReportDataWithAi({
        reportType: 'FACILITY_INTELLIGENCE',
        facilityId: scope,
        dateRange,
        customStart: body.customStart,
        customEnd: body.customEnd,
        zones: parsedZones,
      });

      const saved = saveReportHistory({ report, format: docFormat });
      const slug = buildReportSlug(
        report.reportType,
        report.facilityId,
        report.dateRange,
        report.selectedZones
      );

      if (docFormat === 'json') {
        res.json({
          status: 'generated',
          report_id: saved.report_id,
          format: 'json',
          report,
        });
        return;
      }

      if (docFormat === 'csv') {
        const csv = generateCsvText(report, {
          zones: parsedZones,
          customStart: body.customStart,
          customEnd: body.customEnd,
        });
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.csv"`
        );
        res.send(csv);
        return;
      }

      if (docFormat === 'docx') {
        const buffer = await generateDocxBuffer(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.docx"`
        );
        res.send(buffer);
        return;
      }

      if (docFormat === 'md') {
        const md = generateMarkdownText(report);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${slug}.md"`
        );
        res.send(md);
        return;
      }

      const pdfBuffer = await generatePdfBuffer(report);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${slug}.pdf"`
      );
      res.send(pdfBuffer);
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to generate Facility Intelligence report.',
      });
    }
  });

  app.get('/api/reports/history', (req, res) => {
    const rawFac =
      typeof req.query.facility_id === 'string'
        ? req.query.facility_id
        : typeof req.query.facilityId === 'string'
        ? req.query.facilityId
        : undefined;
    if (rawFac !== undefined && !isValidM4FacilityScope(rawFac)) {
      res.status(400).json({
        error: `Invalid facility_id '${rawFac}'. Expected ALL, FAC-001, FAC-002, or FAC-003.`,
      });
      return;
    }
    const scope = rawFac ? normalizeM4FacilityScope(rawFac) : undefined;
    const limit = Number(req.query.limit) || 20;
    const reports = listReportHistory(scope, limit);
    res.json({ count: reports.length, reports });
  });

  app.post('/api/reports/email', async (req, res) => {
    try {
      const {
        reportType,
        facilityId,
        dateRange,
        customStart,
        customEnd,
        zones,
        format,
        explicitHeadId,
        recipientHeadIds,
        customSubject,
        customSummary,
        liveOverrides,
      } = req.body as {
        reportType?: ReportType;
        facilityId?: string;
        dateRange?: DateRangePreset;
        customStart?: string;
        customEnd?: string;
        zones?: string[];
        format?: ReportDocumentFormat;
        explicitHeadId?: number;
        recipientHeadIds?: number[];
        customSubject?: string;
        customSummary?: string;
        liveOverrides?: {
          anomalyResolved?: boolean;
          hvacSetpoint?: number;
          electricityKwh?: number;
          peakKw?: number;
        };
      };

      const resolvedType: ReportType = reportType || 'ENERGY_SUSTAINABILITY';
      const resolvedFacId = facilityId || 'FAC-001';
      const parsedZones = parseZonesParam(zones);
      const report = await compileReportDataWithAi({
        reportType: resolvedType,
        facilityId: resolvedFacId,
        dateRange: dateRange || '24H',
        customStart,
        customEnd,
        zones: parsedZones,
        liveOverrides,
      });

      const docFormat: ReportDocumentFormat = format || 'pdf';
      const slug = buildReportSlug(
        report.reportType,
        report.facilityId,
        report.dateRange,
        report.selectedZones
      );

      let attachment: { filename: string; content: Buffer; contentType: string };
      if (docFormat === 'json') {
        attachment = {
          filename: `${slug}.json`,
          content: Buffer.from(generateJsonReport(report), 'utf-8'),
          contentType: 'application/json',
        };
      } else if (docFormat === 'csv') {
        attachment = {
          filename: `${slug}.csv`,
          content: Buffer.from(
            generateCsvText(report, {
              zones: parsedZones,
              customStart,
              customEnd,
            }),
            'utf-8'
          ),
          contentType: 'text/csv',
        };
      } else if (docFormat === 'docx') {
        attachment = {
          filename: `${slug}.docx`,
          content: await generateDocxBuffer(report),
          contentType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        };
      } else if (docFormat === 'md') {
        attachment = {
          filename: `${slug}.md`,
          content: Buffer.from(generateMarkdownText(report), 'utf-8'),
          contentType: 'text/markdown',
        };
      } else {
        attachment = {
          filename: `${slug}.pdf`,
          content: await generatePdfBuffer(report),
          contentType: 'application/pdf',
        };
      }

      const routingFacilityId = resolvedFacId.toUpperCase() === 'ALL' ? 'FAC-001' : resolvedFacId;
      const targetDepartment = getDepartmentForReportType(resolvedType);
      const result = await dispatchNotificationBatch({
        facilityId: routingFacilityId,
        departmentType: targetDepartment,
        payloadType: 'REPORT',
        subject:
          customSubject?.trim() ||
          `${report.title} — ${report.facilityName} (${report.periodLabel})`,
        summaryText: customSummary?.trim() || report.executiveSummary,
        severity: 'INFO',
        kpis: report.kpis.map((k) => ({ label: k.label, value: k.value })),
        recommendations: report.recommendations,
        explicitHeadId,
        recipientHeadIds,
        attachment,
        bypassOptIn: Boolean(
          explicitHeadId || (recipientHeadIds && recipientHeadIds.length > 0)
        ),
      });

      res.json({
        log: result.primaryLog,
        logs: result.logs,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        senderEmail: result.senderEmail,
        report,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to email facility report.',
      });
    }
  });

  app.get('/api/notifications/smtp-status', (_req, res) => {
    res.json(getSmtpStatus());
  });

  app.post('/api/notifications/verify-smtp', async (_req, res) => {
    try {
      const info = await verifySmtpConnection();
      res.json(info);
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'SMTP verification failed.',
      });
    }
  });

  // Alert & Maintenance Automated Dispatch + Audit Logs
  app.post('/api/notifications/dispatch', async (req, res) => {
    try {
      const {
        facilityId,
        departmentType,
        payloadType,
        subject,
        summaryText,
        severity,
        kpis,
        recommendations,
        maintenanceDetails,
        explicitHeadId,
        recipientHeadIds,
      } = req.body as {
        facilityId?: string;
        departmentType?: DepartmentType;
        payloadType?: PayloadType;
        subject?: string;
        summaryText?: string;
        severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
        kpis?: { label: string; value: string }[];
        recommendations?: string[];
        maintenanceDetails?: MaintenanceDetailPayload;
        explicitHeadId?: number;
        recipientHeadIds?: number[];
      };

      if (!departmentType || !VALID_DEPARTMENT_TYPES.includes(departmentType)) {
        res.status(400).json({ error: 'Valid departmentType is required.' });
        return;
      }

      const result = await dispatchNotificationBatch({
        facilityId: facilityId || 'FAC-001',
        departmentType,
        payloadType: payloadType || 'ALERT',
        subject: subject || `FacilityOps ${departmentType} Alert`,
        summaryText: summaryText || 'Automated facility alert requires review.',
        severity: severity || 'HIGH',
        kpis,
        recommendations,
        maintenanceDetails,
        explicitHeadId,
        recipientHeadIds,
        bypassOptIn: Boolean(explicitHeadId || (recipientHeadIds && recipientHeadIds.length > 0)),
      });

      res.json({
        log: result.primaryLog,
        logs: result.logs,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        senderEmail: result.senderEmail,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to dispatch notification email.',
      });
    }
  });

  app.get('/api/notifications/logs', (req, res) => {
    const limit = Number(req.query.limit) || 30;
    res.json({ logs: listNotificationLogs(limit) });
  });

  // Existing LangGraph AI Facility Analyst Endpoint
  app.post('/api/agent/analyze', async (req, res) => {
    try {
      const { question, history, snapshot, answerMode } = req.body as {
        question?: string;
        history?: { role: 'user' | 'assistant'; content: string }[];
        snapshot?: TelemetrySnapshotPayload;
        answerMode?: TelemetrySnapshotPayload['answerMode'];
      };

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'A diagnostic question is required.' });
        return;
      }

      if (!snapshot || !Array.isArray(snapshot.sites)) {
        res.status(400).json({ error: 'Live facility telemetry snapshot is required.' });
        return;
      }

      const result = await runFacilityAnalystGraph({
        question: question.trim(),
        history: Array.isArray(history) ? history : [],
        snapshot,
        answerMode,
      });

      res.json(result);
    } catch (err) {
      let message =
        err instanceof Error ? err.message : 'Failed to execute LangGraph facility analysis.';
      if (message.startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as { error?: { message?: string } };
          if (parsed?.error?.message) {
            message = parsed.error.message;
          }
        } catch {
          // keep original message
        }
      }
      console.error('[LangGraph Analyze Error]', err);
      res.status(500).json({ error: message });
    }
  });

  // JSON 404 for unknown /api/* routes (never HTML catch-all)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));
  const isDevLifecycle =
    process.env.NODE_ENV === 'development' ||
    process.env.npm_lifecycle_event === 'dev' ||
    process.execArgv.some((arg) => arg.includes('tsx'));
  const isProd =
    process.env.NODE_ENV === 'production' || (!isDevLifecycle && hasDistBuild);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`FacilityOps server listening on http://0.0.0.0:${port}`);
  });

  const gracefulShutdown = (signal: string) => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        event: 'shutdown_initiated',
        signal,
      })
    );
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
    setTimeout(() => {
      closeDatabase();
      process.exit(0);
    }, 5000).unref();
  };

  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
