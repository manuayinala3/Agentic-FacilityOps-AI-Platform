"""
Reseed the database with fresh 14-day telemetry ending NOW.
Run from: backend/ directory with venv active.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.simulator import seed_energy_database
from app.database import get_db
from datetime import datetime

print(f"[{datetime.now().strftime('%H:%M:%S')}] Reseeding DB with fresh 14-day telemetry ending NOW...")
count = seed_energy_database(facility_id="FAC-001", days=14)

# Verify results
with get_db() as conn:
    cur = conn.execute("SELECT MIN(timestamp), MAX(timestamp), COUNT(*) FROM energy_usage WHERE facility_id='FAC-001'")
    mn, mx, cnt = cur.fetchone()
    cur2 = conn.execute("SELECT SUM(electricity_usage), SUM(cost) FROM energy_usage WHERE facility_id='FAC-001'")
    total_kwh, total_cost = cur2.fetchone()

print(f"\n✅ DB reseeded: {cnt} records")
print(f"   Date range : {mn}  →  {mx}")
print(f"   Total kWh  : {total_kwh:,.1f} kWh  ({total_kwh/1000:.2f} MWh)")
print(f"   Total Cost : ${total_cost:,.2f}")
print(f"   AI Savings : ${total_cost*0.12:,.2f}  (12% optimization)")
print(f"\nRefresh browser → http://127.0.0.1:8000/")
