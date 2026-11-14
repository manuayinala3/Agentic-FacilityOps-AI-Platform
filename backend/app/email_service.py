"""
Email Dispatch Service — Agentic FacilityOps AI Platform
Handles SMTP email routing to Department Heads for Alerts, Reports,
and Maintenance Work Orders.  Falls back to a full Mock/Sandbox mode
(logs rendered HTML to console + DB) when SMTP credentials are absent.
"""

import os
import uuid
import smtplib
import json
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.mime.base import MIMEBase
from email import encoders
from datetime import datetime
from typing import Optional

from app.database import get_db

# ─────────────────────────────────────────────────────────────────────────────
# SMTP config — set via environment variables or leave blank for Mock mode
# ─────────────────────────────────────────────────────────────────────────────
SMTP_HOST    = os.getenv("SMTP_HOST", "")
SMTP_PORT    = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER    = os.getenv("SMTP_USER", "")
SMTP_PASS    = os.getenv("SMTP_PASS", "")
SENDER_EMAIL = os.getenv("SENDER_EMAIL", "noreply@facilityops.ai")
MOCK_MODE    = not (SMTP_HOST and SMTP_USER and SMTP_PASS)


# ─────────────────────────────────────────────────────────────────────────────
# HTML email template builder
# ─────────────────────────────────────────────────────────────────────────────

def _severity_color(severity: str) -> str:
    return {"CRITICAL": "#DC2626", "HIGH": "#D97706", "MEDIUM": "#2563EB", "LOW": "#6B7280"}.get(
        severity.upper(), "#6B7280"
    )

def _build_html_email(subject: str, payload_type: str, body_data: dict,
                      recipient_name: str = "Department Head") -> str:
    """
    Renders a responsive, production-grade HTML email from a payload dict.
    Supports types: ALERT, REPORT, MAINTENANCE_TICKET.
    """
    severity    = body_data.get("severity", "MEDIUM")
    sev_color   = _severity_color(severity)
    facility_id = body_data.get("facility_id", "FAC-001")
    timestamp   = datetime.now().strftime("%B %d, %Y at %H:%M UTC")

    # Build KPI section
    kpis = body_data.get("kpis", {})
    kpi_rows = ""
    for k, v in kpis.items():
        if isinstance(v, (int, float, str)) and not isinstance(v, bool):
            label = k.replace("_", " ").title()
            kpi_rows += f"""
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#374151;border-bottom:1px solid #F3F4F6;">{label}</td>
              <td style="padding:8px 12px;font-size:13px;font-weight:600;color:#111827;text-align:right;border-bottom:1px solid #F3F4F6;">{v}</td>
            </tr>"""

    # Build recommendations / items list
    items = body_data.get("items", [])
    items_html = ""
    if items:
        for it in items[:5]:
            items_html += f"""
            <div style="padding:10px 14px;background:#F9FAFB;border-left:3px solid #2563EB;border-radius:0 6px 6px 0;margin-bottom:8px;">
              <p style="margin:0;font-size:13px;font-weight:600;color:#111827;">{it.get('title',it.get('action',''))}</p>
              <p style="margin:4px 0 0;font-size:12px;color:#6B7280;">{it.get('description', it.get('details',''))}</p>
            </div>"""

    main_message = body_data.get("message", "Please review the details below.")
    report_title = body_data.get("report_title", subject)

    badge_bg = {"ALERT": "#FEF2F2", "REPORT": "#EFF6FF", "MAINTENANCE_TICKET": "#FFFBEB"}.get(payload_type, "#F9FAFB")
    badge_color = {"ALERT": "#DC2626", "REPORT": "#2563EB", "MAINTENANCE_TICKET": "#D97706"}.get(payload_type, "#374151")

    return f"""<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:620px;margin:32px auto;background:#FFFFFF;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

    <!-- Header -->
    <div style="background:linear-gradient(135deg,#2563EB 0%,#1E40AF 100%);padding:28px 32px;">
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="width:44px;height:44px;background:rgba(255,255,255,0.15);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;">🏢</div>
        <div>
          <p style="margin:0;font-size:11px;font-weight:600;color:rgba(255,255,255,0.7);letter-spacing:0.08em;text-transform:uppercase;">Agentic FacilityOps AI Platform</p>
          <p style="margin:2px 0 0;font-size:17px;font-weight:700;color:#FFFFFF;">Energy Intelligence & Operations</p>
        </div>
      </div>
    </div>

    <!-- Type Badge + Title -->
    <div style="padding:24px 32px 0;">
      <div style="display:inline-block;padding:4px 12px;background:{badge_bg};color:{badge_color};font-size:11px;font-weight:700;border-radius:20px;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:14px;">
        {payload_type.replace("_", " ")}
      </div>
      <h1 style="margin:0 0 6px;font-size:22px;font-weight:800;color:#111827;">{report_title}</h1>
      <p style="margin:0;font-size:13px;color:#6B7280;">To: <strong>{recipient_name}</strong> &nbsp;•&nbsp; Facility: <code style="background:#F3F4F6;padding:2px 6px;border-radius:4px;">{facility_id}</code> &nbsp;•&nbsp; {timestamp}</p>
    </div>

    <!-- Severity banner (for alerts) -->
    {"" if payload_type == "REPORT" else f'''
    <div style="margin:20px 32px 0;padding:12px 16px;background:{sev_color}1A;border:1px solid {sev_color}40;border-radius:10px;display:flex;align-items:center;gap:10px;">
      <span style="font-size:18px;">{"🚨" if severity=="CRITICAL" else "⚠️" if severity=="HIGH" else "ℹ️"}</span>
      <span style="font-size:13px;font-weight:600;color:{sev_color};">Severity: {severity}</span>
    </div>'''}

    <!-- Message -->
    <div style="padding:20px 32px 0;">
      <p style="margin:0;font-size:14px;line-height:1.65;color:#374151;">{main_message}</p>
    </div>

    <!-- KPI Table -->
    {"" if not kpi_rows else f'''
    <div style="margin:20px 32px 0;">
      <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.06em;">Key Metrics</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden;">
        {kpi_rows}
      </table>
    </div>'''}

    <!-- Items -->
    {"" if not items_html else f'''
    <div style="padding:20px 32px 0;">
      <p style="margin:0 0 10px;font-size:12px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.06em;">Action Items & Recommendations</p>
      {items_html}
    </div>'''}

    <!-- CTA Button -->
    <div style="padding:24px 32px;">
      <a href="http://127.0.0.1:8000/" style="display:inline-block;padding:12px 24px;background:#2563EB;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;">
        Open Operations Dashboard →
      </a>
    </div>

    <!-- Footer -->
    <div style="padding:16px 32px 24px;border-top:1px solid #F3F4F6;">
      <p style="margin:0;font-size:11px;color:#9CA3AF;">This is an automated notification from the <strong>Agentic FacilityOps AI Platform</strong>. Reply to this email or contact your Facility Operations Manager to take action. This message was dispatched on {timestamp}.</p>
    </div>
  </div>
</body>
</html>"""


