import os
import sys

from app.database import get_db, init_db
from app.energy_agent import EnergyAgent
from app.anomaly_detector import run_evaluation

def test_direct():
    print("1. Testing DB connection...", flush=True)
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) as c FROM energy_usage;")
        count = cursor.fetchone()["c"]
        print(f"✓ Found {count} records in energy_usage.", flush=True)

    print("2. Testing Energy Agent KPIs...", flush=True)
    agent = EnergyAgent("FAC-001")
    kpis = agent.get_summary_kpis()
    print("✓ KPIs:", kpis, flush=True)

    print("3. Testing Energy Agent Distribution...", flush=True)
    dist = agent.get_energy_distribution()
    print("✓ Distribution:", dist, flush=True)

    print("4. Testing Evaluation Accuracy Benchmark...", flush=True)
    results = run_evaluation("FAC-001")
    print("✓ Benchmark Accuracy Results:", results, flush=True)
    assert results["accuracy"] >= 85.0
    print("🎉 All core services passed and verified!", flush=True)

if __name__ == "__main__":
    test_direct()

