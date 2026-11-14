import os
import sys

from app.main import (
    serve_dashboard,
    get_facilities,
    get_energy_kpis,
    get_energy_distribution,
    get_live_reading,
    get_active_alerts,
    get_recommendations,
    get_evaluation
)

def test_routes():
    print("1. Dashboard Route:", serve_dashboard())
    
    facs = get_facilities()
    print(f"2. Facilities: {[f['facility_name'] for f in facs['facilities']]}")
    
    kpis = get_energy_kpis("FAC-001")
    print(f"3. KPIs: Total {kpis['total_energy_mwh']} MWh | Savings: ${kpis['cost_savings_usd']} | Efficiency: {kpis['efficiency_score_pct']}% | Carbon: {kpis['carbon_reduction_pct']}%")
    
    dist = get_energy_distribution("FAC-001")
    print(f"4. Distribution: HVAC {dist['hvac_pct']}% | Lighting {dist['lighting_pct']}% | Equipment {dist['equipment_pct']}% | Other {dist['other_pct']}%")
    
    live = get_live_reading("FAC-001")
    print(f"5. Latest Telemetry: {live['live_reading']['timestamp']} - {live['live_reading']['electricity_usage']} kWh")
    
    alerts = get_active_alerts("FAC-001")
    print(f"6. Active Alerts Count: {len(alerts['alerts'])}")
    if alerts['alerts']:
        print(f"   Example Alert: [{alerts['alerts'][0]['severity']}] {alerts['alerts'][0]['message']}")
        
    recs = get_recommendations("FAC-001")
    print(f"7. Recommendations Count: {len(recs['recommendations'])}")
    for r in recs['recommendations']:
        print(f"   • {r['title']} [Est. Savings: ${r['estimated_monthly_savings_usd']}/mo, Carbon: -{r['estimated_carbon_reduction_pct']}%]")
        
    eval_res = get_evaluation("FAC-001")
    print(f"8. Anomaly Accuracy Benchmark: {eval_res['accuracy']}% (Requirement: >= 85.0%)")
    assert eval_res['accuracy'] >= 85.0, "Accuracy below target!"
    
    print("\n🎉 ALL BACKEND ROUTE HANDLERS AND ML BENCHMARKS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_routes()
