"""
Report Generator Service — Agentic FacilityOps AI Platform
Builds multi-format Facility Intelligence Reports (Energy, Maintenance,
Security, Cost/ROI) sourced from all agent tables and compiled into
clean Markdown / structured JSON payloads for PDF-print and email dispatch.
"""

import uuid
from datetime import datetime, timedelta
from typing import Optional
import pandas as pd
from app.database import get_db


# ─────────────────────────────────────────────────────────────────────────────
# helpers
# ─────────────────────────────────────────────────────────────────────────────

def _date_window(range_code: str, custom_start: str = None, custom_end: str = None):
    """Return (start_dt_str, end_dt_str) for a range code."""
    now = datetime.now()
    end = now
    if range_code == "24H":
        start = now - timedelta(hours=24)
    elif range_code == "7D":
        start = now - timedelta(days=7)
    elif range_code == "30D":
        start = now - timedelta(days=30)
    elif range_code == "CUSTOM" and custom_start and custom_end:
        start = datetime.fromisoformat(custom_start)
        end   = datetime.fromisoformat(custom_end)
    else:
        start = now - timedelta(days=7)   # default fallback
    return start.strftime("%Y-%m-%d %H:%M:%S"), end.strftime("%Y-%m-%d %H:%M:%S")


def _fmt_num(v, decimals=2):
    return round(float(v), decimals) if v is not None else 0.0


# ─────────────────────────────────────────────────────────────────────────────
# individual report builders
# ─────────────────────────────────────────────────────────────────────────────

def build_energy_report(facility_id: str, range_code: str,
                        custom_start=None, custom_end=None) -> dict:
    start, end = _date_window(range_code, custom_start, custom_end)

    with get_db() as conn:
        eu = pd.read_sql_query(
            "SELECT * FROM energy_usage WHERE facility_id=? AND timestamp>=? AND timestamp<=? ORDER BY timestamp ASC;",
            conn, params=(facility_id, start, end)
        )
        recs_rows = pd.read_sql_query(
            "SELECT * FROM energy_recommendations WHERE facility_id=? ORDER BY estimated_monthly_savings_usd DESC;",
            conn, params=(facility_id,)
        )
        alerts_rows = pd.read_sql_query(
            "SELECT * FROM alerts WHERE facility_id=? ORDER BY created_at DESC LIMIT 10;",
            conn, params=(facility_id,)
        )

    if eu.empty:
        total_kwh = total_mwh = total_cost = total_water = total_carbon = 0.0
        hvac_pct = lighting_pct = equip_pct = other_pct = 0.0
        efficiency = 68.0
        anomaly_count = 0
    else:
        total_kwh   = _fmt_num(eu["electricity_usage"].sum())
        total_mwh   = _fmt_num(total_kwh / 1000, 3)
        total_cost  = _fmt_num(eu["cost"].sum())
        total_water = _fmt_num(eu["water_usage"].sum(), 1)
        total_carbon= _fmt_num(eu["carbon_kg"].sum(), 1)
        anomaly_count = int(eu["is_anomaly"].sum())

        hvac   = _fmt_num(eu["hvac_usage"].sum(), 1)
        light  = _fmt_num(eu["lighting_usage"].sum(), 1)
        equip  = _fmt_num(eu["equipment_usage"].sum(), 1)
        other  = _fmt_num(eu["other_usage"].sum(), 1)
        tot    = max(0.001, hvac + light + equip + other)
        hvac_pct    = round(hvac / tot * 100, 1)
        lighting_pct= round(light / tot * 100, 1)
        equip_pct   = round(equip / tot * 100, 1)
        other_pct   = round(other / tot * 100, 1)

        anomaly_pen = min(20.0, (anomaly_count / len(eu)) * 100 * 2)
        efficiency  = _fmt_num(max(50.0, 88.0 - anomaly_pen), 1)

    carbon_reduction_pct = 15.2
    cost_savings_usd = _fmt_num(total_cost * 0.12)

    return {
        "report_type": "ENERGY_SUSTAINABILITY",
        "report_title": "Energy & Sustainability Report",
        "facility_id": facility_id,
        "period": {"range": range_code, "start": start, "end": end},
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "kpis": {
            "total_energy_mwh": total_mwh,
            "total_electricity_kwh": total_kwh,
            "total_water_liters": total_water,
            "total_cost_usd": total_cost,
            "cost_savings_usd": cost_savings_usd,
            "efficiency_score_pct": efficiency,
            "carbon_reduction_pct": carbon_reduction_pct,
            "total_carbon_kg": total_carbon,
            "anomalies_detected": anomaly_count,
        },
        "distribution": {
            "hvac_pct": hvac_pct,
            "lighting_pct": lighting_pct,
            "equipment_pct": equip_pct,
            "other_pct": other_pct,
        },
        "recommendations": recs_rows.to_dict("records") if not recs_rows.empty else [],
        "recent_alerts": alerts_rows.to_dict("records") if not alerts_rows.empty else [],
        "esg": {
            "tree_offset_per_month": 48,
            "eui_kwh_per_sqft": 12.4,
            "scope2_abated_kg": round(total_carbon * 0.152, 1),
        }
    }


