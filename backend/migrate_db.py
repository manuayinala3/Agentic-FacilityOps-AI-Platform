import sqlite3
from app.database import init_db, get_db

def run_migration():
    init_db()
    with get_db() as conn:
        cur = conn.cursor()
        
        # 1. Migration for alerts table
        cur.execute("PRAGMA table_info(alerts);")
        cols = [r[1] for r in cur.fetchall()]
        
        new_cols = [
            ("sensor_tag", "TEXT DEFAULT 'MTR-MAIN-01'"),
            ("confidence_score", "INTEGER DEFAULT 92"),
            ("deviation", "TEXT DEFAULT '+3.1σ baseline deviation'"),
            ("diagnosis", "TEXT DEFAULT 'Sensor signature abnormal'"),
            ("remediation_action", "TEXT DEFAULT NULL")
        ]
        
        for col_name, col_def in new_cols:
            if col_name not in cols:
                cur.execute(f"ALTER TABLE alerts ADD COLUMN {col_name} {col_def};")
                print(f"Added column {col_name} to alerts")

        # 2. Seed notification channels
        cur.execute("SELECT COUNT(*) as c FROM notification_channels;")
        if cur.fetchone()['c'] == 0:
            cur.executemany("""
            INSERT INTO notification_channels (channel_id, channel_name, target, is_enabled, min_severity)
            VALUES (?, ?, ?, ?, ?);
            """, [
                ('CH-EMAIL', 'Facility Ops Email Dispatch', 'ops-team@facilityops.enterprise.internal', 1, 'HIGH'),
                ('CH-SMS', 'Emergency On-Call SMS', '+1 (555) 019-2834 (Lead Engineer)', 1, 'CRITICAL'),
                ('CH-SLACK', 'Slack / Teams #bms-alerts Webhook', '#bms-facility-critical', 1, 'MEDIUM')
            ])
            print("Seeded notification channels.")

        # 3. Seed initial audit log
        cur.execute("SELECT COUNT(*) as c FROM audit_logs;")
        if cur.fetchone()['c'] == 0:
            cur.executemany("""
            INSERT INTO audit_logs (log_id, facility_id, actor, action, details, category, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?);
            """, [
                ('LOG-101', 'FAC-001', 'Energy Agent (Autonomous)', 'Dynamic Setpoint Optimization', 'Adjusted AHU-02 supply cooling setpoint +1.5°C during scheduled night setback', 'OPTIMIZATION', '2026-11-06 20:00:15'),
                ('LOG-102', 'FAC-001', 'Site Ops Engineer (J. Rivera)', 'Alert Acknowledgment', 'Acknowledged alert ALT-182 (Nocturnal water line pressure drop)', 'REMEDIATION', '2026-11-06 21:14:30'),
                ('LOG-103', 'FAC-001', 'Facility Ops Gateway', 'BACnet Auto-Sync Cycle', 'Telemetry polling synchronized across 142 digital submeters', 'SYSTEM', '2026-11-06 22:00:00'),
                ('LOG-104', 'FAC-001', 'Energy Agent (Autonomous)', 'Peak Tariff Load Shedding', 'Curtailed non-essential decorative lobby lighting ahead of peak tariff window', 'OPTIMIZATION', '2026-11-06 23:45:00')
            ])
            print("Seeded default audit logs.")

    print("DB migration and schema updates applied cleanly.")

if __name__ == "__main__":
    run_migration()

