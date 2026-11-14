import random
import uuid
from datetime import datetime, timedelta
import numpy as np
from app.database import get_db, init_db

# Standard utility tariffs & emission factors
COST_PER_KWH = 0.14       # $0.14 per kWh average commercial rate
COST_PER_LITER_WATER = 0.004 # $0.004 per liter
CARBON_KG_PER_KWH = 0.385 # ~0.385 kg CO2 per kWh (commercial grid average)

def generate_telemetry_batch(facility_id="FAC-001", days=14, interval_minutes=15):
    """
    Generates realistic 15-minute interval IoT utility telemetry over N days.
    Simulates:
      - Diurnal weekday patterns (peak 08:00-18:00) vs. off-hours/weekends
      - Sub-metering proportions: HVAC ~45%, Lighting ~28%, Equipment ~18%, Other ~9%
      - Injected labeled ground-truth anomalies to test the anomaly detection engine
    """
    records = []
    end_time = datetime.now().replace(minute=0, second=0, microsecond=0)
    start_time = end_time - timedelta(days=days)
    current_time = start_time
    total_steps = int((days * 24 * 60) / interval_minutes)

    # Base facility capacity parameters (in kW for commercial building)
    base_load_kw = 45.0      # Night-time / weekend baseline
    peak_active_kw = 210.0   # Full weekday operational peak
    base_water_lpm = 8.0     # Baseline water flow (liters per minute)
    peak_water_lpm = 55.0    # Peak active daytime water flow

    # Anomaly schedules (specific day offsets and hours)
    # Anomaly 1: Night-time HVAC running at peak capacity (Days ago: 10, Hours: 01:00 - 04:30)
    # Anomaly 2: Weekend lighting system left on 100% (Days ago: 7 [Sunday], Hours: 09:00 - 19:00)
    # Anomaly 3: Severe pipe water leak (Days ago: 4, Hours: 02:00 - 11:00)
    # Anomaly 4: High voltage equipment surge (Days ago: 2, Hours: 14:15 - 15:45)
    # Anomaly 5: Off-hours HVAC thermal cycle fault (Days ago: 1, Hours: 22:00 - 03:00)

    step = 0
    while current_time <= end_time:
        hour = current_time.hour + (current_time.minute / 60.0)
        is_weekend = current_time.weekday() >= 5 # 5=Sat, 6=Sun
        days_ago = (end_time - current_time).total_seconds() / 86400.0

        # Normal diurnal operational curve
        if is_weekend:
            activity_factor = 0.15 + 0.05 * np.sin((hour - 8) * np.pi / 12)
        else:
            if 7.0 <= hour <= 18.5:
                # Normal distribution peak around 13:00 (1 PM)
                activity_factor = np.exp(-((hour - 13.0) ** 2) / (2 * (3.5 ** 2)))
            elif 6.0 <= hour < 7.0 or 18.5 < hour <= 21.0:
                activity_factor = 0.25 # Transition
            else:
                activity_factor = 0.08 # Night off-hours

        activity_factor = max(0.05, min(1.0, activity_factor + random.gauss(0, 0.03)))

        total_kw = base_load_kw + (peak_active_kw - base_load_kw) * activity_factor
        water_flow = base_water_lpm + (peak_water_lpm - base_water_lpm) * activity_factor + random.gauss(0, 1.2)

        is_anomaly = 0
        anomaly_type = None

        # Inject Anomaly 1: Off-hours HVAC run
        if 9.8 <= days_ago <= 10.2 and 1.0 <= hour <= 4.5:
            is_anomaly = 1
            anomaly_type = "OFF_HOURS_HVAC_RUN"
            hvac_boost = 110.0 # Extra kW
            total_kw += hvac_boost

        # Inject Anomaly 2: Weekend lighting left on
        elif 6.5 <= days_ago <= 7.2 and is_weekend and 9.0 <= hour <= 19.0:
            is_anomaly = 1
            anomaly_type = "EXCESSIVE_LIGHTING_SCHEDULE"
            lighting_boost = 60.0
            total_kw += lighting_boost

        # Inject Anomaly 3: Continuous Water Leak
        elif 3.8 <= days_ago <= 4.3 and (hour <= 7.0 or hour >= 20.0):
            is_anomaly = 1
            anomaly_type = "WATER_LEAK_DETECTED"
            water_flow += 48.0 # Huge continuous leakage flow

        # Inject Anomaly 4: Equipment Power Surge (days 3-4 ago, afternoon hours)
        elif 3.0 <= days_ago <= 4.0 and 13.0 <= hour <= 16.0 and not is_weekend:
            is_anomaly = 1
            anomaly_type = "EQUIPMENT_POWER_SURGE"
            total_kw += 125.0

        # Inject Anomaly 5: Uncurtailed HVAC Run
        elif 0.8 <= days_ago <= 1.1 and (hour >= 22.0 or hour <= 3.0):
            is_anomaly = 1
            anomaly_type = "NIGHT_HVAC_BASELINE_DRIFT"
            total_kw += 85.0

        # Calculate energy for 15-minute interval (kWh = kW * 0.25h)
        interval_hours = interval_minutes / 60.0
        electricity_kwh = round(total_kw * interval_hours, 3)
        water_liters = round(max(0.5, water_flow * interval_minutes), 2)

        # Realistic Sub-meter breakdown (nominal ~ 45% HVAC, 28% Lighting, 18% Equipment, 9% Other)
        if anomaly_type == "OFF_HOURS_HVAC_RUN" or anomaly_type == "NIGHT_HVAC_BASELINE_DRIFT":
            hvac_pct = 0.65
            lighting_pct = 0.15
            equip_pct = 0.12
            other_pct = 0.08
        elif anomaly_type == "EXCESSIVE_LIGHTING_SCHEDULE":
            hvac_pct = 0.30
            lighting_pct = 0.50
            equip_pct = 0.12
            other_pct = 0.08
        elif anomaly_type == "EQUIPMENT_POWER_SURGE":
            hvac_pct = 0.32
            lighting_pct = 0.20
            equip_pct = 0.40
            other_pct = 0.08
        else:
            hvac_pct = 0.45 + random.uniform(-0.02, 0.02)
            lighting_pct = 0.28 + random.uniform(-0.015, 0.015)
            equip_pct = 0.18 + random.uniform(-0.01, 0.01)
            other_pct = 1.0 - (hvac_pct + lighting_pct + equip_pct)

        hvac_kwh = round(electricity_kwh * hvac_pct, 3)
        lighting_kwh = round(electricity_kwh * lighting_pct, 3)
        equipment_kwh = round(electricity_kwh * equip_pct, 3)
        other_kwh = round(max(0.0, electricity_kwh - (hvac_kwh + lighting_kwh + equipment_kwh)), 3)

        cost = round((electricity_kwh * COST_PER_KWH) + (water_liters * COST_PER_LITER_WATER), 2)
        carbon_kg = round(electricity_kwh * CARBON_KG_PER_KWH, 2)

        record = (
            f"ENG-{uuid.uuid4().hex[:10]}",
            facility_id,
            current_time.strftime("%Y-%m-%d %H:%M:%S"),
            electricity_kwh,
            water_liters,
            hvac_kwh,
            lighting_kwh,
            equipment_kwh,
            other_kwh,
            cost,
            carbon_kg,
            is_anomaly,
            anomaly_type
        )
        records.append(record)
        current_time += timedelta(minutes=interval_minutes)
        step += 1

    return records

def seed_energy_database(facility_id="FAC-001", days=14):
    """Generates and writes telemetry data into the SQLite database."""
    init_db()
    records = generate_telemetry_batch(facility_id=facility_id, days=days)
    
    with get_db() as conn:
        cursor = conn.cursor()
        # Clear existing telemetry for this facility
        cursor.execute("DELETE FROM energy_usage WHERE facility_id = ?;", (facility_id,))
        cursor.execute("DELETE FROM alerts WHERE facility_id = ?;", (facility_id,))
        cursor.execute("DELETE FROM energy_recommendations WHERE facility_id = ?;", (facility_id,))
        
        cursor.executemany("""
        INSERT INTO energy_usage (
            energy_id, facility_id, timestamp, electricity_usage, water_usage,
            hvac_usage, lighting_usage, equipment_usage, other_usage,
            cost, carbon_kg, is_anomaly, anomaly_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, records)
        
    print(f"Successfully seeded {len(records)} IoT telemetry records for {facility_id}.")
    return len(records)

if __name__ == "__main__":
    count = seed_energy_database("FAC-001", days=14)
    print(f"Done. Seeded {count} records.")