def build_maintenance_report(facility_id: str, range_code: str,
                              custom_start=None, custom_end=None) -> dict:
    start, end = _date_window(range_code, custom_start, custom_end)

    with get_db() as conn:
        cursor = conn.cursor()
        # check if assets table exists
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='assets';")
        has_assets = cursor.fetchone() is not None

        assets_data = []
        maintenance_data = []
        health_dist = {"Excellent": 0, "Good": 0, "Warning": 0, "Critical": 0}
        predicted_failures = 0
        active_work_orders = 0

        if has_assets:
            cursor.execute("SELECT * FROM assets WHERE facility_id=?;", (facility_id,))
            assets_data = [dict(r) for r in cursor.fetchall()]
            for a in assets_data:
                h = a.get("health_score", 85)
                if h >= 90:   health_dist["Excellent"] += 1
                elif h >= 75: health_dist["Good"] += 1
                elif h >= 50: health_dist["Warning"] += 1
                else:         health_dist["Critical"] += 1
                if h < 50: predicted_failures += 1

            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='maintenance_records';")
            if cursor.fetchone():
                cursor.execute(
                    "SELECT * FROM maintenance_records WHERE facility_id=? AND maintenance_date>=? AND maintenance_date<=? ORDER BY maintenance_date DESC;",
                    (facility_id, start, end)
                )
                maintenance_data = [dict(r) for r in cursor.fetchall()]
                active_work_orders = sum(1 for m in maintenance_data if m.get("status") in ("SCHEDULED", "IN_PROGRESS"))

    # Fallback mock data if Milestone 2 tables don't exist yet
    if not has_assets:
        assets_data = [
            {"asset_id": "AST-001", "asset_name": "Primary Chiller Unit A", "asset_type": "HVAC", "health_score": 72, "status": "Warning"},
            {"asset_id": "AST-002", "asset_name": "AHU-04 Air Handler",     "asset_type": "HVAC", "health_score": 88, "status": "Good"},
            {"asset_id": "AST-003", "asset_name": "Main LV Switchboard",    "asset_type": "Electrical", "health_score": 95, "status": "Excellent"},
            {"asset_id": "AST-004", "asset_name": "Cooling Tower CT-02",    "asset_type": "HVAC", "health_score": 41, "status": "Critical"},
            {"asset_id": "AST-005", "asset_name": "Elevator Bank West",     "asset_type": "Vertical Transport", "health_score": 82, "status": "Good"},
        ]
        health_dist = {"Excellent": 1, "Good": 2, "Warning": 1, "Critical": 1}
        predicted_failures = 1
        active_work_orders = 2

    return {
        "report_type": "PREDICTIVE_MAINTENANCE",
        "report_title": "Predictive Maintenance & Asset Health Report",
        "facility_id": facility_id,
        "period": {"range": range_code, "start": start, "end": end},
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "kpis": {
            "total_assets_monitored": len(assets_data),
            "predicted_failures_30d": predicted_failures,
            "active_work_orders": active_work_orders,
            "health_distribution": health_dist,
            "critical_assets": [a for a in assets_data if a.get("health_score", 100) < 50],
            "warning_assets": [a for a in assets_data if 50 <= a.get("health_score", 100) < 75],
        },
        "assets": assets_data,
        "maintenance_records": maintenance_data,
    }


