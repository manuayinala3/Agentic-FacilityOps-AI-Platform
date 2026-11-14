import sqlite3
import os
from contextlib import contextmanager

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

def init_db():
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. FACILITIES table (matches PDF Schema Section 9)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS facilities (
            facility_id TEXT PRIMARY KEY,
            facility_name TEXT NOT NULL,
            facility_type TEXT NOT NULL,
            location TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        """)

        # 2. ENERGY_USAGE table (matches PDF Schema Section 9 + sub-metering)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS energy_usage (
            energy_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            electricity_usage REAL NOT NULL, -- Total kWh
            water_usage REAL NOT NULL,       -- Total Liters
            hvac_usage REAL NOT NULL,        -- kWh
            lighting_usage REAL NOT NULL,    -- kWh
            equipment_usage REAL NOT NULL,   -- kWh
            other_usage REAL NOT NULL,       -- kWh
            cost REAL NOT NULL,              -- Estimated Cost in USD
            carbon_kg REAL NOT NULL,         -- Carbon emissions in kg CO2
            is_anomaly INTEGER DEFAULT 0,    -- Ground truth / detected flag (0 or 1)
            anomaly_type TEXT DEFAULT NULL,  -- Description if anomaly
            FOREIGN KEY(facility_id) REFERENCES facilities(facility_id)
        );
        """)

        # Indexes for fast querying
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_energy_facility_time ON energy_usage(facility_id, timestamp);")

        # 3. ALERTS table (matches PDF Schema Section 9 + incident deep-dive fields)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS alerts (
            alert_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            alert_type TEXT NOT NULL,
            severity TEXT NOT NULL, -- Low, Medium, High, Critical
            message TEXT NOT NULL,
            sensor_tag TEXT DEFAULT 'MTR-MAIN-01',
            confidence_score INTEGER DEFAULT 92,
            deviation TEXT DEFAULT '+3.1σ baseline deviation',
            diagnosis TEXT DEFAULT 'Sensor signature abnormal',
            remediation_action TEXT DEFAULT NULL,
            created_at TEXT NOT NULL,
            status TEXT DEFAULT 'ACTIVE', -- ACTIVE, ACKNOWLEDGED, RESOLVED
            FOREIGN KEY(facility_id) REFERENCES facilities(facility_id)
        );
        """)

        # 4. ENERGY_RECOMMENDATIONS table (for Agentic recommendations)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS energy_recommendations (
            rec_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            title TEXT NOT NULL,
            category TEXT NOT NULL, -- HVAC, Lighting, BaseLoad, Water
            impact_level TEXT NOT NULL, -- High, Medium, Low
            description TEXT NOT NULL,
            estimated_monthly_savings_usd REAL NOT NULL,
            estimated_carbon_reduction_pct REAL NOT NULL,
            status TEXT DEFAULT 'PENDING', -- PENDING, APPLIED, DISMISSED
            created_at TEXT NOT NULL,
            FOREIGN KEY(facility_id) REFERENCES facilities(facility_id)
        );
        """)

        # 5. AUDIT_LOGS table (Production compliance & activity audit trail)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS audit_logs (
            log_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            actor TEXT NOT NULL, -- Energy Agent, Site Ops Engineer, BMS Gateway
            action TEXT NOT NULL,
            details TEXT NOT NULL,
            category TEXT NOT NULL, -- REMEDIATION, OPTIMIZATION, DISPATCH, SYSTEM
            created_at TEXT NOT NULL,
            FOREIGN KEY(facility_id) REFERENCES facilities(facility_id)
        );
        """)

        # 6. NOTIFICATION_CHANNELS table (Production alert dispatch settings)
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notification_channels (
            channel_id TEXT PRIMARY KEY,
            channel_name TEXT NOT NULL,
            target TEXT NOT NULL,
            is_enabled INTEGER DEFAULT 1,
            min_severity TEXT DEFAULT 'HIGH'
        );
        """)

        # 7. DEPARTMENT_HEADS table — email directory for AI agent routing
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS department_heads (
            head_id TEXT PRIMARY KEY,
            facility_id TEXT NOT NULL,
            department_type TEXT NOT NULL,
            head_name TEXT NOT NULL,
            email_address TEXT NOT NULL,
            role_title TEXT NOT NULL,
            notify_on_critical_alerts INTEGER DEFAULT 1,
            auto_send_scheduled_reports INTEGER DEFAULT 1,
            is_active INTEGER DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY(facility_id) REFERENCES facilities(facility_id)
        );
        """)
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_dept_heads_facility ON department_heads(facility_id, department_type);")

        # 8. NOTIFICATION_LOGS table — immutable dispatch audit trail
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS notification_logs (
            log_id TEXT PRIMARY KEY,
            facility_id TEXT DEFAULT 'FAC-001',
            recipient_email TEXT NOT NULL,
            department_type TEXT NOT NULL,
            payload_type TEXT NOT NULL,
            subject TEXT NOT NULL,
            status TEXT NOT NULL,
            error_message TEXT DEFAULT NULL,
            sent_at TEXT NOT NULL
        );
        """)

        # Seed initial sample facility if empty
        cursor.execute("SELECT COUNT(*) as count FROM facilities;")
        if cursor.fetchone()["count"] == 0:
            cursor.executemany("""
            INSERT INTO facilities (facility_id, facility_name, facility_type, location)
            VALUES (?, ?, ?, ?)
            """, [
                ("FAC-001", "Building A — Main Office", "Corporate Office", "Palo Alto, CA"),
                ("FAC-002", "Building B — North Annex", "Operations & Utility Annex", "Palo Alto, CA"),
                ("FAC-003", "Building C — East Lab", "Engineering & R&D Lab", "Palo Alto, CA")
            ])
            print("Seeded default facilities.")

        # Seed Department Heads if table is empty
        cursor.execute("SELECT COUNT(*) as count FROM department_heads;")
        if cursor.fetchone()["count"] == 0:
            from datetime import datetime
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            dept_heads = [
                ("DH-001", "FAC-001", "ENERGY",         "Dr. Priya Sharma",    "priya.sharma@facilityops.ai",    "Chief Energy & Sustainability Officer", 1, 1, 1, now, now),
                ("DH-002", "FAC-001", "MAINTENANCE",     "Marcus Reynolds",     "m.reynolds@facilityops.ai",      "Head of Facility Maintenance",          1, 1, 1, now, now),
                ("DH-003", "FAC-001", "SECURITY",        "Lt. Chen Wei",        "c.wei@facilityops.ai",           "Chief Security Officer",                1, 1, 1, now, now),
                ("DH-004", "FAC-001", "OCCUPANCY",       "Sarah O'Brien",       "s.obrien@facilityops.ai",        "Occupancy & Workplace Director",        1, 1, 1, now, now),
                ("DH-005", "FAC-001", "EXECUTIVE_COST",  "James Worthington",   "j.worthington@facilityops.ai",   "Facility Director & VP Operations",     1, 1, 1, now, now),
                ("DH-006", "FAC-002", "ENERGY",          "Dr. Aisha Ndiaye",    "a.ndiaye@apexhealth.ai",         "Energy Manager – Healthcare Campus",    1, 1, 1, now, now),
                ("DH-007", "FAC-002", "MAINTENANCE",     "Ravi Patel",          "r.patel@apexhealth.ai",          "Head of Clinical Facilities",           1, 1, 1, now, now),
            ]
            cursor.executemany("""
            INSERT INTO department_heads
            (head_id, facility_id, department_type, head_name, email_address, role_title,
             notify_on_critical_alerts, auto_send_scheduled_reports, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, dept_heads)
            print("Seeded default department heads.")

if __name__ == "__main__":
    init_db()
    print("Database initialized successfully at:", DB_PATH)
