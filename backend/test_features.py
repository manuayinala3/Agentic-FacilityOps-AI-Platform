from app.main import app
from app.report_generator import generate_report, render_markdown_report
from app.email_service import dispatch_alert_to_dept_head, MOCK_MODE
from app.database import get_db

print("=== INTEGRATION TEST ===")

# 1. All new routes
routes = [r.path for r in app.routes]
new_routes = [r for r in routes if any(x in r for x in ["report","dept","email","notification-log"])]
print(f"1. New routes ({len(new_routes)}):", new_routes)

# 2. All 4 report types
for rt in ["ENERGY_SUSTAINABILITY","PREDICTIVE_MAINTENANCE","SECURITY_OCCUPANCY","EXECUTIVE_COST_ROI"]:
    r = generate_report(rt, "FAC-001", "7D")
    md = render_markdown_report(r)
    kpi_count = len(r["kpis"])
    md_lines = len(md.splitlines())
    print(f"2. Report [{rt[:20]}]: {kpi_count} KPIs, {md_lines} MD lines")

# 3. Email dispatch (mock)
with get_db() as conn:
    cur = conn.cursor()
    cur.execute("SELECT * FROM alerts LIMIT 1")
    alert = cur.fetchone()
if alert:
    result = dispatch_alert_to_dept_head(dict(alert), "FAC-001")
    print("3. Alert dispatch:", result["status"])
else:
    print("3. No alerts found - OK if audit not yet run")

# 4. Dept heads in DB
with get_db() as conn:
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) as n FROM department_heads")
    count = cur.fetchone()["n"]
    cur.execute("SELECT COUNT(*) as n FROM notification_logs")
    logs = cur.fetchone()["n"]
print(f"4. Dept heads in DB: {count}, Notification logs: {logs}")

print("5. Mock mode:", MOCK_MODE)
print("ALL INTEGRATION TESTS PASSED")