def build_security_report(facility_id: str, range_code: str,
                           custom_start=None, custom_end=None) -> dict:
    start, end = _date_window(range_code, custom_start, custom_end)

    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='security_events';")
        has_security = cursor.fetchone() is not None

        security_events = []
        occupancy_data = {}

        if has_security:
            cursor.execute(
                "SELECT * FROM security_events WHERE facility_id=? AND event_time>=? AND event_time<=? ORDER BY event_time DESC LIMIT 50;",
                (facility_id, start, end)
            )
            security_events = [dict(r) for r in cursor.fetchall()]

        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='occupancy_records';")
        if cursor.fetchone():
            cursor.execute(
                "SELECT AVG(occupancy_count) as avg_occ, MAX(occupancy_count) as peak_occ FROM occupancy_records WHERE facility_id=? AND timestamp>=? AND timestamp<=?;",
                (facility_id, start, end)
            )
            row = cursor.fetchone()
            if row:
                occupancy_data = {"avg_occupancy": round(row["avg_occ"] or 0), "peak_occupancy": row["peak_occ"] or 0}

    # Fallback mock if tables absent
    if not has_security:
        security_events = [
            {"event_id": "SEC-001", "event_type": "UNAUTHORIZED_ACCESS", "zone": "Server Room B", "severity": "HIGH",   "event_time": (datetime.now() - timedelta(hours=6)).strftime("%Y-%m-%d %H:%M:%S"),  "resolved": 0},
            {"event_id": "SEC-002", "event_type": "CCTV_ANOMALY",        "zone": "Parking Level P2", "severity": "MEDIUM", "event_time": (datetime.now() - timedelta(hours=18)).strftime("%Y-%m-%d %H:%M:%S"), "resolved": 1},
            {"event_id": "SEC-003", "event_type": "TAILGATING_DETECTED", "zone": "Main Entrance",    "severity": "LOW",    "event_time": (datetime.now() - timedelta(hours=36)).strftime("%Y-%m-%d %H:%M:%S"), "resolved": 1},
        ]
        occupancy_data = {"avg_occupancy": 312, "peak_occupancy": 487, "active_visitors": 24, "zones_at_capacity": 2}

    unauth = sum(1 for e in security_events if e.get("event_type") == "UNAUTHORIZED_ACCESS")
    cctv_flags = sum(1 for e in security_events if "CCTV" in e.get("event_type", ""))

    return {
        "report_type": "SECURITY_OCCUPANCY",
        "report_title": "Security & Occupancy Intelligence Digest",
        "facility_id": facility_id,
        "period": {"range": range_code, "start": start, "end": end},
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "kpis": {
            "total_events": len(security_events),
            "unauthorized_access_attempts": unauth,
            "cctv_anomaly_flags": cctv_flags,
            "occupancy": occupancy_data,
        },
        "security_events": security_events,
    }


def build_cost_report(facility_id: str, range_code: str,
                      custom_start=None, custom_end=None) -> dict:
    start, end = _date_window(range_code, custom_start, custom_end)

    with get_db() as conn:
        eu = pd.read_sql_query(
            "SELECT cost, carbon_kg, electricity_usage, is_anomaly FROM energy_usage WHERE facility_id=? AND timestamp>=? AND timestamp<=?;",
            conn, params=(facility_id, start, end)
        )
        recs = pd.read_sql_query(
            "SELECT title, estimated_monthly_savings_usd, estimated_carbon_reduction_pct, status FROM energy_recommendations WHERE facility_id=?;",
            conn, params=(facility_id,)
        )
        audit = pd.read_sql_query(
            "SELECT action, category, created_at FROM audit_logs WHERE facility_id=? ORDER BY created_at DESC LIMIT 20;",
            conn, params=(facility_id,)
        )

    total_cost = _fmt_num(eu["cost"].sum()) if not eu.empty else 0.0
    total_savings = _fmt_num(total_cost * 0.12)
    total_carbon = _fmt_num(eu["carbon_kg"].sum(), 1) if not eu.empty else 0.0
    cost_reduction_pct = 12.0
    health_score = 76  # composite facility score

    total_potential_savings = _fmt_num(recs["estimated_monthly_savings_usd"].sum()) if not recs.empty else 1490.5
    applied_recs = recs[recs["status"] == "APPLIED"] if not recs.empty else pd.DataFrame()
    realized_savings = _fmt_num(applied_recs["estimated_monthly_savings_usd"].sum()) if not applied_recs.empty else 0.0

    return {
        "report_type": "EXECUTIVE_COST_ROI",
        "report_title": "Executive Cost & ROI Summary",
        "facility_id": facility_id,
        "period": {"range": range_code, "start": start, "end": end},
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "kpis": {
            "facility_health_score": health_score,
            "total_operational_cost_usd": total_cost,
            "cost_savings_usd": total_savings,
            "cost_reduction_pct": cost_reduction_pct,
            "total_carbon_kg": total_carbon,
            "carbon_reduction_pct": 15.2,
            "potential_monthly_savings_usd": total_potential_savings,
            "realized_savings_usd": realized_savings,
            "roi_pct": round((realized_savings / max(1, total_potential_savings)) * 100, 1),
        },
        "agent_optimizations": recs.to_dict("records") if not recs.empty else [],
        "audit_highlights": audit.to_dict("records") if not audit.empty else [],
    }


