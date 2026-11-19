"""
Milestone 2 — Equipment Assets & Work Orders Database Layer
Creates ASSETS and WORK_ORDERS tables with full sensor telemetry schema,
plus seed data for 12 monitored facility assets.
"""
import sqlite3
import os
from contextlib import contextmanager
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "facilityops.db")


def get_db_connection():
    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def get_db():
    conn = get_db_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_maintenance_tables():
    """Create ASSETS and WORK_ORDERS tables for Milestone 2."""
    with get_db() as conn:
        cursor = conn.cursor()

        # ASSETS table — full equipment registry with live sensor readings
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS assets (
            asset_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            name TEXT NOT NULL,
            asset_type TEXT NOT NULL CHECK (asset_type IN (
                'Chiller', 'AHU', 'Water Pump', 'Cooling Tower',
                'Transformer', 'Elevator', 'Backup Generator'
            )),
            location TEXT NOT NULL,
            health_score REAL NOT NULL DEFAULT 100.0,
            health_tier TEXT NOT NULL DEFAULT 'Excellent' CHECK (health_tier IN (
                'Excellent', 'Good', 'Warning', 'Critical'
            )),
            status TEXT NOT NULL DEFAULT 'Operational' CHECK (status IN (
                'Operational', 'Degraded', 'Critical', 'Under Maintenance'
            )),
            vibration_mm_s REAL NOT NULL DEFAULT 0.5,
            temp_c REAL NOT NULL DEFAULT 25.0,
            pressure_psi REAL NOT NULL DEFAULT 40.0,
            runtime_hours REAL NOT NULL DEFAULT 0,
            predicted_failure_hours REAL NOT NULL DEFAULT 8760,
            active_work_order_no TEXT DEFAULT NULL,
            last_maintenance_date TEXT DEFAULT NULL,
            installed_date TEXT DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (facility_id) REFERENCES facilities(facility_id) ON DELETE CASCADE
        );
        """)

        # WORK_ORDERS table — predictive maintenance tickets
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS work_orders (
            id TEXT PRIMARY KEY,
            work_order_no TEXT NOT NULL UNIQUE,
            asset_id TEXT NOT NULL,
            asset_name TEXT NOT NULL,
            facility_id TEXT NOT NULL,
            health_tier TEXT NOT NULL,
            issue_type TEXT NOT NULL,
            predicted_failure_window TEXT NOT NULL,
            severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
            maintenance_date TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Scheduled Check' CHECK (status IN (
                'Open — Escalation Ready', 'Scheduled Check', 'In Progress', 'Resolved'
            )),
            assigned_technician TEXT DEFAULT NULL,
            estimated_cost_usd REAL DEFAULT NULL,
            downtime_avoided_hours REAL DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (asset_id) REFERENCES assets(asset_id) ON DELETE CASCADE,
            FOREIGN KEY (facility_id) REFERENCES facilities(facility_id) ON DELETE CASCADE
        );
        """)

        # SENSOR_READINGS table — historical sensor telemetry for trend analysis
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS sensor_readings (
            reading_id INTEGER PRIMARY KEY AUTOINCREMENT,
            asset_id TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            vibration_mm_s REAL NOT NULL,
            temp_c REAL NOT NULL,
            pressure_psi REAL NOT NULL,
            power_kw REAL DEFAULT NULL,
            is_anomaly INTEGER DEFAULT 0,
            anomaly_type TEXT DEFAULT NULL,
            FOREIGN KEY (asset_id) REFERENCES assets(asset_id) ON DELETE CASCADE
        );
        """)


def seed_assets():
    """Seed 12 monitored equipment assets matching the frontend data."""
    with get_db() as conn:
        cursor = conn.cursor()

        count = cursor.execute("SELECT COUNT(*) FROM assets").fetchone()[0]
        if count > 0:
            return  # Already seeded

        now = datetime.now().isoformat()
        assets = [
            ("AST-CHW-02-MTR", "FAC-001", "Chiller #2 Motor Fan (CHW-02)", "Chiller",
             "Floor 4 — Chiller Plant Room", 42, "Critical", "Critical",
             4.6, 84.2, 62.0, 8940, 24, "WO-1089"),
            ("AST-VAV-B04", "FAC-001", "Zone B Cooling Unit (VAV-B-04)", "AHU",
             "Floor 2 — Zone B Main Office", 58, "Warning", "Degraded",
             2.4, 24.8, 44.5, 6420, 96, "WO-1092"),
            ("AST-PMP-04", "FAC-001", "Cooling Circulation Pump #4", "Water Pump",
             "Basement — Pump Station B", 64, "Warning", "Degraded",
             4.6, 68.5, 58.0, 7210, 168, "WO-1095"),
            ("AST-CHW-01", "FAC-001", "Chiller #1 Main Cooling Unit", "Chiller",
             "Floor 4 — Primary Loop", 94, "Excellent", "Operational",
             0.8, 6.8, 45.0, 4210, 4320, "WO-1051"),
            ("AST-CHW-02", "FAC-001", "Chiller #2 Cooling Unit", "Chiller",
             "Floor 4 — Secondary Loop", 86, "Good", "Operational",
             1.4, 7.2, 48.0, 5120, 2160, "WO-1074"),
            ("AST-AHU-01", "FAC-001", "Air Handling Unit AHU-01", "AHU",
             "Floor 1 — North Wing", 95, "Excellent", "Operational",
             0.6, 21.0, 38.0, 3800, 5000, None),
            ("AST-AHU-02", "FAC-001", "Air Handling Unit AHU-02", "AHU",
             "Floor 2 — Core Workspace", 82, "Good", "Operational",
             1.2, 22.4, 40.0, 5400, 1800, None),
            ("AST-PMP-01", "FAC-001", "Primary Chilled Water Pump #1", "Water Pump",
             "Basement — Pump Station A", 92, "Excellent", "Operational",
             0.9, 38.0, 52.0, 4600, 3500, None),
            ("AST-CTW-01", "FAC-001", "Induced Draft Cooling Tower Cell A", "Cooling Tower",
             "Rooftop — West Bay", 78, "Good", "Operational",
             1.6, 28.5, 32.0, 6200, 1200, None),
            ("AST-TRF-01", "FAC-001", "Primary Step-Down Transformer 2.5 MVA", "Transformer",
             "Substation Bay 1", 98, "Excellent", "Operational",
             0.2, 58.0, 15.0, 12400, 8760, None),
            ("AST-GEN-01", "FAC-001", "Emergency Backup Diesel Generator 1250 kVA", "Backup Generator",
             "Exterior Generator Enclosure", 96, "Excellent", "Operational",
             0.4, 45.0, 28.0, 420, 6500, None),
            ("AST-ELV-01", "FAC-001", "High-Speed Traction Passenger Elevator #1", "Elevator",
             "Core Shaftway 1", 90, "Excellent", "Operational",
             0.7, 34.0, 0, 7800, 3200, None),
        ]

        insert_sql = """
        INSERT INTO assets (
            asset_id, facility_id, name, asset_type, location,
            health_score, health_tier, status,
            vibration_mm_s, temp_c, pressure_psi, runtime_hours,
            predicted_failure_hours, active_work_order_no, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """

        for a in assets:
            cursor.execute(insert_sql, (*a, now, now))


def seed_work_orders():
    """Seed 5 predictive maintenance work orders."""
    with get_db() as conn:
        cursor = conn.cursor()

        count = cursor.execute("SELECT COUNT(*) FROM work_orders").fetchone()[0]
        if count > 0:
            return

        now = datetime.now().isoformat()
        orders = [
            ("wo-1", "WO-1089", "AST-CHW-02-MTR", "Chiller #2 Fan Motor (CHW-02)",
             "FAC-001", "Critical", "Fan motor bearing vibration anomaly (4.6 mm/s vs 1.8 normal)",
             "18–36 Hours", "CRITICAL", "2026-11-20", "Open — Escalation Ready",
             "Marcus Vance (Lead Tech)", 850, 48),
            ("wo-2", "WO-1092", "AST-VAV-B04", "Zone B Cooling Unit (VAV-B-04)",
             "FAC-001", "Warning", "Cooling valve stuck open at 88% actuator feedback",
             "3–5 Days", "HIGH", "2026-11-21", "Scheduled Check",
             "Sarah Jenkins", 320, 18),
            ("wo-3", "WO-1095", "AST-PMP-04", "Cooling Circulation Pump #4",
             "FAC-001", "Warning", "Impeller cavitation & bearing vibration elevated (4.6 mm/s)",
             "7–10 Days", "MEDIUM", "2026-11-24", "Scheduled Check",
             "David O'Connor", 540, 24),
            ("wo-4", "WO-1074", "AST-CHW-02", "Chiller #2 Cooling Unit",
             "FAC-001", "Good", "Refrigerant pressure sensor calibration check",
             "Healthy (>90 Days)", "LOW", "2026-11-28", "Scheduled Check",
             "Marcus Vance", 180, 8),
            ("wo-5", "WO-1051", "AST-CHW-01", "Chiller #1 Main Cooling Unit",
             "FAC-001", "Excellent", "Routine quarterly lube & harmonic balance check",
             "Healthy (>180 Days)", "LOW", "2026-12-05", "In Progress",
             "Elena Chen", 220, 12),
        ]

        insert_sql = """
        INSERT INTO work_orders (
            id, work_order_no, asset_id, asset_name, facility_id, health_tier,
            issue_type, predicted_failure_window, severity, maintenance_date,
            status, assigned_technician, estimated_cost_usd, downtime_avoided_hours,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """

        for o in orders:
            cursor.execute(insert_sql, (*o, now, now))


# ─── CRUD Functions ──────────────────────────────────────────────────

def list_assets(facility_id="FAC-001", health_tier=None):
    """List all assets, optionally filtered by facility or health tier."""
    is_all = (facility_id or "").upper() == "ALL"
    with get_db() as conn:
        if is_all:
            if health_tier:
                rows = conn.execute(
                    "SELECT * FROM assets WHERE health_tier = ? ORDER BY health_score ASC",
                    (health_tier,)
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM assets ORDER BY health_score ASC"
                ).fetchall()
        elif health_tier:
            rows = conn.execute(
                "SELECT * FROM assets WHERE facility_id = ? AND health_tier = ? ORDER BY health_score ASC",
                (facility_id, health_tier)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM assets WHERE facility_id = ? ORDER BY health_score ASC",
                (facility_id,)
            ).fetchall()
        return [dict(r) for r in rows]


def get_asset(asset_id):
    """Get a single asset by ID."""
    with get_db() as conn:
        row = conn.execute("SELECT * FROM assets WHERE asset_id = ?", (asset_id,)).fetchone()
        return dict(row) if row else None


def update_asset(asset_id, updates: dict):
    """Update an asset's fields."""
    allowed = [
        "health_score", "health_tier", "status", "vibration_mm_s",
        "temp_c", "pressure_psi", "runtime_hours", "predicted_failure_hours",
        "active_work_order_no"
    ]
    sets = []
    values = []
    for key, val in updates.items():
        if key in allowed:
            sets.append(f"{key} = ?")
            values.append(val)

    if not sets:
        return None

    sets.append("updated_at = ?")
    values.append(datetime.now().isoformat())
    values.append(asset_id)

    with get_db() as conn:
        conn.execute(f"UPDATE assets SET {', '.join(sets)} WHERE asset_id = ?", values)
        return get_asset(asset_id)


def list_work_orders(facility_id="FAC-001", status=None):
    """List work orders, optionally filtered by facility or status."""
    is_all = (facility_id or "").upper() == "ALL"
    with get_db() as conn:
        if is_all:
            if status:
                rows = conn.execute(
                    "SELECT * FROM work_orders WHERE status = ? ORDER BY created_at DESC",
                    (status,)
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM work_orders ORDER BY created_at DESC"
                ).fetchall()
        elif status:
            rows = conn.execute(
                "SELECT * FROM work_orders WHERE facility_id = ? AND status = ? ORDER BY created_at DESC",
                (facility_id, status)
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM work_orders WHERE facility_id = ? ORDER BY created_at DESC",
                (facility_id,)
            ).fetchall()
        return [dict(r) for r in rows]


def get_work_order(work_order_no):
    """Get a single work order by its number."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM work_orders WHERE work_order_no = ?", (work_order_no,)
        ).fetchone()
        return dict(row) if row else None


def update_work_order_status(work_order_no, new_status, technician=None):
    """Update a work order's status (dispatch, resolve, etc.)."""
    now = datetime.now().isoformat()
    with get_db() as conn:
        if technician:
            conn.execute(
                "UPDATE work_orders SET status = ?, assigned_technician = ?, updated_at = ? WHERE work_order_no = ?",
                (new_status, technician, now, work_order_no)
            )
        else:
            conn.execute(
                "UPDATE work_orders SET status = ?, updated_at = ? WHERE work_order_no = ?",
                (new_status, now, work_order_no)
            )
        return get_work_order(work_order_no)


def create_work_order(asset_id, issue_type, severity="HIGH", maintenance_date=None,
                      assigned_technician="Marcus Vance (Lead Tech)", estimated_cost_inr=16500.0,
                      downtime_avoided_hours=None, predicted_failure_window=None):
    """Create a new predictive maintenance work order in SQLite."""
    import uuid
    asset = get_asset(asset_id)
    if not asset:
        return None
    now = datetime.now().isoformat()
    work_order_no = f"WO-{uuid.uuid4().hex[:4].upper()}"
    maint_date = maintenance_date or datetime.now().strftime("%Y-%m-%d")
    window = predicted_failure_window or f"{int(asset.get('predicted_failure_hours', 72))}h"
    avoided = downtime_avoided_hours if downtime_avoided_hours is not None else (24.0 if severity == "CRITICAL" else 14.0)
    status = "Open — Escalation Ready" if severity == "CRITICAL" else "Scheduled Check"
    wo_id = f"wo-{uuid.uuid4().hex[:8]}"
    with get_db() as conn:
        conn.execute(
            """INSERT INTO work_orders
               (id, work_order_no, asset_id, asset_name, facility_id, health_tier,
                issue_type, predicted_failure_window, severity, maintenance_date,
                status, assigned_technician, estimated_cost_usd, downtime_avoided_hours,
                created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                wo_id, work_order_no, asset["asset_id"], asset["name"], asset["facility_id"],
                asset["health_tier"], issue_type, window, severity, maint_date,
                status, assigned_technician, round(float(estimated_cost_inr) / 85.0, 2),
                avoided, now, now
            )
        )
        conn.execute(
            "UPDATE assets SET active_work_order_no = ?, updated_at = ? WHERE asset_id = ?",
            (work_order_no, now, asset["asset_id"])
        )
        return get_work_order(work_order_no)


def insert_sensor_reading(asset_id, vibration, temp, pressure, power_kw=None, is_anomaly=0, anomaly_type=None):
    """Record a sensor reading for historical trend analysis."""
    now = datetime.now().isoformat()
    with get_db() as conn:
        conn.execute(
            """INSERT INTO sensor_readings
               (asset_id, timestamp, vibration_mm_s, temp_c, pressure_psi, power_kw, is_anomaly, anomaly_type)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (asset_id, now, vibration, temp, pressure, power_kw, is_anomaly, anomaly_type)
        )


def get_sensor_history(asset_id, limit=336):
    """Get recent sensor readings for an asset (default: 14 days at 1hr intervals = 336)."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM sensor_readings WHERE asset_id = ? ORDER BY timestamp DESC LIMIT ?",
            (asset_id, limit)
        ).fetchall()
        return [dict(r) for r in rows]
