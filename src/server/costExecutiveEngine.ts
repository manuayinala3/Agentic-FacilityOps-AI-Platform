import crypto from 'crypto';
import { db } from './db.ts';
import {
  detectEnergyAnomalies,
  getEnergyRecommendations,
  getPortfolioBenchmark,
  getSummaryKpis,
} from './energyEngine.ts';
import {
  getMaintenanceKpis,
  getPredictiveHealthForecast,
  listWorkOrders,
} from './maintenanceEngine.ts';
import { getOccupancySecurityOverview } from './occupancySecurityEngine.ts';
import type {
  M4AgentCode,
  M4BudgetAlert,
  M4BudgetComplianceStatus,
  M4BuildingBenchmarkRow,
  M4CostExecuteResponse,
  M4CostRecommendation,
  M4CrossAgentCorrelation,
  M4CrossAgentMatrixRow,
  M4DomainScores,
  M4ExecutiveAnalyticsResponse,
  M4OpexForecastPoint,
  M4OpexLedgerRow,
  M4OpexSummary,
  M4OrchestrationEvent,
  M4OverviewResponse,
  M4RecommendationStatus,
  M4ResourceAllocationItem,
  M4RoiBuildingBreakdown,
  M4RoiCategoryBreakdown,
  M4RoiReportResponse,
  M4RoiVendorBreakdown,
  M4VendorContract,
  M4VendorOptimizeResponse,
  VendorActionTag,
} from './m4Types.ts';

const VALID_SINGLE_FACILITIES = ['FAC-001', 'FAC-002', 'FAC-003'] as const;
const VALID_M4_SCOPES = new Set<string>(['ALL', ...VALID_SINGLE_FACILITIES]);
const VALID_VENDOR_ACTIONS: readonly VendorActionTag[] = [
  'Consolidate',
  'Renegotiate',
  'Optimal',
  'Monitor',
];
const VALID_AGENT_CODES: readonly M4AgentCode[] = ['M1', 'M2', 'M3', 'M4'];

const FACILITY_NAMES: Record<string, string> = {
  'FAC-001': 'Building A — Main Office',
  'FAC-002': 'Building B — North Annex',
  'FAC-003': 'Building C — East Lab',
};

const SOURCE_AGENT_TO_CATEGORY: Record<M4AgentCode, string> = {
  M1: 'Energy & Utilities',
  M2: 'Preventive Maintenance',
  M3: 'Security & Access',
  M4: 'Vendor Retainers',
};