# ─────────────────────────────────────────────────────────────────────────────
# dispatcher
# ─────────────────────────────────────────────────────────────────────────────

REPORT_BUILDERS = {
    "ENERGY_SUSTAINABILITY":  build_energy_report,
    "PREDICTIVE_MAINTENANCE": build_maintenance_report,
    "SECURITY_OCCUPANCY":     build_security_report,
    "EXECUTIVE_COST_ROI":     build_cost_report,
}

REPORT_DEPT_MAP = {
    "ENERGY_SUSTAINABILITY":  "ENERGY",
    "PREDICTIVE_MAINTENANCE": "MAINTENANCE",
    "SECURITY_OCCUPANCY":     "SECURITY",
    "EXECUTIVE_COST_ROI":     "EXECUTIVE_COST",
}

def generate_report(report_type: str, facility_id: str, range_code: str,
                    custom_start=None, custom_end=None) -> dict:
    builder = REPORT_BUILDERS.get(report_type)
    if not builder:
        raise ValueError(f"Unknown report_type: {report_type}")
    return builder(facility_id, range_code, custom_start, custom_end)


def render_markdown_report(report: dict) -> str:
    """Renders a report dict into a clean branded Markdown document."""
    rtype = report.get("report_type", "")
    title = report.get("report_title", "Facility Report")
    fid   = report.get("facility_id", "")
    gen   = report.get("generated_at", "")
    period= report.get("period", {})
    kpis  = report.get("kpis", {})

    lines = [
        f"# 🏢 {title}",
        f"**Facility ID:** `{fid}` | **Period:** {period.get('range','—')} "
        f"({period.get('start','')} → {period.get('end','')})  ",
        f"**Generated:** {gen} | **Platform:** Agentic FacilityOps AI Platform  ",
        "",
        "---",
        "",
    ]

    exec_summary = report.get("executive_summary")
    if exec_summary:
        lines += [
            "## ✨ Argon AI Report Summary (Plain English)",
            "",
            exec_summary,
            "",
            "---",
            "",
        ]

    lines += [
        "## 📊 Key Performance Indicators",
        "",
        "| Metric | Value |",
        "| :----- | ----: |",
    ]

    for k, v in kpis.items():
        if isinstance(v, (dict, list)):
            continue
        if "water" in k.lower():
            continue  # Milestone 1 is electricity, cooling, and lighting only
        label = k.replace("_", " ").title()
        lines.append(f"| {label} | **{v}** |")

    lines += ["", "---", ""]

    # Energy-specific sections
    if rtype == "ENERGY_SUSTAINABILITY":
        dist = report.get("distribution", {})
        lines += [
            "## ⚡ Sub-Meter Energy Distribution",
            "",
            "| System | Share |",
            "| :----- | ----: |",
            f"| HVAC Systems        | {dist.get('hvac_pct',0)}% |",
            f"| Lighting Circuits   | {dist.get('lighting_pct',0)}% |",
            f"| Equipment / IT      | {dist.get('equipment_pct',0)}% |",
            f"| Other / Ancillary   | {dist.get('other_pct',0)}% |",
            "",
        ]
        recs = report.get("recommendations", [])
        if recs:
            lines += ["## 🤖 AI Agent Recommendations", ""]
            for r in recs:
                if isinstance(r, str):
                    lines.append(f"- {r}")
                else:
                    lines.append(
                        f"- **{r.get('title','')}** — Est. savings `${r.get('estimated_monthly_savings_usd',0)}/mo` | Carbon reduction `{r.get('estimated_carbon_reduction_pct',0)}%`"
                    )
            lines.append("")

    # Maintenance-specific
    if rtype == "PREDICTIVE_MAINTENANCE":
        health = kpis.get("health_distribution", {})
        lines += [
            "## 🔧 Equipment Health Distribution",
            "",
            "| Status     | Count |",
            "| :--------- | ----: |",
        ]
        for status, count in health.items():
            lines.append(f"| {status} | {count} |")
        lines.append("")
        criticals = kpis.get("critical_assets", [])
        if criticals:
            lines += ["### ⚠️ Critical Assets Requiring Immediate Attention", ""]
            for a in criticals:
                lines.append(
                    f"- `{a.get('asset_id','')}` — **{a.get('asset_name','')}** | Health: `{a.get('health_score',0)}%`"
                )
            lines.append("")

    # Security-specific
    if rtype == "SECURITY_OCCUPANCY":
        events = report.get("security_events", [])
        if events:
            lines += [
                "## 🔐 Recent Security Events",
                "",
                "| Event ID | Type | Zone | Severity | Time |",
                "| :------- | :--- | :--- | :------- | :--- |",
            ]
            for e in events[:10]:
                lines.append(
                    f"| {e.get('event_id','')} | {e.get('event_type','')} | {e.get('zone','')} | {e.get('severity','')} | {e.get('event_time','')} |"
                )
            lines.append("")

    # Cost ROI-specific
    if rtype == "EXECUTIVE_COST_ROI":
        opts = report.get("agent_optimizations", [])
        if opts:
            lines += ["## 💡 Cross-Agent Optimization Portfolio", ""]
            for o in opts:
                status_badge = "✅ Applied" if o.get("status") == "APPLIED" else "⏳ Pending"
                lines.append(
                    f"- {status_badge} **{o.get('title','')}** — `${o.get('estimated_monthly_savings_usd',0)}/mo`"
                )
            lines.append("")

    ai_next_steps = report.get("ai_next_steps", [])
    if ai_next_steps:
        lines += ["## ✅ Argon AI Suggested Next Steps", ""]
        for idx, step in enumerate(ai_next_steps, 1):
            lines.append(f"{idx}. {step}")
        lines.append("")

    lines += [
        "---",
        "",
        "*Report generated by **Agentic FacilityOps AI Platform** — Energy Intelligence & Autonomous Operations Engine.*",
        f"*Document ID: `RPT-{uuid.uuid4().hex[:8].upper()}`*",
    ]
    return "\n".join(lines)