# ─────────────────────────────────────────────────────────────────────────────
# Core send / mock functions
# ─────────────────────────────────────────────────────────────────────────────

def _log_notification(facility_id: str, recipient_email: str, department_type: str,
                      payload_type: str, subject: str, status: str, error: str = None):
    """Writes dispatch result to NOTIFICATION_LOGS table."""
    log_id = f"NL-{uuid.uuid4().hex[:8].upper()}"
    with get_db() as conn:
        conn.execute("""
            INSERT INTO notification_logs
            (log_id, facility_id, recipient_email, department_type, payload_type, subject, status, error_message, sent_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (log_id, facility_id, recipient_email, department_type,
              payload_type, subject, status, error,
              datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
    return log_id


def send_email(
    recipient_email: str,
    recipient_name: str,
    department_type: str,
    payload_type: str,         # ALERT | REPORT | MAINTENANCE_TICKET
    subject: str,
    body_data: dict,
    facility_id: str = "FAC-001",
    attachment_content: str = None,   # Markdown/text attachment
    attachment_filename: str = None,
) -> dict:
    """
    Dispatches an email to a Department Head.
    In Mock mode: logs the rendered HTML to console + DB (no actual send).
    In Live mode: sends via SMTP.
    Returns a result dict with status, log_id, and mock flag.
    """
    html_body = _build_html_email(subject, payload_type, body_data, recipient_name)
    log_id = None

    if MOCK_MODE:
        # ── Mock / Sandbox Mode ──────────────────────────────────────────────
        print(f"\n{'='*70}")
        print(f"📧 [MOCK EMAIL DISPATCH] — {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print(f"   To:        {recipient_name} <{recipient_email}>")
        print(f"   Subject:   {subject}")
        print(f"   Type:      {payload_type} | Dept: {department_type}")
        print(f"   Facility:  {facility_id}")
        print(f"   Severity:  {body_data.get('severity', 'N/A')}")
        print(f"   Body Keys: {list(body_data.keys())}")
        if attachment_filename:
            print(f"   Attachment: {attachment_filename} ({len(attachment_content or '')} chars)")
        print(f"{'='*70}\n")

        log_id = _log_notification(facility_id, recipient_email, department_type,
                                   payload_type, subject, "SENT_MOCK")
        return {
            "status": "SENT_MOCK",
            "log_id": log_id,
            "mock_mode": True,
            "recipient": recipient_email,
            "note": "SMTP not configured — email logged to database in Mock mode."
        }

    # ── Live SMTP Mode ───────────────────────────────────────────────────────
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"]    = f"FacilityOps AI <{SENDER_EMAIL}>"
        msg["To"]      = f"{recipient_name} <{recipient_email}>"
        msg.attach(MIMEText(html_body, "html"))

        # Attach report file if provided
        if attachment_content and attachment_filename:
            part = MIMEBase("application", "octet-stream")
            part.set_payload(attachment_content.encode("utf-8"))
            encoders.encode_base64(part)
            part.add_header("Content-Disposition", f"attachment; filename={attachment_filename}")
            msg.attach(part)

        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
            server.ehlo()
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            server.sendmail(SENDER_EMAIL, recipient_email, msg.as_string())

        log_id = _log_notification(facility_id, recipient_email, department_type,
                                   payload_type, subject, "SENT")
        return {"status": "SENT", "log_id": log_id, "mock_mode": False, "recipient": recipient_email}

    except Exception as exc:
        err_msg = str(exc)
        log_id = _log_notification(facility_id, recipient_email, department_type,
                                   payload_type, subject, "FAILED", error=err_msg)
        return {"status": "FAILED", "log_id": log_id, "mock_mode": False,
                "recipient": recipient_email, "error": err_msg}


# ─────────────────────────────────────────────────────────────────────────────
# High-level routing helpers
# ─────────────────────────────────────────────────────────────────────────────

def get_department_head(facility_id: str, department_type: str) -> Optional[dict]:
    """Fetches the active Department Head record for a given dept and facility."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT * FROM department_heads
            WHERE facility_id=? AND department_type=? AND is_active=1
            LIMIT 1;
        """, (facility_id, department_type))
        row = cursor.fetchone()
    return dict(row) if row else None


def dispatch_alert_to_dept_head(alert: dict, facility_id: str = "FAC-001") -> dict:
    """Route an alert to the matching Department Head based on alert_type."""
    type_to_dept = {
        "OFF_HOURS_HVAC_RUN":        "ENERGY",
        "NIGHT_HVAC_BASELINE_DRIFT": "ENERGY",
        "EXCESSIVE_LIGHTING_SCHEDULE": "ENERGY",
        "WATER_LEAK_DETECTED":       "MAINTENANCE",
        "EQUIPMENT_POWER_SURGE":     "MAINTENANCE",
    }
    dept = type_to_dept.get(alert.get("alert_type", ""), "ENERGY")
    head = get_department_head(facility_id, dept)
    if not head:
        return {"status": "NO_DEPT_HEAD", "department": dept}

    subject = f"[{alert.get('severity','HIGH')} ALERT] {alert.get('alert_type','')} — Facility {facility_id}"
    body = {
        "facility_id": facility_id,
        "severity":    alert.get("severity", "HIGH"),
        "message":     alert.get("message", ""),
        "report_title": f"Incident Alert: {alert.get('alert_type','')}",
        "kpis": {
            "alert_id":        alert.get("alert_id", ""),
            "sensor_tag":      alert.get("sensor_tag", ""),
            "confidence_score":str(alert.get("confidence_score", "")) + "%",
            "deviation":       alert.get("deviation", ""),
            "detected_at":     alert.get("created_at", ""),
        },
        "items": [{"title": "Agent Diagnosis", "description": alert.get("diagnosis", "")}],
    }
    return send_email(
        recipient_email=head["email_address"],
        recipient_name=head["head_name"],
        department_type=dept,
        payload_type="ALERT",
        subject=subject,
        body_data=body,
        facility_id=facility_id,
    )


def dispatch_report_to_dept_head(report: dict, markdown_content: str,
                                 facility_id: str = "FAC-001") -> dict:
    """Route a generated report to the matching Department Head."""
    from app.report_generator import REPORT_DEPT_MAP
    dept = REPORT_DEPT_MAP.get(report.get("report_type", ""), "EXECUTIVE_COST")
    head = get_department_head(facility_id, dept)
    if not head:
        return {"status": "NO_DEPT_HEAD", "department": dept}

    report_title = report.get("report_title", "Facility Report")
    subject = f"[REPORT] {report_title} — Facility {facility_id}"
    kpis_flat = {k: v for k, v in report.get("kpis", {}).items() if isinstance(v, (int, float, str))}
    body = {
        "facility_id":  facility_id,
        "severity":     "MEDIUM",
        "report_title": report_title,
        "message":      f"Please find the automated {report_title} attached for your review. This report was compiled by the Agentic FacilityOps AI platform for the period: {report.get('period',{}).get('range','7D')}.",
        "kpis": kpis_flat,
    }
    fname = f"{report.get('report_type','REPORT')}_{facility_id}_{datetime.now().strftime('%Y%m%d')}.md"
    return send_email(
        recipient_email=head["email_address"],
        recipient_name=head["head_name"],
        department_type=dept,
        payload_type="REPORT",
        subject=subject,
        body_data=body,
        facility_id=facility_id,
        attachment_content=markdown_content,
        attachment_filename=fname,
    )