const FACILITY_SHORT_NAMES: Record<string, string> = {
  ALL: 'All Buildings',
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

function friendlyBuilding(id: string): string {
  return FACILITY_SHORT_NAMES[id] || id;
}

const SOURCE_AGENT_ROI_LABEL: Record<M4AgentCode, string> = {
  M1: 'Energy Intelligence & Monitoring',
  M2: 'Predictive Maintenance System',
  M3: 'Occupancy & Security Intelligence',
  M4: 'Cost Optimization & Enterprise Deployment',
};

export function isValidM4FacilityScope(facilityId?: string): boolean {
  if (facilityId === undefined || facilityId === null) {
    return true;
  }
  const trimmed = String(facilityId).trim();
  if (!trimmed) {
    return true;
  }
  return VALID_M4_SCOPES.has(trimmed.toUpperCase());
}

export function normalizeM4FacilityScope(facilityId?: string): string {
  if (facilityId === undefined || facilityId === null) {
    return 'ALL';
  }
  const trimmed = String(facilityId).trim();
  if (!trimmed) {
    return 'ALL';
  }
  const upper = trimmed.toUpperCase();
  if (!VALID_M4_SCOPES.has(upper)) {
    throw new Error(
      `Invalid facility_id '${facilityId}'. Expected one of: ALL, FAC-001, FAC-002, FAC-003.`
    );
  }
  return upper;
}

function getScopedFacilityIds(scope: string): string[] {
  return scope === 'ALL' ? [...VALID_SINGLE_FACILITIES] : [scope];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function tableExists(tableName: string): boolean {
  const row = db
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(tableName);
  return Boolean(row);
}

export function initCostExecutiveTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS COST_REPORTS (
      cost_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      monthly_savings_usd REAL NOT NULL,
      cost_reduction_pct REAL NOT NULL,
      peak_tariff_avoided_usd REAL NOT NULL,
      cross_agent_roi_pct REAL NOT NULL,
      ai_optimization_summary TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS M4_COST_RECOMMENDATIONS (
      rec_id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      source_agent TEXT NOT NULL CHECK (source_agent IN ('M1', 'M2', 'M3', 'M4')),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      target_asset_or_zone TEXT NOT NULL,
      monthly_savings_usd REAL NOT NULL,
      annual_savings_usd REAL NOT NULL,
      effort TEXT NOT NULL CHECK (effort IN ('Low', 'Medium', 'High')),
      payback_months REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Executed')),
      executed_at TEXT DEFAULT NULL
    );

    CREATE TABLE IF NOT EXISTS M4_OPEX_LEDGER (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      category TEXT NOT NULL,
      monthly_budget_usd REAL NOT NULL,
      actual_spend_usd REAL NOT NULL,
      projected_eom_usd REAL NOT NULL,
      ai_savings_usd REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS M4_ORCHESTRATION_LOG (
      event_id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      playbook_name TEXT NOT NULL,
      trigger_agent TEXT NOT NULL CHECK (trigger_agent IN ('M1', 'M2', 'M3', 'M4')),
      collaborating_agents TEXT NOT NULL,
      action_summary TEXT NOT NULL,
      savings_realized_usd REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'Completed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS M4_VENDOR_CONTRACTS (
      vendor_id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      vendor_name TEXT NOT NULL,
      service_domain TEXT NOT NULL,
      monthly_retainer_usd REAL NOT NULL,
      utilization_pct REAL NOT NULL,
      sla_score_pct REAL NOT NULL,
      reclaimable_usd REAL NOT NULL,
      action_tag TEXT NOT NULL CHECK (action_tag IN ('Consolidate', 'Renegotiate', 'Optimal', 'Monitor'))
    );

    CREATE TABLE IF NOT EXISTS M4_ENTERPRISE_AUDIT_LOGS (
      audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      facility_id TEXT DEFAULT NULL,
      action TEXT NOT NULL,
      details TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS M4_REPORT_HISTORY (
      report_id TEXT PRIMARY KEY,
      report_type TEXT NOT NULL,
      facility_id TEXT NOT NULL,
      date_range TEXT NOT NULL,
      format TEXT NOT NULL,
      title TEXT NOT NULL,
      executive_summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const now = new Date();
  const nowIso = now.toISOString();

  // Seed COST_REPORTS only if empty and FACILITIES rows exist for FK integrity
  const costReportCount = (
    db.prepare('SELECT COUNT(*) as c FROM COST_REPORTS').get() as { c: number }
  ).c;
  if (costReportCount === 0 && tableExists('FACILITIES')) {
    const existingFacs = new Set(
      (db.prepare('SELECT facility_id FROM FACILITIES').all() as Array<{ facility_id: string }>).map(
        (r) => r.facility_id
      )
    );
    const insCost = db.prepare(`
      INSERT INTO COST_REPORTS
      (facility_id, monthly_savings_usd, cost_reduction_pct, peak_tariff_avoided_usd, cross_agent_roi_pct, ai_optimization_summary)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const costSeeds: Array<[string, number, number, number, number, string]> = [
      [
        'FAC-001',
        4704.0,
        12.4,
        1890.0,
        340.0,
        'Cooling rooms early, running Chiller #2 12% lighter during peak hours, and auto-dimming lights saved ₹4,704/mo on bills.',
      ],
      [
        'FAC-002',
        2910.0,
        14.1,
        1120.0,
        295.0,
        'Smart chiller scheduling and fan speed tuning cut peak electricity costs by 14.1%.',
      ],
      [
        'FAC-003',
        2350.0,
        13.2,
        890.0,
        280.0,
        'Turning down lab fans after hours and dimming lights when sunny cut lab utility bills by 13.2%.',
      ],
    ];
    for (const row of costSeeds) {
      if (existingFacs.has(row[0])) {
        insCost.run(...row);
      }
    }
  }

  // Seed M4_COST_RECOMMENDATIONS only if empty
  const recCount = (
    db.prepare('SELECT COUNT(*) as c FROM M4_COST_RECOMMENDATIONS').get() as { c: number }
  ).c;
  if (recCount === 0) {
    const insRec = db.prepare(`
      INSERT INTO M4_COST_RECOMMENDATIONS
      (rec_id, facility_id, source_agent, title, description, target_asset_or_zone, monthly_savings_usd, annual_savings_usd, effort, payback_months, status, executed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const recSeeds: Array<
      [string, string, M4AgentCode, string, string, string, number, number, string, number, string, string | null]
    > = [
      [
        'COST-REC-01',
        'FAC-001',
        'M1',
        'Run Chiller #2 Lighter During Peak Hours (2 PM–5 PM)',
        'Cool Zone B slightly before 1:30 PM when power is cheaper, then run Chiller #2 15% lighter during expensive afternoon hours.',
        'Cooling Plant · Chiller #2',
        1840,
        22080,
        'Low',
        0.5,
        'Pending',
        null,
      ],
      [
        'COST-REC-02',
        'FAC-001',
        'M2',
        'Replace Worn Fan Bearing Early to Avoid Breakdown',
        'Swap the Chiller #2 motor bearing during a planned weekend check (₹850) instead of paying for a sudden weekday breakdown (₹6,400).',
        'Chiller #2 Fan Motor',
        1420,
        17040,
        'Low',
        0.2,
        'Pending',
        null,
      ],
      [
        'COST-REC-03',
        'FAC-002',
        'M3',
        'Turn Down Cooling on Quiet Building B Floors',
        'Badge counts show Building B Floor 2 is only 24% full on Fridays. Lowering AC and airflow there stops wasted cooling.',
        'Building B · Floor 2',
        1180,
        14160,
        'Low',
        0.3,
        'Pending',
        null,
      ],
      [
        'COST-REC-04',
        'FAC-002',
        'M4',
        'Combine ClearAir & EcoClean Vendor Contracts',
        'Usage checks show only 48%–54% of these fixed contracts are used. Switching to pay-as-needed plans cuts wasted monthly fees.',
        'Vendor Contracts · Building B & C',
        2080,
        24960,
        'Medium',
        1.5,
        'Pending',
        null,
      ],
      [
        'COST-REC-05',
        'FAC-003',
        'M1',
        'Auto Daylight Dimming & After-Hours Lab Shutoff',
        'Link room empty checks with light switches to turn off unused lights and vents in East Lab overnight.',
        'Building C · Floor 1 & 2',
        960,
        11520,
        'Low',
        0.4,
        'Executed',
        nowIso,
      ],
    ];
    const txRec = db.transaction(() => {
      for (const r of recSeeds) {
        insRec.run(...r);
      }
    });
    txRec();
  }

  // Seed M4_OPEX_LEDGER only if empty
  const opexCount = (
    db.prepare('SELECT COUNT(*) as c FROM M4_OPEX_LEDGER').get() as { c: number }
  ).c;
  if (opexCount === 0) {
    const insOpex = db.prepare(`
      INSERT INTO M4_OPEX_LEDGER
      (facility_id, category, monthly_budget_usd, actual_spend_usd, projected_eom_usd, ai_savings_usd)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const opexSeeds: Array<[string, string, number, number, number, number]> = [
      ['FAC-001', 'Energy & Utilities', 24000, 18900, 19400, 4600],
      ['FAC-001', 'Preventive Maintenance', 9500, 7800, 8100, 1400],
      ['FAC-001', 'Emergency Repairs', 6500, 2100, 2400, 4100],
      ['FAC-001', 'Security & Access', 5800, 4950, 5100, 700],
      ['FAC-001', 'Vendor Retainers', 11200, 9600, 9800, 1400],
      ['FAC-002', 'Energy & Utilities', 16500, 13100, 13600, 2900],
      ['FAC-002', 'Preventive Maintenance', 6200, 5200, 5400, 800],
      ['FAC-002', 'Emergency Repairs', 4200, 1400, 1600, 2600],
      ['FAC-002', 'Security & Access', 4100, 3600, 3750, 350],
      ['FAC-002', 'Vendor Retainers', 7800, 6900, 7050, 750],
      ['FAC-003', 'Energy & Utilities', 14200, 11400, 11850, 2350],
      ['FAC-003', 'Preventive Maintenance', 5800, 4900, 5050, 750],
      ['FAC-003', 'Emergency Repairs', 3800, 1150, 1300, 2500],
      ['FAC-003', 'Security & Access', 3900, 3450, 3550, 350],
      ['FAC-003', 'Vendor Retainers', 6800, 5700, 5850, 950],
    ];
    const txOpex = db.transaction(() => {
      for (const o of opexSeeds) {
        insOpex.run(...o);
      }
    });
    txOpex();
  }

  // Seed M4_ORCHESTRATION_LOG only if empty
  const orchCount = (
    db.prepare('SELECT COUNT(*) as c FROM M4_ORCHESTRATION_LOG').get() as { c: number }
  ).c;
  if (orchCount === 0) {
    const insOrch = db.prepare(`
      INSERT INTO M4_ORCHESTRATION_LOG
      (event_id, facility_id, playbook_name, trigger_agent, collaborating_agents, action_summary, savings_realized_usd, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const t1 = new Date(now.getTime() - 3 * 3600 * 1000).toISOString();
    const t2 = new Date(now.getTime() - 9 * 3600 * 1000).toISOString();
    const t3 = new Date(now.getTime() - 18 * 3600 * 1000).toISOString();
    const orchSeeds: Array<[string, string, string, M4AgentCode, string, string, number, string, string]> = [
      [
        'ORCH-1001',
        'FAC-001',
        'Cut Cooling in Quiet Rooms',
        'M3',
        'M3 → M1 → M4',
        'Rooms check saw Zone B West was under 18% full; Energy lowered cooling by 12%; Budget recorded ₹310 saved in peak power fees.',
        310,
        'Completed',
        t1,
      ],
      [
        'ORCH-1002',
        'FAC-001',
        'Early Machine Repair vs. Emergency Cost',
        'M2',
        'M2 → M4',
        'Machine check caught high shaking on Chiller #2 fan (4.6 mm/s); scheduled repair early to avoid a ₹5,550 emergency shutdown.',
        1420,
        'Completed',
        t2,
      ],
      [
        'ORCH-1003',
        'FAC-003',
        'After-Hours Security & Power Shutoff',
        'M3',
        'M3 → M1 → M4',
        'Security confirmed zero staff in Building C after 8:30 PM; Energy turned off lab lights and fans; verified ₹185 overnight savings.',
        185,
        'Completed',
        t3,
      ],
    ];
    const txOrch = db.transaction(() => {
      for (const e of orchSeeds) {
        insOrch.run(...e);
      }
    });
    txOrch();
  }

  // Seed M4_VENDOR_CONTRACTS only if empty
  const vendorCount = (
    db.prepare('SELECT COUNT(*) as c FROM M4_VENDOR_CONTRACTS').get() as { c: number }
  ).c;
  if (vendorCount === 0) {
    const insVendor = db.prepare(`
      INSERT INTO M4_VENDOR_CONTRACTS
      (vendor_id, facility_id, vendor_name, service_domain, monthly_retainer_usd, utilization_pct, sla_score_pct, reclaimable_usd, action_tag)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const vendorSeeds: Array<
      [string, string, string, string, number, number, number, number, VendorActionTag]
    > = [
      ['VND-01', 'FAC-001', 'Apex HVAC & Chiller Services', 'Mechanical / Chillers', 6400, 92, 96, 480, 'Optimal'],
      ['VND-02', 'FAC-001', 'MetroGuard Physical Security', 'Security & Patrol', 4800, 61, 88, 1250, 'Renegotiate'],
      ['VND-03', 'FAC-002', 'ClearAir Duct & AHU Contractors', 'Air Handling Units', 3900, 48, 84, 1100, 'Consolidate'],
      ['VND-04', 'FAC-002', 'VoltGrid Power & Transformer Co.', 'Electrical Substations', 3900, 89, 98, 220, 'Optimal'],
      ['VND-05', 'FAC-003', 'EcoClean Janitorial & Waste', 'Facility Services', 4200, 54, 86, 980, 'Consolidate'],
      ['VND-06', 'FAC-003', 'PrecisionLift Elevator Maintenance', 'Vertical Transport', 2600, 81, 94, 150, 'Monitor'],
    ];
    const txVendor = db.transaction(() => {
      for (const v of vendorSeeds) {
        insVendor.run(...v);
      }
    });
    txVendor();
  }

  // Keep existing seeded SQLite descriptions in simple English and Rupee display without altering statuses or amounts
  const normalizeText = db.transaction(() => {
    const updates: Array<[string, string, string, string]> = [
      [
        'COST-REC-01',
        'Run Chiller #2 Lighter During Peak Hours (2 PM–5 PM)',
        'Cool Zone B slightly before 1:30 PM when power is cheaper, then run Chiller #2 15% lighter during expensive afternoon hours.',
        'Cooling Plant · Chiller #2',
      ],
      [
        'COST-REC-02',
        'Replace Worn Fan Bearing Early to Avoid Breakdown',
        'Swap the Chiller #2 motor bearing during a planned weekend check (₹850) instead of paying for a sudden weekday breakdown (₹6,400).',
        'Chiller #2 Fan Motor',
      ],
      [
        'COST-REC-03',
        'Turn Down Cooling on Quiet Building B Floors',
        'Badge counts show Building B Floor 2 is only 24% full on Fridays. Lowering AC and airflow there stops wasted cooling.',
        'Building B · Floor 2',
      ],
      [
        'COST-REC-04',
        'Combine ClearAir & EcoClean Vendor Contracts',
        'Usage checks show only 48%–54% of these fixed contracts are used. Switching to pay-as-needed plans cuts wasted monthly fees.',
        'Vendor Contracts · Building B & C',
      ],
      [
        'COST-REC-05',
        'Auto Daylight Dimming & After-Hours Lab Shutoff',
        'Link room empty checks with light switches to turn off unused lights and vents in East Lab overnight.',
        'Building C · Floor 1 & 2',
      ],
    ];
    const stmtRec = db.prepare(
      `UPDATE M4_COST_RECOMMENDATIONS SET title = ?, description = ?, target_asset_or_zone = ? WHERE rec_id = ?`
    );
    for (const [id, title, desc, target] of updates) {
      stmtRec.run(title, desc, target, id);
    }
    const stmtOrch = db.prepare(
      `UPDATE M4_ORCHESTRATION_LOG SET playbook_name = ?, action_summary = ? WHERE event_id = ?`
    );
    stmtOrch.run(
      'Cut Cooling in Quiet Rooms',
      'Rooms check saw Zone B West was under 18% full; Energy lowered cooling by 12%; Budget recorded ₹310 saved in peak power fees.',
      'ORCH-1001'
    );
    stmtOrch.run(
      'Early Machine Repair vs. Emergency Cost',
      'Machine check caught high shaking on Chiller #2 fan (4.6 mm/s); scheduled repair early to avoid a ₹5,550 emergency shutdown.',
      'ORCH-1002'
    );
    stmtOrch.run(
      'After-Hours Security & Power Shutoff',
      'Security confirmed zero staff in Building C after 8:30 PM; Energy turned off lab lights and fans; verified ₹185 overnight savings.',
      'ORCH-1003'
    );
    db.prepare(
      `UPDATE COST_REPORTS SET ai_optimization_summary = REPLACE(ai_optimization_summary, '$', '₹') WHERE ai_optimization_summary LIKE '%$%'`
    ).run();
    db.prepare(
      `UPDATE M4_ORCHESTRATION_LOG SET action_summary = REPLACE(action_summary, '$', '₹') WHERE action_summary LIKE '%$%'`
    ).run();
  });
  normalizeText();
}

interface CrossDomainSnapshot {
  scope: string;
  facilityIds: string[];
  energyByFac: Map<
    string,
    {
      efficiency_score_pct: number;
      total_cost_usd: number;
      cost_savings_usd: number;
      total_energy_kwh: number;
      carbon_reduction_pct: number;
      anomalies_count: number;
      pending_recs: number;
      peak_kw: number;
      hvac_pct: number;
    }
  >;
  maintenanceScore: number;
  maintenanceKpis: ReturnType<typeof getMaintenanceKpis>;
  maintenanceForecast: ReturnType<typeof getPredictiveHealthForecast>;
  workOrders: ReturnType<typeof listWorkOrders>;
  occupancyOverview: ReturnType<typeof getOccupancySecurityOverview>;
}

function collectCrossDomainSnapshot(scope: string): CrossDomainSnapshot {
  const facilityIds = getScopedFacilityIds(scope);
  const energyByFac = new Map<
    string,
    {
      efficiency_score_pct: number;
      total_cost_usd: number;
      cost_savings_usd: number;
      total_energy_kwh: number;
      carbon_reduction_pct: number;
      anomalies_count: number;
      pending_recs: number;
      peak_kw: number;
      hvac_pct: number;
    }
  >();

  let benchmarkMap = new Map<string, { peak_kw: number; hvac_pct: number; efficiency_score: number }>();
  try {
    const benchmark = getPortfolioBenchmark();
    for (const b of benchmark.buildings) {
      benchmarkMap.set(b.facility_id, {
        peak_kw: b.peak_kw,
        hvac_pct: b.hvac_pct,
        efficiency_score: b.efficiency_score,
      });
    }
  } catch {
    benchmarkMap = new Map();
  }

  for (const facId of facilityIds) {
    try {
      const kpis = getSummaryKpis(facId, 7);
      const anomalies = detectEnergyAnomalies(facId);
      const recs = getEnergyRecommendations(facId);
      const bm = benchmarkMap.get(facId);
      energyByFac.set(facId, {
        efficiency_score_pct: kpis.efficiency_score_pct,
        total_cost_usd: kpis.total_cost_usd,
        cost_savings_usd: kpis.cost_savings_usd,
        total_energy_kwh: kpis.total_energy_kwh,
        carbon_reduction_pct: kpis.carbon_reduction_pct,
        anomalies_count: anomalies.detected.length,
        pending_recs: recs.filter((r) => r.status === 'PENDING').length,
        peak_kw: bm?.peak_kw ?? 310,
        hvac_pct: bm?.hvac_pct ?? 45,
      });
    } catch {
      energyByFac.set(facId, {
        efficiency_score_pct: 84,
        total_cost_usd: 3200,
        cost_savings_usd: 384,
        total_energy_kwh: 22500,
        carbon_reduction_pct: 15.2,
        anomalies_count: 4,
        pending_recs: 3,
        peak_kw: 310,
        hvac_pct: 45,
      });
    }
  }

  let maintenanceKpis: ReturnType<typeof getMaintenanceKpis>;
  let maintenanceForecast: ReturnType<typeof getPredictiveHealthForecast>;
  let workOrders: ReturnType<typeof listWorkOrders>;
  try {
    maintenanceKpis = getMaintenanceKpis(scope);
    maintenanceForecast = getPredictiveHealthForecast(scope);
    workOrders = listWorkOrders(scope);
  } catch {
    maintenanceKpis = {
      assets_monitored: 0,
      maintenance_tickets: 0,
      total_tickets: 0,
      predicted_failures: 0,
      downtime_reduction_pct: 34,
      estimated_monthly_savings_inr: 0,
      total_downtime_avoided_hours: 0,
      health_distribution: {
        excellent_pct: 50,
        good_pct: 25,
        warning_pct: 15,
        critical_pct: 10,
        excellent_count: 0,
        good_count: 0,
        warning_count: 0,
        critical_count: 0,
      },
    };
    maintenanceForecast = {
      facility_id: scope,
      composite_score: 82,
      projected_score_7d: 79,
      projected_score_mitigated_7d: 88,
      score_delta_24h: -0.6,
      health_tier: 'Good',
      assets_analyzed: 0,
      telemetry_readings_analyzed: 0,
      high_risk_count: 0,
      warning_count: 0,
      factors: [],
      trajectory: [],
      forecasts: [],
      preventative_tasks: [],
      generated_at: new Date().toISOString(),
    };
    workOrders = [];
  }

  let occupancyOverview: ReturnType<typeof getOccupancySecurityOverview>;
  try {
    occupancyOverview = getOccupancySecurityOverview(scope);
  } catch {
    occupancyOverview = {
      facility_id: scope,
      kpis: {
        occupancy_rate_pct: 68,
        total_occupancy: 0,
        total_capacity: 0,
        active_visitors: 0,
        security_events_count: 0,
        open_security_events_count: 0,
        unauthorized_access_count: 0,
        overcrowded_zones_count: 0,
        forecast_accuracy_pct: 92.5,
      },
      category_distribution: [],
      zones: [],
      hourly_forecast: [],
      benchmark: {
        facility_id: scope,
        accuracy_pct: 92.5,
        mape_pct: 7.5,
        mae_people: 12,
        r2_score: 0.93,
        sample_points: 168,
        target_accuracy_pct: 80,
        meets_milestone_criteria: true,
        evaluated_at: new Date().toISOString(),
      },
      security_events: [],
      visitors: [],
      access_logs: [],
      security_rules: [],
      insights: [],
    };
  }

  return {
    scope,
    facilityIds,
    energyByFac,
    maintenanceScore: maintenanceForecast.composite_score,
    maintenanceKpis,
    maintenanceForecast,
    workOrders,
    occupancyOverview,
  };
}

function queryOpexLedger(scope: string): M4OpexLedgerRow[] {
  if (scope === 'ALL') {
    return db
      .prepare('SELECT * FROM M4_OPEX_LEDGER ORDER BY facility_id ASC, id ASC')
      .all() as M4OpexLedgerRow[];
  }
  return db
    .prepare('SELECT * FROM M4_OPEX_LEDGER WHERE facility_id = ? ORDER BY id ASC')
    .all(scope) as M4OpexLedgerRow[];
}

function computeOpexSummaryForScope(scope: string): M4OpexSummary {
  const rows = queryOpexLedger(scope);
  const totalBudget = round2(rows.reduce((s, r) => s + r.monthly_budget_usd, 0));
  const totalActual = round2(rows.reduce((s, r) => s + r.actual_spend_usd, 0));
  const totalProjected = round2(rows.reduce((s, r) => s + r.projected_eom_usd, 0));
  const totalSavings = round2(rows.reduce((s, r) => s + r.ai_savings_usd, 0));
  const variancePct =
    totalBudget > 0 ? round1(((totalProjected - totalBudget) / totalBudget) * 100) : 0;

  return {
    facility_id: scope,
    total_monthly_budget_usd: totalBudget,
    total_actual_spend_usd: totalActual,
    total_projected_eom_usd: totalProjected,
    total_ai_savings_usd: totalSavings,
    budget_variance_pct: variancePct,
  };
}

function determineBudgetComplianceStatus(variancePct: number): M4BudgetComplianceStatus {
  if (variancePct <= -5) return 'Under Budget';
  if (variancePct <= 0) return 'On Track';
  if (variancePct <= 5) return 'At Risk';
  return 'Over Budget';
}

function computeDomainScores(
  snap: CrossDomainSnapshot,
  opexSummary: M4OpexSummary
): M4DomainScores {
  const energyVals = Array.from(snap.energyByFac.values());
  const energyScore =
    energyVals.length > 0
      ? Math.round(
          energyVals.reduce((s, e) => s + e.efficiency_score_pct, 0) / energyVals.length
        )
      : 84;

  const maintenanceScore = Math.round(clamp(snap.maintenanceScore, 20, 99));

  const occKpis = snap.occupancyOverview.kpis;
  const securityPenalty =
    occKpis.open_security_events_count * 2.2 +
    occKpis.overcrowded_zones_count * 3.5 +
    occKpis.unauthorized_access_count * 1.5;
  const occBalanceBonus =
    occKpis.occupancy_rate_pct >= 45 && occKpis.occupancy_rate_pct <= 88 ? 4 : 0;
  const occupancySecurityScore = Math.round(
    clamp(occKpis.forecast_accuracy_pct - securityPenalty + occBalanceBonus, 55, 98)
  );

  const savingsRatio =
    opexSummary.total_monthly_budget_usd > 0
      ? (opexSummary.total_ai_savings_usd / opexSummary.total_monthly_budget_usd) * 100
      : 15;
  const variancePenalty = Math.max(0, opexSummary.budget_variance_pct * 2.5);
  const costBudgetScore = Math.round(
    clamp(74 + savingsRatio * 0.95 - variancePenalty, 45, 99)
  );

  return {
    energy: energyScore,
    maintenance: maintenanceScore,
    occupancy_security: occupancySecurityScore,
    cost_budget: costBudgetScore,
  };
}

function computeCompositeHealthScore(scores: M4DomainScores): number {
  return Math.round(
    scores.energy * 0.28 +
      scores.maintenance * 0.28 +
      scores.occupancy_security * 0.22 +
      scores.cost_budget * 0.22
  );
}

export function listCostRecommendations(
  facilityId?: string,
  status?: 'Pending' | 'Executed'
): M4CostRecommendation[] {
  const scope = normalizeM4FacilityScope(facilityId);
  let normalizedStatus: M4RecommendationStatus | undefined;

  if (status !== undefined && String(status).trim() !== '') {
    const lower = String(status).trim().toLowerCase();
    if (lower === 'pending') {
      normalizedStatus = 'Pending';
    } else if (lower === 'executed') {
      normalizedStatus = 'Executed';
    } else {
      throw new Error(`Invalid recommendation status '${status}'. Expected Pending or Executed.`);
    }
  }

  const clauses: string[] = [];
  const params: unknown[] = [];

  if (scope !== 'ALL') {
    clauses.push('facility_id = ?');
    params.push(scope);
  }
  if (normalizedStatus) {
    clauses.push('status = ?');
    params.push(normalizedStatus);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT * FROM M4_COST_RECOMMENDATIONS ${whereSql}
       ORDER BY CASE status WHEN 'Pending' THEN 0 ELSE 1 END, monthly_savings_usd DESC, rec_id ASC`
    )
    .all(...params) as M4CostRecommendation[];
}

export function listVendorContracts(facilityId?: string): M4VendorContract[] {
  const scope = normalizeM4FacilityScope(facilityId);
  if (scope === 'ALL') {
    return db
      .prepare('SELECT * FROM M4_VENDOR_CONTRACTS ORDER BY reclaimable_usd DESC, vendor_id ASC')
      .all() as M4VendorContract[];
  }
  return db
    .prepare(
      'SELECT * FROM M4_VENDOR_CONTRACTS WHERE facility_id = ? ORDER BY reclaimable_usd DESC, vendor_id ASC'
    )
    .all(scope) as M4VendorContract[];
}

export function listOrchestrationLogs(
  facilityId?: string,
  limit = 20
): M4OrchestrationEvent[] {
  const scope = normalizeM4FacilityScope(facilityId);
  const safeLimit = clamp(Math.floor(Number(limit) || 20), 1, 200);

  if (scope === 'ALL') {
    return db
      .prepare('SELECT * FROM M4_ORCHESTRATION_LOG ORDER BY created_at DESC, rowid DESC LIMIT ?')
      .all(safeLimit) as M4OrchestrationEvent[];
  }

  return db
    .prepare(
      'SELECT * FROM M4_ORCHESTRATION_LOG WHERE facility_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?'
    )
    .all(scope, safeLimit) as M4OrchestrationEvent[];
}

export function recordOrchestrationEvent(input: {
  facility_id: string;
  playbook_name: string;
  trigger_agent: M4AgentCode;
  collaborating_agents: string;
  action_summary: string;
  savings_realized_usd: number;
  status?: string;
}): M4OrchestrationEvent {
  const facilityScope = normalizeM4FacilityScope(input.facility_id);
  if (!VALID_AGENT_CODES.includes(input.trigger_agent)) {
    throw new Error(
      `Invalid trigger_agent '${input.trigger_agent}'. Expected M1, M2, M3, or M4.`
    );
  }

  const eventId = `ORCH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const status = (input.status || 'Completed').trim() || 'Completed';
  const savings = round2(Math.max(0, Number(input.savings_realized_usd) || 0));

  db.prepare(
    `INSERT INTO M4_ORCHESTRATION_LOG
     (event_id, facility_id, playbook_name, trigger_agent, collaborating_agents, action_summary, savings_realized_usd, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    eventId,
    facilityScope,
    input.playbook_name.trim(),
    input.trigger_agent,
    input.collaborating_agents.trim(),
    input.action_summary.trim(),
    savings,
    status,
    createdAt
  );

  return db
    .prepare('SELECT * FROM M4_ORCHESTRATION_LOG WHERE event_id = ?')
    .get(eventId) as M4OrchestrationEvent;
}

export function executeCostRecommendation(
  recId: string,
  executedBy = 'FacilityOps AI Engine'
): M4CostExecuteResponse | null {
  const tx = db.transaction((): M4CostExecuteResponse | null => {
    const existing = db
      .prepare('SELECT * FROM M4_COST_RECOMMENDATIONS WHERE rec_id = ?')
      .get(recId) as M4CostRecommendation | undefined;

    if (!existing) {
      return null;
    }

    if (existing.status === 'Executed') {
      const latestEvent = db
        .prepare(
          `SELECT * FROM M4_ORCHESTRATION_LOG
           WHERE facility_id = ? AND (playbook_name = ? OR action_summary LIKE ?)
           ORDER BY created_at DESC, rowid DESC LIMIT 1`
        )
        .get(
          existing.facility_id,
          `Cost Execution: ${existing.title}`,
          `%${existing.rec_id}%`
        ) as M4OrchestrationEvent | undefined;

      const opexSummary = computeOpexSummaryForScope(existing.facility_id);
      return {
        status: 'already_executed',
        recommendation: existing,
        orchestration_event: latestEvent ?? null,
        updated_opex_summary: opexSummary,
      };
    }

    const nowIso = new Date().toISOString();
    const actor = executedBy.trim() || 'FacilityOps AI Engine';

    db.prepare(
      `UPDATE M4_COST_RECOMMENDATIONS
       SET status = 'Executed', executed_at = ?
       WHERE rec_id = ? AND status = 'Pending'`
    ).run(nowIso, recId);

    const targetCategory = SOURCE_AGENT_TO_CATEGORY[existing.source_agent] || 'Vendor Retainers';
    let ledgerRow = db
      .prepare('SELECT * FROM M4_OPEX_LEDGER WHERE facility_id = ? AND category = ? LIMIT 1')
      .get(existing.facility_id, targetCategory) as M4OpexLedgerRow | undefined;

    if (!ledgerRow) {
      ledgerRow = db
        .prepare('SELECT * FROM M4_OPEX_LEDGER WHERE facility_id = ? ORDER BY id ASC LIMIT 1')
        .get(existing.facility_id) as M4OpexLedgerRow | undefined;
    }

    if (ledgerRow) {
      const nextAiSavings = round2(ledgerRow.ai_savings_usd + existing.monthly_savings_usd);
      const nextProjectedEom = round2(
        Math.max(
          ledgerRow.actual_spend_usd * 0.85,
          ledgerRow.projected_eom_usd - existing.monthly_savings_usd * 0.5
        )
      );
      db.prepare(
        `UPDATE M4_OPEX_LEDGER
         SET ai_savings_usd = ?, projected_eom_usd = ?
         WHERE id = ?`
      ).run(nextAiSavings, nextProjectedEom, ledgerRow.id);
    }

    const updatedRec = db
      .prepare('SELECT * FROM M4_COST_RECOMMENDATIONS WHERE rec_id = ?')
      .get(recId) as M4CostRecommendation;

    const eventId = `ORCH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const playbookName = `Cost Execution: ${existing.title}`;
    const collaboratingAgents = `${existing.source_agent} → M4`;
    const actionSummary = `Executed ${existing.rec_id} on ${existing.target_asset_or_zone} (${actor}); realized ₹${Math.round(existing.monthly_savings_usd).toLocaleString('en-IN')}/mo budget savings.`;

    db.prepare(
      `INSERT INTO M4_ORCHESTRATION_LOG
       (event_id, facility_id, playbook_name, trigger_agent, collaborating_agents, action_summary, savings_realized_usd, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed', ?)`
    ).run(
      eventId,
      existing.facility_id,
      playbookName,
      existing.source_agent,
      collaboratingAgents,
      actionSummary,
      existing.monthly_savings_usd,
      nowIso
    );

    const orchEvent = db
      .prepare('SELECT * FROM M4_ORCHESTRATION_LOG WHERE event_id = ?')
      .get(eventId) as M4OrchestrationEvent;

    const updatedOpexSummary = computeOpexSummaryForScope(existing.facility_id);

    return {
      status: 'executed',
      recommendation: updatedRec,
      orchestration_event: orchEvent,
      updated_opex_summary: updatedOpexSummary,
    };
  });

  return tx();
}

export function optimizeVendorContract(
  vendorId: string,
  action?: VendorActionTag
): M4VendorOptimizeResponse | null {
  if (action !== undefined && !VALID_VENDOR_ACTIONS.includes(action)) {
    throw new Error(
      `Invalid vendor optimization action '${action}'. Expected one of: ${VALID_VENDOR_ACTIONS.join(', ')}.`
    );
  }

  const tx = db.transaction((): M4VendorOptimizeResponse | null => {
    const existing = db
      .prepare('SELECT * FROM M4_VENDOR_CONTRACTS WHERE vendor_id = ?')
      .get(vendorId) as M4VendorContract | undefined;

    if (!existing) {
      return null;
    }

    const targetAction: VendorActionTag =
      action ??
      (existing.utilization_pct < 58
        ? 'Consolidate'
        : existing.utilization_pct < 75
        ? 'Renegotiate'
        : existing.sla_score_pct < 90
        ? 'Monitor'
        : 'Optimal');

    const reclaimable = Number(existing.reclaimable_usd);
    const util = Number(existing.utilization_pct);
    const retainer = Number(existing.monthly_retainer_usd);

    let realized = 0;
    let newUtil = util;
    let newRetainer = retainer;
    let newReclaimable = reclaimable;

    if (targetAction === 'Consolidate') {
      realized = round2(reclaimable * 0.85);
      newUtil = Math.min(95, round1(util + 18));
      newRetainer = Math.max(500, round2(retainer - realized));
      newReclaimable = round2(Math.max(0, reclaimable - realized));
    } else if (targetAction === 'Renegotiate') {
      realized = round2(reclaimable * 0.70);
      newUtil = Math.min(92, round1(util + 12));
      newRetainer = Math.max(500, round2(retainer - realized));
      newReclaimable = round2(Math.max(0, reclaimable - realized));
    } else if (targetAction === 'Optimal') {
      realized = round2(reclaimable * 0.50);
      newUtil = Math.min(96, Math.max(util, 88));
      newRetainer = retainer;
      newReclaimable = round2(Math.max(0, reclaimable - realized));
    } else {
      // Monitor
      realized = 0;
      newUtil = util;
      newRetainer = retainer;
      newReclaimable = reclaimable;
    }

    db.prepare(
      `UPDATE M4_VENDOR_CONTRACTS
       SET action_tag = ?, utilization_pct = ?, monthly_retainer_usd = ?, reclaimable_usd = ?
       WHERE vendor_id = ?`
    ).run(targetAction, newUtil, newRetainer, newReclaimable, vendorId);

    const updatedVendor = db
      .prepare('SELECT * FROM M4_VENDOR_CONTRACTS WHERE vendor_id = ?')
      .get(vendorId) as M4VendorContract;

    const eventId = `ORCH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const createdAt = new Date().toISOString();
    const playbookName = `Vendor Optimization: ${existing.vendor_name}`;
    const actionSummary = `Applied '${targetAction}' contract strategy to ${existing.vendor_id} (${existing.vendor_name}, ${existing.service_domain}); utilization ${newUtil}%, SLA ${existing.sla_score_pct}%, retainer ₹${newRetainer.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo, realized ₹${realized.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mo savings.`;

    db.prepare(
      `INSERT INTO M4_ORCHESTRATION_LOG
       (event_id, facility_id, playbook_name, trigger_agent, collaborating_agents, action_summary, savings_realized_usd, status, created_at)
       VALUES (?, ?, ?, 'M4', 'M4 → Vendor Governance', ?, ?, 'Completed', ?)`
    ).run(
      eventId,
      existing.facility_id,
      playbookName,
      actionSummary,
      realized,
      createdAt
    );

    const orchestrationEvent = db
      .prepare('SELECT * FROM M4_ORCHESTRATION_LOG WHERE event_id = ?')
      .get(eventId) as M4OrchestrationEvent;

    return {
      status: 'optimized',
      vendor: updatedVendor,
      orchestration_event: orchestrationEvent,
    };
  });

  return tx();
}

export function getCostExecutiveOverview(facilityId?: string): M4OverviewResponse {
  const scope = normalizeM4FacilityScope(facilityId);
  const snap = collectCrossDomainSnapshot(scope);
  const opexLedger = queryOpexLedger(scope);
  const opexSummary = computeOpexSummaryForScope(scope);
  const recommendations = listCostRecommendations(scope);
  const vendorContracts = listVendorContracts(scope);
  const orchestrationLogs = listOrchestrationLogs(scope, 15);

  const costReportRows = (
    scope === 'ALL'
      ? db.prepare('SELECT * FROM COST_REPORTS').all()
      : db.prepare('SELECT * FROM COST_REPORTS WHERE facility_id = ?').all(scope)
  ) as Array<{
    facility_id: string;
    monthly_savings_usd: number;
    cost_reduction_pct: number;
    peak_tariff_avoided_usd: number;
    cross_agent_roi_pct: number;
  }>;

  const totalMonthlySavings = opexSummary.total_ai_savings_usd;
  const annualizedSavings = round2(totalMonthlySavings * 12);
  const costReductionPct =
    opexSummary.total_monthly_budget_usd > 0
      ? round1((totalMonthlySavings / opexSummary.total_monthly_budget_usd) * 100)
      : 0;

  const costReportPeakTariff = costReportRows.reduce(
    (s, r) => s + (Number(r.peak_tariff_avoided_usd) || 0),
    0
  );
  const peakTariffAvoided =
    costReportPeakTariff > 0
      ? round2(costReportPeakTariff)
      : round2(
          Array.from(snap.energyByFac.values()).reduce(
            (s, e) => s + e.cost_savings_usd * 1.45,
            0
          )
        );

  const reclaimableVendorUsd = round2(
    vendorContracts.reduce((s, v) => s + v.reclaimable_usd, 0)
  );

  const implCost = Math.max(
    6000,
    round2(
      recommendations.reduce(
        (s, r) => s + r.monthly_savings_usd * Math.max(0.25, r.payback_months),
        0
      ) +
        snap.facilityIds.length * 14000
    )
  );
  const crossAgentRoiPct = round1(((annualizedSavings - implCost) / implCost) * 100);

  const domainScores = computeDomainScores(snap, opexSummary);
  const compositeHealth = computeCompositeHealthScore(domainScores);
  const complianceStatus = determineBudgetComplianceStatus(opexSummary.budget_variance_pct);

  const energyVals = Array.from(snap.energyByFac.values());
  const totalAnomalies = energyVals.reduce((s, e) => s + e.anomalies_count, 0);
  const totalPendingEnergyRecs = energyVals.reduce((s, e) => s + e.pending_recs, 0);
  const energyLedgerSavings = round2(
    opexLedger
      .filter((r) => r.category === 'Energy & Utilities')
      .reduce((s, r) => s + r.ai_savings_usd, 0)
  );

  const maintLedgerSavings = round2(
    opexLedger
      .filter(
        (r) => r.category === 'Preventive Maintenance' || r.category === 'Emergency Repairs'
      )
      .reduce((s, r) => s + r.ai_savings_usd, 0)
  );

  const occSecuritySavings = round2(
    opexLedger
      .filter((r) => r.category === 'Security & Access')
      .reduce((s, r) => s + r.ai_savings_usd, 0)
  );

  const vendorLedgerSavings = round2(
    opexLedger
      .filter((r) => r.category === 'Vendor Retainers')
      .reduce((s, r) => s + r.ai_savings_usd, 0)
  );

  const crossAgentMatrix: M4CrossAgentMatrixRow[] = [
    {
      agent_code: 'M1',
      agent_name: 'Energy Intelligence & Monitoring',
      health_score: domainScores.energy,
      status:
        domainScores.energy >= 82
          ? 'Optimal'
          : domainScores.energy >= 68
          ? 'Watch'
          : 'Action Required',
      monthly_savings_usd: energyLedgerSavings,
      active_signals: totalAnomalies + totalPendingEnergyRecs,
      summary: `${totalAnomalies} power alert${totalAnomalies === 1 ? '' : 's'} · ${totalPendingEnergyRecs} open saving tip${totalPendingEnergyRecs === 1 ? '' : 's'} · ₹${peakTariffAvoided.toLocaleString('en-IN')}/mo saved on peak power.`,
    },
    {
      agent_code: 'M2',
      agent_name: 'Predictive Maintenance System',
      health_score: domainScores.maintenance,
      status:
        snap.maintenanceKpis.health_distribution.critical_count > 0
          ? 'Action Required'
          : domainScores.maintenance >= 80
          ? 'Optimal'
          : 'Watch',
      monthly_savings_usd: maintLedgerSavings,
      active_signals: snap.maintenanceKpis.maintenance_tickets,
      summary: `${snap.maintenanceKpis.assets_monitored} machines watched · ${snap.maintenanceKpis.health_distribution.critical_count} urgent, ${snap.maintenanceKpis.health_distribution.warning_count} watch · ${snap.maintenanceKpis.total_downtime_avoided_hours}h breakdown time avoided.`,
    },
    {
      agent_code: 'M3',
      agent_name: 'Occupancy & Security Intelligence',
      health_score: domainScores.occupancy_security,
      status:
        snap.occupancyOverview.kpis.open_security_events_count > 4 ||
        snap.occupancyOverview.kpis.overcrowded_zones_count > 0
          ? 'Watch'
          : 'Optimal',
      monthly_savings_usd: occSecuritySavings,
      active_signals:
        snap.occupancyOverview.kpis.open_security_events_count +
        snap.occupancyOverview.kpis.overcrowded_zones_count,
      summary: `${snap.occupancyOverview.kpis.occupancy_rate_pct}% seats used · ${snap.occupancyOverview.kpis.open_security_events_count} open security alert${snap.occupancyOverview.kpis.open_security_events_count === 1 ? '' : 's'} · ${snap.occupancyOverview.kpis.forecast_accuracy_pct}% forecast match.`,
    },
    {
      agent_code: 'M4',
      agent_name: 'Cost Optimization & Enterprise Deployment',
      health_score: domainScores.cost_budget,
      status:
        complianceStatus === 'Under Budget' || complianceStatus === 'On Track'
          ? 'Optimal'
          : 'Watch',
      monthly_savings_usd: vendorLedgerSavings,
      active_signals:
        recommendations.filter((r) => r.status === 'Pending').length +
        vendorContracts.filter((v) => v.action_tag !== 'Optimal').length,
      summary: `₹${totalMonthlySavings.toLocaleString('en-IN')}/mo total saved (${opexSummary.budget_variance_pct}% vs budget) · ₹${reclaimableVendorUsd.toLocaleString('en-IN')}/mo unused vendor spend.`,
    },
  ];

  const buildingBenchmarks: M4BuildingBenchmarkRow[] = snap.facilityIds.map((facId) => {
    const facLedger = opexLedger.filter((r) => r.facility_id === facId);
    const facVendors = vendorContracts.filter((v) => v.facility_id === facId);
    const facEnergy = snap.energyByFac.get(facId);

    let facMaintScore = snap.maintenanceScore;
    let facOccRate = snap.occupancyOverview.kpis.occupancy_rate_pct;
    if (scope === 'ALL') {
      try {
        facMaintScore = getPredictiveHealthForecast(facId).composite_score;
      } catch {
        // Keep portfolio fallback
      }
      try {
        facOccRate = getOccupancySecurityOverview(facId).kpis.occupancy_rate_pct;
      } catch {
        // Keep portfolio fallback
      }
    }

    const monthlyBudget = round2(facLedger.reduce((s, r) => s + r.monthly_budget_usd, 0));
    const actualSpend = round2(facLedger.reduce((s, r) => s + r.actual_spend_usd, 0));
    const projectedEom = round2(facLedger.reduce((s, r) => s + r.projected_eom_usd, 0));
    const monthlySavings = round2(facLedger.reduce((s, r) => s + r.ai_savings_usd, 0));
    const reclaimable = round2(facVendors.reduce((s, v) => s + v.reclaimable_usd, 0));
    const effScore = facEnergy?.efficiency_score_pct ?? 84;
    const buildingHealth = Math.round(
      effScore * 0.34 + facMaintScore * 0.34 + clamp(facOccRate + 15, 55, 95) * 0.32
    );

    return {
      facility_id: facId,
      facility_name: FACILITY_NAMES[facId] || facId,
      health_score: buildingHealth,
      monthly_budget_usd: monthlyBudget,
      actual_spend_usd: actualSpend,
      projected_eom_usd: projectedEom,
      monthly_savings_usd: monthlySavings,
      efficiency_score_pct: effScore,
      maintenance_score: Math.round(facMaintScore),
      occupancy_rate_pct: facOccRate,
      reclaimable_vendor_usd: reclaimable,
    };
  });

  return {
    facility_id: scope,
    generated_at: new Date().toISOString(),
    kpis: {
      total_monthly_budget_usd: opexSummary.total_monthly_budget_usd,
      total_actual_spend_usd: opexSummary.total_actual_spend_usd,
      total_projected_eom_usd: opexSummary.total_projected_eom_usd,
      total_monthly_savings_usd: totalMonthlySavings,
      annualized_savings_usd: annualizedSavings,
      cost_reduction_pct: costReductionPct,
      peak_tariff_avoided_usd: peakTariffAvoided,
      cross_agent_roi_pct: crossAgentRoiPct,
      reclaimable_vendor_usd: reclaimableVendorUsd,
      budget_variance_pct: opexSummary.budget_variance_pct,
      budget_compliance_status: complianceStatus,
      composite_facility_health_score: compositeHealth,
    },
    opex_ledger: opexLedger,
    recommendations,
    vendor_contracts: vendorContracts,
    orchestration_logs: orchestrationLogs,
    cross_agent_matrix: crossAgentMatrix,
    building_benchmarks: buildingBenchmarks,
  };
}

export function getExecutiveAnalytics(facilityId?: string): M4ExecutiveAnalyticsResponse {
  const scope = normalizeM4FacilityScope(facilityId);
  const snap = collectCrossDomainSnapshot(scope);
  const opexLedger = queryOpexLedger(scope);
  const opexSummary = computeOpexSummaryForScope(scope);
  const vendors = listVendorContracts(scope);
  const domainScores = computeDomainScores(snap, opexSummary);
  const facilityHealthScore = computeCompositeHealthScore(domainScores);

  const correlations: M4CrossAgentCorrelation[] = [];

  // Correlation 1: M3 Occupancy -> M1 HVAC Setback -> M4 Peak Tariff Savings
  const underutilizedZone =
    snap.occupancyOverview.zones.find(
      (z) => z.category !== 'Parking Areas' && z.utilization_pct < 60
    ) ?? snap.occupancyOverview.zones[0];
  const occFacId = underutilizedZone?.facility_id ?? snap.facilityIds[0];
  const facEnergy = snap.energyByFac.get(occFacId);
  correlations.push({
    correlation_id: `CORR-OCC-HVAC-${occFacId}`,
    source_agents: ['M3', 'M1', 'M4'],
    title: 'Lower Cooling in Quiet Rooms During Peak Hours',
    description: underutilizedZone
      ? `${underutilizedZone.zone_name} is only ${underutilizedZone.utilization_pct}% full (${underutilizedZone.current_occupancy}/${underutilizedZone.capacity} seats), while cooling uses ${facEnergy?.hvac_pct ?? 45}% of power. Turning down AC there saves on peak utility bills.`
      : `Current room usage (${snap.occupancyOverview.kpis.occupancy_rate_pct}% full) lets you safely turn down cooling in quiet areas.`,
    facility_id: occFacId,
    severity: 'HIGH',
    estimated_monthly_impact_usd: 1180,
    recommended_playbook: 'Cut Cooling in Quiet Rooms',
  });

  // Correlation 2: M2 Critical/Warning Equipment -> M4 Early Repair vs. Emergency Breakdown Cost
  const topRiskAsset = snap.maintenanceForecast.forecasts[0];
  const activeCriticalWo =
    snap.workOrders.find((w) => w.severity === 'CRITICAL' && w.status !== 'Resolved') ??
    snap.workOrders[0];
  if (topRiskAsset || activeCriticalWo) {
    const assetFac = topRiskAsset?.facility_id ?? activeCriticalWo?.facility_id ?? snap.facilityIds[0];
    correlations.push({
      correlation_id: `CORR-MAINT-OPEX-${assetFac}`,
      source_agents: ['M2', 'M4'],
      title: 'Fix Machines Early to Avoid Expensive Breakdowns',
      description: topRiskAsset
        ? `${topRiskAsset.asset_name} has a ${topRiskAsset.failure_probability_7d}% chance of trouble within 7 days (${topRiskAsset.primary_risk_driver}). Fixing it early avoids much higher emergency repair costs.`
        : `Repair task ${activeCriticalWo?.work_order_no} should be done early to prevent an expensive breakdown.`,
      facility_id: assetFac,
      severity:
        topRiskAsset?.health_tier === 'Critical' || activeCriticalWo?.severity === 'CRITICAL'
          ? 'CRITICAL'
          : 'HIGH',
      estimated_monthly_impact_usd: 1420,
      recommended_playbook: 'Early Machine Repair vs. Emergency Cost',
    });
  }

  // Correlation 3: M3 Security/After-Hours -> M1 Lighting & Exhaust Lock -> M4 Savings
  const openSecurityCount = snap.occupancyOverview.kpis.open_security_events_count;
  const secFac =
    snap.occupancyOverview.security_events[0]?.facility_id ?? snap.facilityIds[0];
  correlations.push({
    correlation_id: `CORR-SEC-ENG-${secFac}`,
    source_agents: ['M3', 'M1', 'M4'],
    title: 'After-Hours Security & Power Shutoff',
    description: `${openSecurityCount} open security alert${openSecurityCount === 1 ? '' : 's'} matched times when lights and AC stayed on at night. Locking doors and shutting off empty-room power stops overnight waste.`,
    facility_id: secFac,
    severity: openSecurityCount >= 3 ? 'HIGH' : 'MEDIUM',
    estimated_monthly_impact_usd: 960,
    recommended_playbook: 'After-Hours Security & Power Shutoff',
  });

  // Correlation 4: M4 Underused Vendor Contracts
  const underusedVendors = vendors.filter((v) => v.utilization_pct < 70);
  if (underusedVendors.length > 0) {
    const totalReclaim = round2(underusedVendors.reduce((s, v) => s + v.reclaimable_usd, 0));
    const leadVendor = underusedVendors[0];
    correlations.push({
      correlation_id: `CORR-VND-SLA-${leadVendor.facility_id}`,
      source_agents: ['M4', 'M2', 'M3'],
      title: 'Combine Underused Vendor Contracts',
      description: `${underusedVendors.length} vendor contract(s) are used less than 70% of the time (for example, ${leadVendor.vendor_name} at ${leadVendor.utilization_pct}%). Switching to pay-as-needed plans saves ₹${totalReclaim.toLocaleString('en-IN')}/mo.`,
      facility_id: leadVendor.facility_id,
      severity: 'MEDIUM',
      estimated_monthly_impact_usd: totalReclaim,
      recommended_playbook: 'Adjust Underused Vendor Contracts',
    });
  }

  // Resource allocation plan derived from OPEX ledger rows
  const resourceAllocationPlan: M4ResourceAllocationItem[] = [];
  for (const row of opexLedger) {
    if (row.category === 'Emergency Repairs' && row.projected_eom_usd < row.monthly_budget_usd * 0.6) {
      const surplus = round2(row.monthly_budget_usd - row.projected_eom_usd);
      const shift = round2(surplus * 0.45);
      resourceAllocationPlan.push({
        category: row.category,
        facility_id: row.facility_id,
        current_allocation_usd: row.monthly_budget_usd,
        recommended_allocation_usd: round2(row.monthly_budget_usd - shift),
        delta_usd: -shift,
        rationale: `Early machine repairs kept emergency spending down to ₹${row.actual_spend_usd.toLocaleString('en-IN')}; move ₹${shift.toLocaleString('en-IN')} toward planned parts and energy-saving controls.`,
        priority: 'High',
      });
    } else if (row.category === 'Vendor Retainers') {
      const facReclaim = round2(
        vendors
          .filter((v) => v.facility_id === row.facility_id && v.action_tag !== 'Optimal')
          .reduce((s, v) => s + v.reclaimable_usd, 0)
      );
      if (facReclaim > 0) {
        resourceAllocationPlan.push({
          category: row.category,
          facility_id: row.facility_id,
          current_allocation_usd: row.monthly_budget_usd,
          recommended_allocation_usd: round2(row.monthly_budget_usd - facReclaim),
          delta_usd: -facReclaim,
          rationale: `Save ₹${facReclaim.toLocaleString('en-IN')}/mo in ${friendlyBuilding(row.facility_id)} by moving underused fixed contracts to pay-as-needed plans.`,
          priority: 'Medium',
        });
      }
    } else if (row.category === 'Preventive Maintenance') {
      const boost = round2(row.monthly_budget_usd * 0.08);
      resourceAllocationPlan.push({
        category: row.category,
        facility_id: row.facility_id,
        current_allocation_usd: row.monthly_budget_usd,
        recommended_allocation_usd: round2(row.monthly_budget_usd + boost),
        delta_usd: boost,
        rationale: `Put a little more into planned part swaps to avoid costly emergency breakdowns later.`,
        priority: 'Medium',
      });
    }
  }

  // 30-day OPEX forecast curve
  const dailyBaseline =
    (opexSummary.total_monthly_budget_usd > 0 ? opexSummary.total_monthly_budget_usd : 120000) /
    30;
  const dailyOptimized =
    (opexSummary.total_projected_eom_usd > 0 ? opexSummary.total_projected_eom_usd : 95000) / 30;
  const baseDate = new Date();
  const opexForecast30d: M4OpexForecastPoint[] = [];

  for (let day = 1; day <= 30; day++) {
    const dt = new Date(baseDate.getTime() + day * 86400 * 1000);
    const weekdayFactor = dt.getDay() === 0 || dt.getDay() === 6 ? 0.72 : 1.08;
    const baselineSpend = round2(dailyBaseline * day * (0.97 + weekdayFactor * 0.03));
    const aiSpend = round2(dailyOptimized * day * (0.96 + weekdayFactor * 0.03));
    opexForecast30d.push({
      day_offset: day,
      date_label: dt.toISOString().slice(0, 10),
      baseline_spend_usd: baselineSpend,
      ai_optimized_spend_usd: aiSpend,
      cumulative_savings_usd: round2(Math.max(0, baselineSpend - aiSpend)),
    });
  }

  // Budget compliance alerts
  const budgetAlerts: M4BudgetAlert[] = [];
  for (const row of opexLedger) {
    const variancePct =
      row.monthly_budget_usd > 0
        ? round1(((row.projected_eom_usd - row.monthly_budget_usd) / row.monthly_budget_usd) * 100)
        : 0;
    if (variancePct > 0) {
      budgetAlerts.push({
        alert_id: `BUD-${row.facility_id}-${row.id}`,
        facility_id: row.facility_id,
        category: row.category,
        severity: variancePct > 8 ? 'CRITICAL' : 'HIGH',
        status: variancePct > 5 ? 'Over Budget' : 'At Risk',
        variance_pct: variancePct,
        message: `${friendlyBuilding(row.facility_id)} ${row.category} expected spend (₹${row.projected_eom_usd.toLocaleString('en-IN')}) is ${variancePct}% over the ₹${row.monthly_budget_usd.toLocaleString('en-IN')} budget.`,
      });
    } else if (variancePct > -6) {
      budgetAlerts.push({
        alert_id: `BUD-${row.facility_id}-${row.id}`,
        facility_id: row.facility_id,
        category: row.category,
        severity: 'LOW',
        status: 'On Track',
        variance_pct: variancePct,
        message: `${friendlyBuilding(row.facility_id)} ${row.category} is close to its limit (${variancePct}% difference; ₹${row.ai_savings_usd.toLocaleString('en-IN')} saved).`,
      });
    }
  }

  if (budgetAlerts.length === 0) {
    budgetAlerts.push({
      alert_id: `BUD-${scope}-COMPLIANT`,
      facility_id: scope,
      category: 'All Categories',
      severity: 'LOW',
      status: 'Under Budget',
      variance_pct: opexSummary.budget_variance_pct,
      message: `All budget categories in ${friendlyBuilding(scope)} are under budget (${opexSummary.budget_variance_pct}% difference) with ₹${opexSummary.total_ai_savings_usd.toLocaleString('en-IN')}/mo saved.`,
    });
  }

  return {
    facility_id: scope,
    generated_at: new Date().toISOString(),
    facility_health_score: facilityHealthScore,
    domain_scores: domainScores,
    cross_agent_correlations: correlations,
    resource_allocation_plan: resourceAllocationPlan,
    opex_forecast_30d: opexForecast30d,
    budget_alerts: budgetAlerts,
  };
}

export function getRoiReport(facilityId?: string): M4RoiReportResponse {
  const scope = normalizeM4FacilityScope(facilityId);
  const opexSummary = computeOpexSummaryForScope(scope);
  const opexLedger = queryOpexLedger(scope);
  const recommendations = listCostRecommendations(scope);
  const vendors = listVendorContracts(scope);
  const scopedFacilities = getScopedFacilityIds(scope);

  const costReportRows = (
    scope === 'ALL'
      ? db.prepare('SELECT * FROM COST_REPORTS').all()
      : db.prepare('SELECT * FROM COST_REPORTS WHERE facility_id = ?').all(scope)
  ) as Array<{
    facility_id: string;
    monthly_savings_usd: number;
    cost_reduction_pct: number;
    peak_tariff_avoided_usd: number;
    cross_agent_roi_pct: number;
  }>;

  const realizedSavingsUsd = opexSummary.total_ai_savings_usd;
  const pendingRecSavings = round2(
    recommendations
      .filter((r) => r.status === 'Pending')
      .reduce((s, r) => s + r.monthly_savings_usd, 0)
  );
  const vendorReclaimable = round2(vendors.reduce((s, v) => s + v.reclaimable_usd, 0));
  const pendingPotentialUsd = round2(pendingRecSavings + vendorReclaimable);

  const totalMonthlySavingsUsd = realizedSavingsUsd;
  const annualizedSavingsUsd = round2(totalMonthlySavingsUsd * 12);
  const implementationCostUsd = round2(
    Math.max(
      8500,
      recommendations.reduce(
        (s, r) => s + r.monthly_savings_usd * Math.max(0.25, r.payback_months),
        0
      ) +
        scopedFacilities.length * 14000
    )
  );
  const netRoiPct = round1(
    ((annualizedSavingsUsd - implementationCostUsd) / Math.max(1, implementationCostUsd)) * 100
  );
  const avgPaybackMonths =
    recommendations.length > 0
      ? round1(
          recommendations.reduce((s, r) => s + r.payback_months, 0) / recommendations.length
        )
      : 0.6;

  // Category ROI breakdown by M1..M4
  const totalCategorySavingsBase = Math.max(
    1,
    recommendations.reduce((s, r) => s + r.monthly_savings_usd, 0) + realizedSavingsUsd
  );

  const categoryRoiBreakdown: M4RoiCategoryBreakdown[] = VALID_AGENT_CODES.map((agentCode) => {
    const agentRecs = recommendations.filter((r) => r.source_agent === agentCode);
    const executedCount = agentRecs.filter((r) => r.status === 'Executed').length;
    const recMonthly = agentRecs.reduce((s, r) => s + r.monthly_savings_usd, 0);
    const ledgerCat = SOURCE_AGENT_TO_CATEGORY[agentCode];
    const ledgerMonthly = opexLedger
      .filter((l) =>
        agentCode === 'M2'
          ? l.category === 'Preventive Maintenance' || l.category === 'Emergency Repairs'
          : l.category === ledgerCat
      )
      .reduce((s, l) => s + l.ai_savings_usd, 0);
    const combinedMonthly = round2(ledgerMonthly + recMonthly * 0.25);

    return {
      source_agent: agentCode,
      category: SOURCE_AGENT_ROI_LABEL[agentCode],
      recommendation_count: agentRecs.length,
      executed_count: executedCount,
      monthly_savings_usd: combinedMonthly,
      annualized_savings_usd: round2(combinedMonthly * 12),
      share_pct: round1((combinedMonthly / totalCategorySavingsBase) * 100),
    };
  });

  // Building ROI breakdown
  const buildingRoiBreakdown: M4RoiBuildingBreakdown[] = scopedFacilities.map((facId) => {
    const facLedger = opexLedger.filter((r) => r.facility_id === facId);
    const facBudget = facLedger.reduce((s, r) => s + r.monthly_budget_usd, 0);
    const facSavings = round2(facLedger.reduce((s, r) => s + r.ai_savings_usd, 0));
    const facReport = costReportRows.find((r) => r.facility_id === facId);
    const peakTariff = facReport
      ? round2(facReport.peak_tariff_avoided_usd)
      : round2(facSavings * 0.34);
    const costReductionPct =
      facBudget > 0 ? round1((facSavings / facBudget) * 100) : facReport?.cost_reduction_pct ?? 12.5;
    const roiPct = facReport?.cross_agent_roi_pct ?? round1((facSavings * 12) / 140);

    return {
      facility_id: facId,
      facility_name: FACILITY_NAMES[facId] || facId,
      monthly_savings_usd: facSavings,
      annualized_savings_usd: round2(facSavings * 12),
      peak_tariff_avoided_usd: peakTariff,
      cost_reduction_pct: costReductionPct,
      roi_pct: roiPct,
    };
  });

  // Vendor savings breakdown
  const vendorSavingsBreakdown: M4RoiVendorBreakdown[] = vendors.map((v) => ({
    vendor_id: v.vendor_id,
    facility_id: v.facility_id,
    vendor_name: v.vendor_name,
    service_domain: v.service_domain,
    monthly_retainer_usd: v.monthly_retainer_usd,
    reclaimable_usd: v.reclaimable_usd,
    annual_reclaimable_usd: round2(v.reclaimable_usd * 12),
    utilization_pct: v.utilization_pct,
    sla_score_pct: v.sla_score_pct,
    action_tag: v.action_tag,
  }));

  return {
    facility_id: scope,
    generated_at: new Date().toISOString(),
    roi_summary: {
      total_monthly_savings_usd: totalMonthlySavingsUsd,
      annualized_savings_usd: annualizedSavingsUsd,
      implementation_cost_usd: implementationCostUsd,
      net_roi_pct: netRoiPct,
      avg_payback_months: avgPaybackMonths,
      realized_savings_usd: realizedSavingsUsd,
      pending_potential_usd: pendingPotentialUsd,
    },
    category_roi_breakdown: categoryRoiBreakdown,
    building_roi_breakdown: buildingRoiBreakdown,
    vendor_savings_breakdown: vendorSavingsBreakdown,
  };
}