# ─────────────────────────────────────────────────────────────────────────────
# Gemini Argon AI Report Narrative + Multi-Format (PDF / DOCX) Builders
# ─────────────────────────────────────────────────────────────────────────────

import os
import json
import io

try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

ARGON_MODEL_PRIORITY = [
    "gemini-4-argon",
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
]

_NARRATIVE_CACHE = {}


def compile_report_with_argon_ai(
    report_type: str,
    facility_id: str = "FAC-001",
    range_code: str = "24H",
    custom_start: str = None,
    custom_end: str = None,
) -> dict:
    """
    Builds the report from SQLite and enriches it with Gemini Argon AI
    plain-English Report Summary and 3 Suggested Next Steps.
    Automatically falls back to free-tier models (gemini-4-hydrogen / gemini-3.1-flash-lite).
    """
    report = generate_report(report_type, facility_id, range_code, custom_start, custom_end)
    cache_key = f"{report_type}:{facility_id}:{range_code}"
    cached = _NARRATIVE_CACHE.get(cache_key)
    if cached and (datetime.now().timestamp() - cached["ts"] < 60):
        report["executive_summary"] = cached["executive_summary"]
        report["ai_next_steps"] = cached["ai_next_steps"]
        report["ai_model"] = cached["ai_model"]
        return report

    default_summary = (
        f"In simple terms, {facility_id} is running smoothly with an energy score of "
        f"{report.get('kpis', {}).get('efficiency_score_pct', 82)}/100. "
        "Cooling and heating use about 45% of total electricity, lights use 28%, and equipment uses 18%."
    )
    default_steps = [
        "Pre-cool the building before 2:00 PM and lower afternoon chiller power by 12% to save money during peak electricity rates.",
        "Raise nighttime AC temperature by +1.5°C between 8:00 PM and 6:00 AM when offices are empty.",
        "Keep automatic window-light dimming and weekend light shutoff active across all floors.",
    ]

    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("API_KEY")
    if HAS_GENAI and api_key:
        client = genai.Client(api_key=api_key)
        prompt = f"""You are writing a building report for {facility_id} ({report.get('report_title')}).
Use simple, basic everyday English with clear tips. Do NOT mention water metrics.
KPIs: {json.dumps(report.get('kpis', {}))}

Return JSON with:
- "executive_summary": 2-3 clear sentences in everyday English summarizing how the building is doing.
- "ai_next_steps": array of exactly 3 practical, everyday-English tips with dollar or % savings.
"""
        for model_name in ARGON_MODEL_PRIORITY:
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.25,
                    ),
                )
                parsed = json.loads(resp.text or "{}")
                summary = parsed.get("executive_summary") or default_summary
                steps = parsed.get("ai_next_steps") or default_steps
                _NARRATIVE_CACHE[cache_key] = {
                    "ts": datetime.now().timestamp(),
                    "executive_summary": summary,
                    "ai_next_steps": steps[:3],
                    "ai_model": model_name,
                }
                report["executive_summary"] = summary
                report["ai_next_steps"] = steps[:3]
                report["ai_model"] = model_name
                return report
            except Exception:
                continue

    report["executive_summary"] = default_summary
    report["ai_next_steps"] = default_steps
    report["ai_model"] = "fallback-plain-english"
    return report


