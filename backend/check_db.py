from app.database import get_db

with get_db() as conn:
    cur = conn.cursor()

    # 1. Check all tables
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;")
    tables = [r["name"] for r in cur.fetchall()]
    print("DB Tables:", tables)

    # 2. Record counts per table
    for t in tables:
        cur.execute(f"SELECT COUNT(*) as c FROM {t};")
        print(f"  {t}: {cur.fetchone()['c']} rows")

    # 3. Indexes
    cur.execute("SELECT name FROM sqlite_master WHERE type='index';")
    indexes = [r["name"] for r in cur.fetchall()]
    print("Indexes:", indexes)

    # 4. Anomaly type distribution
    cur.execute("SELECT anomaly_type, COUNT(*) as cnt FROM energy_usage GROUP BY anomaly_type ORDER BY cnt DESC;")
    print("Anomaly type distribution:")
    for r in cur.fetchall():
        print(f"  {r['anomaly_type']}: {r['cnt']}")

    # 5. Alert severity distribution
    cur.execute("SELECT severity, COUNT(*) as cnt FROM alerts GROUP BY severity;")
    print("Alert severities:", {r["severity"]: r["cnt"] for r in cur.fetchall()})

    # 6. Recommendation status check
    cur.execute("SELECT status, COUNT(*) as cnt FROM energy_recommendations GROUP BY status;")
    print("Recommendation statuses:", {r["status"]: r["cnt"] for r in cur.fetchall()})

    # 7. Sample latest 3 telemetry rows
    cur.execute("SELECT timestamp, electricity_usage, water_usage, is_anomaly, anomaly_type FROM energy_usage ORDER BY timestamp DESC LIMIT 3;")
    print("Latest 3 telemetry records:")
    for r in cur.fetchall():
        print(f"  {r['timestamp']} | elec={r['electricity_usage']} kWh | water={r['water_usage']} L | anomaly={r['is_anomaly']} ({r['anomaly_type']})")

print("\n✅ DB integrity check complete.")

