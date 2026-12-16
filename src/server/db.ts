import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  DepartmentHeadRecord,
  DepartmentType,
  FacilityRecord,
  NotificationLogRecord,
  PayloadType,
} from '../types/operations';
import type { EnterpriseAuditLogRecord } from './m4Types.ts';

function openWritableDatabase(): Database.Database {
  const configuredPath = process.env.FACILITYOPS_DB_PATH?.trim();
  if (configuredPath) {
    if (configuredPath === ':memory:') {
      const instance = new Database(':memory:');
      instance.pragma('foreign_keys = ON');
      return instance;
    }
    const resolvedPath = path.resolve(configuredPath);
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    const instance = new Database(resolvedPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return instance;
  }

  const primaryPath = path.resolve(process.cwd(), 'facilityops.db');
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK);
    if (fs.existsSync(primaryPath)) {
      fs.accessSync(primaryPath, fs.constants.W_OK);
    }
    const instance = new Database(primaryPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return instance;
  } catch {
    const fallbackPath = path.join(os.tmpdir(), 'facilityops.db');
    if (fs.existsSync(primaryPath) && !fs.existsSync(fallbackPath)) {
      try {
        fs.copyFileSync(primaryPath, fallbackPath);
      } catch {
        // Initialize fresh database in tmpdir if primary cannot be copied
      }
    }
    const instance = new Database(fallbackPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('foreign_keys = ON');
    return instance;
  }
}

export const db = openWritableDatabase();

export const VALID_DEPARTMENT_TYPES: DepartmentType[] = [
  'ENERGY',
  'MAINTENANCE',
  'SECURITY',
  'OCCUPANCY',
  'EXECUTIVE_COST',
];

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS FACILITIES (
      facility_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      total_sqft INTEGER NOT NULL,
      health_score INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS DEPARTMENT_HEADS (
      head_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      department_type TEXT NOT NULL CHECK (department_type IN ('ENERGY', 'MAINTENANCE', 'SECURITY', 'OCCUPANCY', 'EXECUTIVE_COST')),
      head_name TEXT NOT NULL,
      email_address TEXT NOT NULL,
      role_title TEXT NOT NULL,
      notify_on_critical_alerts INTEGER NOT NULL DEFAULT 1,
      auto_send_scheduled_reports INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS NOTIFICATION_LOGS (
      log_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      department_type TEXT NOT NULL,
      payload_type TEXT NOT NULL CHECK (payload_type IN ('ALERT', 'REPORT', 'MAINTENANCE_TICKET')),
      subject TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('SENT', 'FAILED')),
      delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('SMTP', 'SANDBOX')),
      rendered_html TEXT NOT NULL,
      attachment_name TEXT,
      sent_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ENERGY_USAGE (
      usage_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      electricity_mwh REAL NOT NULL,
      water_liters INTEGER NOT NULL,
      hvac_pct INTEGER NOT NULL,
      lighting_pct INTEGER NOT NULL,
      equipment_pct INTEGER NOT NULL,
      other_pct INTEGER NOT NULL,
      efficiency_score INTEGER NOT NULL,
      carbon_reduction_pct REAL NOT NULL,
      carbon_avoided_kg INTEGER NOT NULL,
      recorded_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS MAINTENANCE_RECORDS (
      record_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      asset_id TEXT NOT NULL,
      asset_name TEXT NOT NULL,
      health_tier TEXT NOT NULL CHECK (health_tier IN ('Excellent', 'Good', 'Warning', 'Critical')),
      issue_type TEXT NOT NULL,
      predicted_failure_window TEXT NOT NULL,
      work_order_no TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      maintenance_date TEXT NOT NULL,
      status TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS OCCUPANCY_RECORDS (
      occ_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      zone_name TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      current_occupancy INTEGER NOT NULL,
      active_visitors INTEGER NOT NULL,
      peak_window TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS SECURITY_EVENTS (
      sec_id INTEGER PRIMARY KEY AUTOINCREMENT,
      facility_id TEXT NOT NULL,
      zone_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      camera_or_badge TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      details TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
    );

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

    CREATE TABLE IF NOT EXISTS ALERTS (
      alert_id TEXT PRIMARY KEY,
      facility_id TEXT NOT NULL,
      department_type TEXT NOT NULL,
      title TEXT NOT NULL,
      severity TEXT NOT NULL,
      asset_or_zone TEXT NOT NULL,
      metric_summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES FACILITIES(facility_id) ON DELETE CASCADE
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

  const now = new Date().toISOString();

  const facCount = (
    db.prepare('SELECT COUNT(*) as c FROM FACILITIES').get() as { c: number }
  ).c;

  if (facCount === 0) {
    const insertFac = db.prepare(
      'INSERT INTO FACILITIES (facility_id, name, location, total_sqft, health_score, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertFac.run('FAC-001', 'Building A — Main Office', 'Palo Alto, CA', 145000, 88, now);
    insertFac.run('FAC-002', 'Building B — North Annex', 'Palo Alto, CA', 92000, 91, now);
    insertFac.run('FAC-003', 'Building C — East Lab', 'Palo Alto, CA', 78000, 85, now);
  } else {
    db.prepare(`UPDATE FACILITIES SET name = 'Building A — Main Office' WHERE facility_id = 'FAC-001'`).run();
    db.prepare(`UPDATE FACILITIES SET name = 'Building B — North Annex', total_sqft = 92000 WHERE facility_id = 'FAC-002'`).run();
    const fac3 = db.prepare(`SELECT 1 FROM FACILITIES WHERE facility_id = 'FAC-003'`).get();
    if (!fac3) {
      db.prepare(
        'INSERT INTO FACILITIES (facility_id, name, location, total_sqft, health_score, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run('FAC-003', 'Building C — East Lab', 'Palo Alto, CA', 78000, 85, now);
    }
  }

  const headCount = (
    db.prepare('SELECT COUNT(*) as c FROM DEPARTMENT_HEADS').get() as { c: number }
  ).c;

  if (headCount === 0) {
    const insertHead = db.prepare(
      `INSERT INTO DEPARTMENT_HEADS
       (facility_id, department_type, head_name, email_address, role_title, notify_on_critical_alerts, auto_send_scheduled_reports, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertHead.run(
      'FAC-001',
      'ENERGY',
      'Elena Rostova',
      'elena.rostova@facilityops.io',
      'Chief Energy Officer',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-001',
      'MAINTENANCE',
      'Marcus Vance',
      'marcus.vance@facilityops.io',
      'Head of Facility Maintenance',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-001',
      'SECURITY',
      'Nadia Kouri',
      'nadia.kouri@facilityops.io',
      'Chief Security Officer',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-001',
      'OCCUPANCY',
      'David Kim',
      'david.kim@facilityops.io',
      'Workplace Occupancy Lead',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-001',
      'EXECUTIVE_COST',
      'Sarah Chen',
      'sarah.chen@facilityops.io',
      'Facility Director',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-002',
      'ENERGY',
      'Elena Rostova',
      'elena.rostova@facilityops.io',
      'Chief Energy Officer',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-002',
      'MAINTENANCE',
      'Marcus Vance',
      'marcus.vance@facilityops.io',
      'Head of Facility Maintenance',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-003',
      'ENERGY',
      'Elena Rostova',
      'elena.rostova@facilityops.io',
      'Chief Energy Officer',
      1,
      1,
      now,
      now
    );
    insertHead.run(
      'FAC-003',
      'MAINTENANCE',
      'Marcus Vance',
      'marcus.vance@facilityops.io',
      'Head of Facility Maintenance',
      1,
      1,
      now,
      now
    );
  } else {
    const fac3Head = db
      .prepare(`SELECT 1 FROM DEPARTMENT_HEADS WHERE facility_id = 'FAC-003' AND department_type = 'ENERGY'`)
      .get();
    if (!fac3Head) {
      db.prepare(
        `INSERT INTO DEPARTMENT_HEADS
         (facility_id, department_type, head_name, email_address, role_title, notify_on_critical_alerts, auto_send_scheduled_reports, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'FAC-003',
        'ENERGY',
        'Elena Rostova',
        'elena.rostova@facilityops.io',
        'Chief Energy Officer',
        1,
        1,
        now,
        now
      );
    }
    const fac3MaintHead = db
      .prepare(`SELECT 1 FROM DEPARTMENT_HEADS WHERE facility_id = 'FAC-003' AND department_type = 'MAINTENANCE'`)
      .get();
    if (!fac3MaintHead) {
      db.prepare(
        `INSERT INTO DEPARTMENT_HEADS
         (facility_id, department_type, head_name, email_address, role_title, notify_on_critical_alerts, auto_send_scheduled_reports, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        'FAC-003',
        'MAINTENANCE',
        'Marcus Vance',
        'marcus.vance@facilityops.io',
        'Head of Facility Maintenance',
        1,
        1,
        now,
        now
      );
    }
  }

  const energyCount = (
    db.prepare('SELECT COUNT(*) as c FROM ENERGY_USAGE').get() as { c: number }
  ).c;
  if (energyCount === 0) {
    const insE = db.prepare(
      `INSERT INTO ENERGY_USAGE
       (facility_id, electricity_mwh, water_liters, hvac_pct, lighting_pct, equipment_pct, other_pct, efficiency_score, carbon_reduction_pct, carbon_avoided_kg, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insE.run('FAC-001', 1.28, 0, 45, 28, 18, 9, 82, 15.0, 620, now);
    insE.run('FAC-002', 0.94, 0, 52, 22, 17, 9, 86, 17.5, 490, now);
    insE.run('FAC-003', 0.76, 0, 40, 31, 20, 9, 85, 16.2, 410, now);
  } else {
    db.prepare(
      `UPDATE ENERGY_USAGE SET electricity_mwh = 0.94, hvac_pct = 52, lighting_pct = 22, equipment_pct = 17, other_pct = 9 WHERE facility_id = 'FAC-002'`
    ).run();
    const fac3Energy = db.prepare(`SELECT 1 FROM ENERGY_USAGE WHERE facility_id = 'FAC-003'`).get();
    if (!fac3Energy) {
      db.prepare(
        `INSERT INTO ENERGY_USAGE
         (facility_id, electricity_mwh, water_liters, hvac_pct, lighting_pct, equipment_pct, other_pct, efficiency_score, carbon_reduction_pct, carbon_avoided_kg, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run('FAC-003', 0.76, 0, 40, 31, 20, 9, 85, 16.2, 410, now);
    }
  }

  const maintCount = (
    db.prepare('SELECT COUNT(*) as c FROM MAINTENANCE_RECORDS').get() as { c: number }
  ).c;
  if (maintCount === 0) {
    const insM = db.prepare(
      `INSERT INTO MAINTENANCE_RECORDS
       (facility_id, asset_id, asset_name, health_tier, issue_type, predicted_failure_window, work_order_no, severity, maintenance_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insM.run(
      'FAC-001',
      'AST-CHW-02-MTR',
      'Chiller #2 Fan Motor (CHW-02)',
      'Critical',
      'Fan motor vibrating higher than normal (4.6 mm/s)',
      '18–36 Hours',
      'WO-1089',
      'CRITICAL',
      '2026-11-14',
      'Open — Escalation Ready'
    );
    insM.run(
      'FAC-001',
      'AST-VAV-B04',
      'Zone B Cooling Unit VAV-B-04',
      'Warning',
      'Cooling valve stuck at 88% open',
      '3–5 Days',
      'WO-1092',
      'HIGH',
      '2026-11-15',
      'Scheduled Check'
    );
    insM.run(
      'FAC-001',
      'AST-CHW-02',
      'Chiller #2 Cooling Unit',
      'Good',
      'Can save power from 2 PM to 4 PM',
      'Healthy (>90 Days)',
      'WO-1074',
      'LOW',
      '2026-11-22',
      'Routine Check'
    );
    insM.run(
      'FAC-001',
      'AST-CHW-01',
      'Chiller #1 Main Cooling Unit',
      'Excellent',
      'Running normally',
      'Healthy (>180 Days)',
      'WO-1051',
      'LOW',
      '2026-12-01',
      'Healthy'
    );
    insM.run(
      'FAC-002',
      'AST-PMP-04',
      'Cooling Circulation Pump #4',
      'Warning',
      'Motor bearing vibration slightly high (4.6 mm/s)',
      '7–10 Days',
      'WO-1095',
      'MEDIUM',
      '2026-11-18',
      'Inspection Planned'
    );
  } else {
    db.prepare(
      `UPDATE MAINTENANCE_RECORDS
       SET asset_id = 'AST-CHW-02-MTR',
           asset_name = 'Chiller #2 Fan Motor (CHW-02)',
           issue_type = 'Fan motor vibrating higher than normal (4.6 mm/s)'
       WHERE work_order_no = 'WO-1089' AND asset_id = 'AST-CT-01'`
    ).run();
    db.prepare(
      `UPDATE MAINTENANCE_RECORDS
       SET asset_name = 'Cooling Circulation Pump #4'
       WHERE asset_id = 'AST-PMP-04' AND asset_name LIKE '%Water%'`
    ).run();
  }

  const occCount = (
    db.prepare('SELECT COUNT(*) as c FROM OCCUPANCY_RECORDS').get() as { c: number }
  ).c;
  if (occCount === 0) {
    const insO = db.prepare(
      `INSERT INTO OCCUPANCY_RECORDS (facility_id, zone_name, capacity, current_occupancy, active_visitors, peak_window)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insO.run('FAC-001', 'Floor 1 — Lobby & Engineering Labs', 180, 142, 18, '10:00–15:30');
    insO.run('FAC-001', 'Floor 2 — Zone B Core & Open Offices', 220, 189, 7, '09:30–16:00');
    insO.run('FAC-001', 'Floor 3 — Conference Hub & Executive Suite', 110, 71, 14, '11:00–14:30');
    insO.run('FAC-002', 'Utility Annex Control Room', 35, 19, 2, '08:00–17:00');
  }

  const secCount = (
    db.prepare('SELECT COUNT(*) as c FROM SECURITY_EVENTS').get() as { c: number }
  ).c;
  if (secCount === 0) {
    const insS = db.prepare(
      `INSERT INTO SECURITY_EVENTS (facility_id, zone_name, event_type, camera_or_badge, severity, details, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insS.run(
      'FAC-001',
      'Floor 2 Mechanical Riser Door',
      'Unauthorized Badge Tailgate Attempt',
      'BADGE-RDR-204 / CAM-07',
      'HIGH',
      'Unregistered visitor badge swipe denied twice at restricted HVAC mechanical corridor.',
      '2026-11-13 13:42:18'
    );
    insS.run(
      'FAC-001',
      'Loading Dock East Gate',
      'CCTV Loitering Anomaly (>6 mins)',
      'CAM-EXT-03',
      'MEDIUM',
      'Computer vision perimeter agent detected stationary vehicle near chiller intake louver.',
      '2026-11-13 14:11:05'
    );
    insS.run(
      'FAC-002',
      'Substation Switchgear Room',
      'After-Hours Door Propped Open',
      'DOOR-SWG-01',
      'CRITICAL',
      'Magnetic contact held open 94s beyond badge clearance window.',
      '2026-11-13 05:19:40'
    );
  }

  const costCount = (
    db.prepare('SELECT COUNT(*) as c FROM COST_REPORTS').get() as { c: number }
  ).c;
  if (costCount === 0) {
    const insC = db.prepare(
      `INSERT INTO COST_REPORTS
       (facility_id, monthly_savings_usd, cost_reduction_pct, peak_tariff_avoided_usd, cross_agent_roi_pct, ai_optimization_summary)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insC.run(
      'FAC-001',
      4704.0,
      12.4,
      1890.0,
      340.0,
      'Autonomous pre-cooling, TOU chiller staging (CHW-02 -12%), and DALI daylight harvesting delivered ₹4,704/mo net utility savings.'
    );
    insC.run(
      'FAC-002',
      2910.0,
      14.1,
      1120.0,
      295.0,
      'Smart chiller scheduling and fan speed tuning cut peak electricity costs by 14.1%.'
    );
  } else {
    db.prepare(
      `UPDATE COST_REPORTS
       SET ai_optimization_summary = 'Smart chiller scheduling and fan speed tuning cut peak electricity costs by 14.1%.'
       WHERE facility_id = 'FAC-002' AND ai_optimization_summary LIKE '%water%'`
    ).run();
    db.prepare(
      `UPDATE COST_REPORTS
       SET ai_optimization_summary = REPLACE(ai_optimization_summary, '$', '₹')
       WHERE ai_optimization_summary LIKE '%$%'`
    ).run();
  }

  const alertCount = (
    db.prepare('SELECT COUNT(*) as c FROM ALERTS').get() as { c: number }
  ).c;
  if (alertCount === 0) {
    const insA = db.prepare(
      `INSERT INTO ALERTS (alert_id, facility_id, department_type, title, severity, asset_or_zone, metric_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insA.run(
      'ALT-1042',
      'FAC-001',
      'ENERGY',
      'Zone B Cooling Power Spike (2:30 PM)',
      'CRITICAL',
      'Zone B · VAV-B-04',
      '452 kW (+18% higher than 382 kW normal)',
      now
    );
    insA.run(
      'REC-041',
      'FAC-001',
      'ENERGY',
      'Afternoon Chiller #2 Power Saving Tip (2 PM–4 PM)',
      'MEDIUM',
      'Cooling Plant · Chiller #2',
      'Lower cooling by 12% to save ₹42/day',
      now
    );
    insA.run(
      'ALT-2041',
      'FAC-002',
      'ENERGY',
      'Building B Afternoon Cooling Load Watch',
      'MEDIUM',
      'North Annex · Main Chiller',
      '318 kW peak · Normal cooling schedule active',
      now
    );
    insA.run(
      'ALT-3018',
      'FAC-003',
      'ENERGY',
      'Building C Lab Lighting Auto-Dimming Active',
      'LOW',
      'East Lab · Floor 1 Lights',
      '264 kW peak · Saving 16% on daytime lights',
      now
    );
  } else {
    db.prepare(`DELETE FROM ALERTS WHERE alert_id IN ('ALT-1051', 'SEC-CAM-07')`).run();
    db.prepare(
      `UPDATE ALERTS
       SET title = 'Zone B Cooling Power Spike (2:30 PM)',
           metric_summary = '452 kW (+18% higher than 382 kW normal)'
       WHERE alert_id = 'ALT-1042' AND metric_summary LIKE '%Z-Score%'`
    ).run();
    const ensureAlert = (
      id: string,
      facId: string,
      title: string,
      severity: string,
      zone: string,
      summary: string
    ) => {
      const exists = db.prepare(`SELECT 1 FROM ALERTS WHERE alert_id = ?`).get(id);
      if (!exists) {
        db.prepare(
          `INSERT INTO ALERTS (alert_id, facility_id, department_type, title, severity, asset_or_zone, metric_summary, created_at)
           VALUES (?, ?, 'ENERGY', ?, ?, ?, ?, ?)`
        ).run(id, facId, title, severity, zone, summary, now);
      }
    };
    ensureAlert(
      'REC-041',
      'FAC-001',
      'Afternoon Chiller #2 Power Saving Tip (2 PM–4 PM)',
      'MEDIUM',
      'Cooling Plant · Chiller #2',
      'Lower cooling by 12% to save ₹42/day'
    );
    db.prepare(
      `UPDATE ALERTS
       SET metric_summary = REPLACE(metric_summary, '$', '₹')
       WHERE metric_summary LIKE '%$%'`
    ).run();
    ensureAlert(
      'ALT-2041',
      'FAC-002',
      'Building B Afternoon Cooling Load Watch',
      'MEDIUM',
      'North Annex · Main Chiller',
      '318 kW peak · Normal cooling schedule active'
    );
    ensureAlert(
      'ALT-3018',
      'FAC-003',
      'Building C Lab Lighting Auto-Dimming Active',
      'LOW',
      'East Lab · Floor 1 Lights',
      '264 kW peak · Saving 16% on daytime lights'
    );
  }

  const logCount = (
    db.prepare('SELECT COUNT(*) as c FROM NOTIFICATION_LOGS').get() as { c: number }
  ).c;
  if (logCount === 0) {
    const insL = db.prepare(
      `INSERT INTO NOTIFICATION_LOGS
       (facility_id, recipient_email, recipient_name, department_type, payload_type, subject, status, delivery_mode, rendered_html, attachment_name, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insL.run(
      'FAC-001',
      'elena.rostova@facilityops.io',
      'Elena Rostova',
      'ENERGY',
      'ALERT',
      'High Power Alert: Zone B Cooling Spike (452 kW / +18%) — Building A',
      'SENT',
      'SANDBOX',
      '<div style="font-family:sans-serif;padding:20px;"><h2>High Power Alert — Building A</h2><p>Zone B cooling unit VAV-B-04 jumped to 452 kW at 2:30 PM (+18% above normal). Lowering cooling by 12% fixes this right away.</p></div>',
      null,
      now
    );
  }
}

export function listFacilities(): FacilityRecord[] {
  return db
    .prepare('SELECT * FROM FACILITIES ORDER BY facility_id ASC')
    .all() as FacilityRecord[];
}

export function getFacility(facilityId: string): FacilityRecord | undefined {
  return db
    .prepare('SELECT * FROM FACILITIES WHERE facility_id = ?')
    .get(facilityId) as FacilityRecord | undefined;
}

function mapHeadRow(row: Record<string, unknown>): DepartmentHeadRecord {
  return {
    head_id: Number(row.head_id),
    facility_id: String(row.facility_id),
    department_type: String(row.department_type) as DepartmentType,
    head_name: String(row.head_name),
    email_address: String(row.email_address),
    role_title: String(row.role_title),
    notify_on_critical_alerts: Boolean(row.notify_on_critical_alerts),
    auto_send_scheduled_reports: Boolean(row.auto_send_scheduled_reports),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function listDepartmentHeads(facilityId?: string): DepartmentHeadRecord[] {
  const rows = facilityId
    ? (db
        .prepare(
          'SELECT * FROM DEPARTMENT_HEADS WHERE facility_id = ? ORDER BY department_type ASC, head_id ASC'
        )
        .all(facilityId) as Record<string, unknown>[])
    : (db
        .prepare(
          'SELECT * FROM DEPARTMENT_HEADS ORDER BY facility_id ASC, department_type ASC, head_id ASC'
        )
        .all() as Record<string, unknown>[]);
  return rows.map(mapHeadRow);
}

export function getDepartmentHeadById(headId: number): DepartmentHeadRecord | undefined {
  const row = db
    .prepare('SELECT * FROM DEPARTMENT_HEADS WHERE head_id = ?')
    .get(headId) as Record<string, unknown> | undefined;
  return row ? mapHeadRow(row) : undefined;
}

export function createDepartmentHead(input: {
  facility_id: string;
  department_type: DepartmentType;
  head_name: string;
  email_address: string;
  role_title: string;
  notify_on_critical_alerts?: boolean;
  auto_send_scheduled_reports?: boolean;
}): DepartmentHeadRecord {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO DEPARTMENT_HEADS
       (facility_id, department_type, head_name, email_address, role_title, notify_on_critical_alerts, auto_send_scheduled_reports, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.facility_id,
      input.department_type,
      input.head_name.trim(),
      input.email_address.trim(),
      input.role_title.trim(),
      input.notify_on_critical_alerts === false ? 0 : 1,
      input.auto_send_scheduled_reports === false ? 0 : 1,
      now,
      now
    );
  return getDepartmentHeadById(Number(info.lastInsertRowid))!;
}

export function updateDepartmentHead(
  headId: number,
  updates: Partial<{
    facility_id: string;
    department_type: DepartmentType;
    head_name: string;
    email_address: string;
    role_title: string;
    notify_on_critical_alerts: boolean;
    auto_send_scheduled_reports: boolean;
  }>
): DepartmentHeadRecord | undefined {
  const existing = getDepartmentHeadById(headId);
  if (!existing) return undefined;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE DEPARTMENT_HEADS
     SET facility_id = ?,
         department_type = ?,
         head_name = ?,
         email_address = ?,
         role_title = ?,
         notify_on_critical_alerts = ?,
         auto_send_scheduled_reports = ?,
         updated_at = ?
     WHERE head_id = ?`
  ).run(
    updates.facility_id ?? existing.facility_id,
    updates.department_type ?? existing.department_type,
    (updates.head_name ?? existing.head_name).trim(),
    (updates.email_address ?? existing.email_address).trim(),
    (updates.role_title ?? existing.role_title).trim(),
    (updates.notify_on_critical_alerts ?? existing.notify_on_critical_alerts) ? 1 : 0,
    (updates.auto_send_scheduled_reports ?? existing.auto_send_scheduled_reports) ? 1 : 0,
    now,
    headId
  );

  return getDepartmentHeadById(headId);
}

export function deleteDepartmentHead(headId: number): boolean {
  const info = db.prepare('DELETE FROM DEPARTMENT_HEADS WHERE head_id = ?').run(headId);
  return info.changes > 0;
}

export function findDepartmentHeadForRouting(
  facilityId: string,
  departmentType: DepartmentType
): DepartmentHeadRecord | undefined {
  const exact = db
    .prepare(
      'SELECT * FROM DEPARTMENT_HEADS WHERE facility_id = ? AND department_type = ? ORDER BY head_id ASC LIMIT 1'
    )
    .get(facilityId, departmentType) as Record<string, unknown> | undefined;
  if (exact) return mapHeadRow(exact);

  const fallback = db
    .prepare(
      'SELECT * FROM DEPARTMENT_HEADS WHERE department_type = ? ORDER BY head_id ASC LIMIT 1'
    )
    .get(departmentType) as Record<string, unknown> | undefined;
  return fallback ? mapHeadRow(fallback) : undefined;
}

export function findDepartmentHeadsForRouting(
  facilityId: string,
  departmentType: DepartmentType
): DepartmentHeadRecord[] {
  const exact = db
    .prepare(
      'SELECT * FROM DEPARTMENT_HEADS WHERE facility_id = ? AND department_type = ? ORDER BY head_id ASC'
    )
    .all(facilityId, departmentType) as Record<string, unknown>[];
  if (exact.length > 0) return exact.map(mapHeadRow);

  const fallback = db
    .prepare(
      'SELECT * FROM DEPARTMENT_HEADS WHERE department_type = ? ORDER BY head_id ASC'
    )
    .all(departmentType) as Record<string, unknown>[];
  return fallback.map(mapHeadRow);
}

export function getDepartmentHeadsByIds(headIds: number[]): DepartmentHeadRecord[] {
  const cleanIds = Array.from(new Set(headIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (cleanIds.length === 0) return [];
  const placeholders = cleanIds.map(() => '?').join(', ');
  const rows = db
    .prepare(`SELECT * FROM DEPARTMENT_HEADS WHERE head_id IN (${placeholders}) ORDER BY head_id ASC`)
    .all(...cleanIds) as Record<string, unknown>[];
  return rows.map(mapHeadRow);
}

export function insertNotificationLog(entry: {
  facility_id: string;
  recipient_email: string;
  recipient_name: string;
  department_type: DepartmentType;
  payload_type: PayloadType;
  subject: string;
  status: 'SENT' | 'FAILED';
  delivery_mode: 'SMTP' | 'SANDBOX';
  rendered_html: string;
  attachment_name: string | null;
}): NotificationLogRecord {
  const sentAt = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO NOTIFICATION_LOGS
       (facility_id, recipient_email, recipient_name, department_type, payload_type, subject, status, delivery_mode, rendered_html, attachment_name, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.facility_id,
      entry.recipient_email,
      entry.recipient_name,
      entry.department_type,
      entry.payload_type,
      entry.subject,
      entry.status,
      entry.delivery_mode,
      entry.rendered_html,
      entry.attachment_name,
      sentAt
    );

  return db
    .prepare('SELECT * FROM NOTIFICATION_LOGS WHERE log_id = ?')
    .get(Number(info.lastInsertRowid)) as NotificationLogRecord;
}

export function listNotificationLogs(limit = 30): NotificationLogRecord[] {
  return db
    .prepare('SELECT * FROM NOTIFICATION_LOGS ORDER BY log_id DESC LIMIT ?')
    .all(limit) as NotificationLogRecord[];
}

export function getFacilityAgentSnapshot(facilityId: string) {
  const facility = getFacility(facilityId) || listFacilities()[0];
  const resolvedId = facility.facility_id;

  const energy = db
    .prepare('SELECT * FROM ENERGY_USAGE WHERE facility_id = ? ORDER BY usage_id DESC LIMIT 1')
    .get(resolvedId) as Record<string, unknown> | undefined;

  const maintenance = db
    .prepare('SELECT * FROM MAINTENANCE_RECORDS WHERE facility_id = ? ORDER BY record_id ASC')
    .all(resolvedId) as Record<string, unknown>[];

  const occupancy = db
    .prepare('SELECT * FROM OCCUPANCY_RECORDS WHERE facility_id = ? ORDER BY occ_id ASC')
    .all(resolvedId) as Record<string, unknown>[];

  const security = db
    .prepare('SELECT * FROM SECURITY_EVENTS WHERE facility_id = ? ORDER BY sec_id DESC')
    .all(resolvedId) as Record<string, unknown>[];

  const cost = db
    .prepare('SELECT * FROM COST_REPORTS WHERE facility_id = ? ORDER BY cost_id DESC LIMIT 1')
    .get(resolvedId) as Record<string, unknown> | undefined;

  const alerts = db
    .prepare('SELECT * FROM ALERTS WHERE facility_id = ? ORDER BY created_at DESC')
    .all(resolvedId) as Record<string, unknown>[];

  return {
    facility,
    energy,
    maintenance,
    occupancy,
    security,
    cost,
    alerts,
  };
}

export function closeDatabase(): void {
  try {
    if (db.open) {
      db.close();
    }
  } catch {
    // Ignore close errors during shutdown
  }
}

export function insertEnterpriseAuditLog(entry: {
  request_id: string;
  actor_role: string;
  method: string;
  path: string;
  status_code: number;
  facility_id?: string | null;
  action: string;
  details?: string | null;
}): void {
  if (!db.open) return;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO M4_ENTERPRISE_AUDIT_LOGS
     (request_id, actor_role, method, path, status_code, facility_id, action, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.request_id,
    entry.actor_role,
    entry.method,
    entry.path,
    entry.status_code,
    entry.facility_id ?? null,
    entry.action,
    entry.details ?? null,
    createdAt
  );
}

export function listEnterpriseAuditLogs(
  limit = 50,
  facilityId?: string
): EnterpriseAuditLogRecord[] {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 50)));
  const cleanFac = facilityId?.trim();
  const rows =
    cleanFac && cleanFac.toUpperCase() !== 'ALL'
      ? (db
          .prepare(
            'SELECT * FROM M4_ENTERPRISE_AUDIT_LOGS WHERE facility_id = ? ORDER BY audit_id DESC LIMIT ?'
          )
          .all(cleanFac, safeLimit) as Record<string, unknown>[])
      : (db
          .prepare('SELECT * FROM M4_ENTERPRISE_AUDIT_LOGS ORDER BY audit_id DESC LIMIT ?')
          .all(safeLimit) as Record<string, unknown>[]);

  return rows.map((row) => ({
    audit_id: Number(row.audit_id),
    request_id: String(row.request_id),
    actor_role: String(row.actor_role),
    method: String(row.method),
    path: String(row.path),
    status_code: Number(row.status_code),
    facility_id: row.facility_id != null ? String(row.facility_id) : null,
    action: String(row.action),
    details: row.details != null ? String(row.details) : null,
    created_at: String(row.created_at),
  }));
}
