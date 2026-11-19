"""
Milestone 2 — Equipment Sensor Simulator
Generates realistic IoT telemetry for facility equipment:
vibration (mm/s), bearing temperature (°C), pressure (PSI), and power draw (kW).
Simulates degradation patterns for critical/warning assets.
"""
import random
import math
from datetime import datetime, timedelta
from backend.milestone2.database import get_db, insert_sensor_reading


# Normal operating ranges per asset type
ASSET_BASELINES = {
    "Chiller": {
        "vibration": (0.5, 1.8),   # mm/s normal range
        "temp": (5.0, 12.0),       # °C (chilled water output)
        "pressure": (40.0, 55.0),  # PSI
        "power": (45.0, 120.0),    # kW
    },
    "AHU": {
        "vibration": (0.3, 1.2),
        "temp": (18.0, 24.0),
        "pressure": (35.0, 45.0),
        "power": (8.0, 25.0),
    },
    "Water Pump": {
        "vibration": (0.4, 1.5),
        "temp": (30.0, 50.0),
        "pressure": (45.0, 65.0),
        "power": (5.0, 18.0),
    },
    "Cooling Tower": {
        "vibration": (0.5, 2.0),
        "temp": (25.0, 35.0),
        "pressure": (28.0, 38.0),
        "power": (15.0, 40.0),
    },
    "Transformer": {
        "vibration": (0.1, 0.5),
        "temp": (45.0, 65.0),
        "pressure": (10.0, 20.0),
        "power": (0, 0),  # Passive — doesn't consume, it transforms
    },
    "Backup Generator": {
        "vibration": (0.2, 0.8),
        "temp": (35.0, 55.0),
        "pressure": (20.0, 35.0),
        "power": (0, 50.0),  # Standby / test runs
    },
    "Elevator": {
        "vibration": (0.3, 1.0),
        "temp": (28.0, 40.0),
        "pressure": (0, 0),
        "power": (10.0, 35.0),
    },
}

# Vibration thresholds per ISO 10816
VIBRATION_ALERT_THRESHOLD = 2.8   # mm/s — Warning
VIBRATION_CRITICAL_THRESHOLD = 4.5  # mm/s — Critical / imminent failure


def _diurnal_factor(hour: float) -> float:
    """Returns 0.0–1.0 activity factor based on time of day."""
    if 7.0 <= hour <= 18.5:
        return 0.6 + 0.4 * math.exp(-((hour - 13.0) ** 2) / (2 * 3.5 ** 2))
    elif 6.0 <= hour < 7.0 or 18.5 < hour <= 21.0:
        return 0.3
    else:
        return 0.1


def _add_degradation(base_value: float, health_score: float, severity_mult: float = 1.0) -> float:
    """
    Applies degradation noise proportional to how unhealthy the asset is.
    health_score 100 = no degradation, health_score 0 = maximum degradation.
    """
    degradation_factor = (100 - health_score) / 100.0
    noise = random.gauss(0, 0.05 * severity_mult)
    boost = degradation_factor * severity_mult * random.uniform(0.8, 1.2)
    return base_value + boost + noise


def generate_equipment_telemetry(asset_id: str, asset_type: str, health_score: float,
                                  days: int = 14, interval_hours: int = 1):
    """
    Generate realistic sensor telemetry for a single asset over N days.
    Returns list of dicts with: timestamp, vibration_mm_s, temp_c, pressure_psi, power_kw, is_anomaly.
    """
    baseline = ASSET_BASELINES.get(asset_type, ASSET_BASELINES["Chiller"])
    records = []

    end_time = datetime.now().replace(minute=0, second=0, microsecond=0)
    start_time = end_time - timedelta(days=days)
    current_time = start_time

    # Degradation ramp — health decays over the window for unhealthy assets
    total_steps = int((days * 24) / interval_hours)
    step = 0

    while current_time <= end_time:
        hour = current_time.hour + current_time.minute / 60.0
        activity = _diurnal_factor(hour)

        # Progressive degradation for unhealthy assets
        t = step / max(total_steps, 1)  # 0.0 to 1.0
        progressive_health = health_score + (100 - health_score) * (1 - t)  # starts healthy, degrades

        # Vibration
        vib_base = baseline["vibration"][0] + (baseline["vibration"][1] - baseline["vibration"][0]) * activity
        vibration = _add_degradation(vib_base, progressive_health, severity_mult=3.0)
        vibration = max(0.1, vibration)

        # Temperature
        temp_base = baseline["temp"][0] + (baseline["temp"][1] - baseline["temp"][0]) * activity
        temp = _add_degradation(temp_base, progressive_health, severity_mult=15.0)

        # Pressure
        prs_base = baseline["pressure"][0] + (baseline["pressure"][1] - baseline["pressure"][0]) * activity
        pressure = _add_degradation(prs_base, progressive_health, severity_mult=5.0)
        pressure = max(0, pressure)

        # Power
        pwr_base = baseline["power"][0] + (baseline["power"][1] - baseline["power"][0]) * activity
        power = pwr_base + random.gauss(0, pwr_base * 0.03) if pwr_base > 0 else 0

        # Anomaly detection
        is_anomaly = 0
        anomaly_type = None
        if vibration > VIBRATION_CRITICAL_THRESHOLD:
            is_anomaly = 1
            anomaly_type = "CRITICAL_VIBRATION"
        elif vibration > VIBRATION_ALERT_THRESHOLD:
            is_anomaly = 1
            anomaly_type = "HIGH_VIBRATION"

        records.append({
            "asset_id": asset_id,
            "timestamp": current_time.isoformat(),
            "vibration_mm_s": round(vibration, 2),
            "temp_c": round(temp, 1),
            "pressure_psi": round(pressure, 1),
            "power_kw": round(power, 1) if power > 0 else None,
            "is_anomaly": is_anomaly,
            "anomaly_type": anomaly_type,
        })

        current_time += timedelta(hours=interval_hours)
        step += 1

    return records


def simulate_and_store_all(facility_id="FAC-001", days=14):
    """
    Generate and store sensor telemetry for ALL assets in a facility.
    Call once during initialization or on a scheduled refresh.
    """
    from backend.milestone2.database import list_assets

    assets = list_assets(facility_id)
    total_readings = 0

    for asset in assets:
        readings = generate_equipment_telemetry(
            asset_id=asset["asset_id"],
            asset_type=asset["asset_type"],
            health_score=asset["health_score"],
            days=days,
            interval_hours=1,
        )

        for r in readings:
            insert_sensor_reading(
                asset_id=r["asset_id"],
                vibration=r["vibration_mm_s"],
                temp=r["temp_c"],
                pressure=r["pressure_psi"],
                power_kw=r["power_kw"],
                is_anomaly=r["is_anomaly"],
                anomaly_type=r["anomaly_type"],
            )

        total_readings += len(readings)

    return {
        "assets_simulated": len(assets),
        "total_readings": total_readings,
        "days": days,
        "facility_id": facility_id,
    }
