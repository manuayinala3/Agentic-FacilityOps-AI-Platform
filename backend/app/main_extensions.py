
# ═══════════════════════════════════════════════════════════════════════════════
# FEATURE 1: AUTOMATED REPORT & DOCUMENT GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

class ReportRequest(BaseModel):
    report_type: str          # ENERGY_SUSTAINABILITY | PREDICTIVE_MAINTENANCE | SECURITY_OCCUPANCY | EXECUTIVE_COST_ROI
    facility_id: str = "FAC-001"
    range_code: str = "7D"    # 24H | 7D | 30D | CUSTOM
    custom_start: Optional[str] = None
    custom_end: Optional[str] = None
    send_email: bool = False   # if True, auto-dispatch to matching dept head

@app.post("/api/reports/generate")
def generate_facility_report(req: ReportRequest):
    """
    Generates a structured Facility Intelligence Report.
    Returns full JSON payload + rendered Markdown body.
    Optionally dispatches to matching Department Head via email.
    """
    try:
        report = generate_report(
            report_type=req.report_type,
            facility_id=req.facility_id,
            range_code=req.range_code,
            custom_start=req.custom_start,
            custom_end=req.custom_end,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    md_content = render_markdown_report(report)
    email_result = None

    if req.send_email:
        email_result = dispatch_report_to_dept_head(report, md_content, req.facility_id)

    return {
        "status": "SUCCESS",
        "report": report,
        "markdown": md_content,
        "email_dispatch": email_result,
        "mock_email_mode": MOCK_MODE,
    }

@app.get("/api/reports/types")
def get_report_types():
    """Returns available report types with metadata."""
    return {
        "report_types": [
            {
                "id": "ENERGY_SUSTAINABILITY",
                "label": "Energy & Sustainability Report",
                "icon": "⚡",
                "department": "ENERGY",
                "description": "Total energy (MWh), water, HVAC/Lighting distribution, efficiency score, carbon metrics, and AI recommendations.",
                "color": "#10B981",
            },
            {
                "id": "PREDICTIVE_MAINTENANCE",
                "label": "Predictive Maintenance & Asset Health",
                "icon": "🔧",
                "department": "MAINTENANCE",
                "description": "Monitored assets, equipment health distribution (Excellent/Good/Warning/Critical), predicted failures, active work orders.",
                "color": "#F59E0B",
            },
            {
                "id": "SECURITY_OCCUPANCY",
                "label": "Security & Occupancy Intelligence Digest",
                "icon": "🔐",
                "department": "SECURITY",
                "description": "Zone occupancy breakdown, active visitors, unauthorized access attempts, and CCTV anomaly logs.",
                "color": "#8B5CF6",
            },
            {
                "id": "EXECUTIVE_COST_ROI",
                "label": "Executive Cost & ROI Summary",
                "icon": "💼",
                "department": "EXECUTIVE_COST",
                "description": "Facility health score, cost reduction %, monthly savings, and cross-agent optimization portfolio.",
                "color": "#2563EB",
            },
        ]
    }

@app.get("/api/reports/export/markdown")
def export_report_markdown(
    report_type: str = "ENERGY_SUSTAINABILITY",
    facility_id: str = "FAC-001",
    range_code: str = "7D",
):
    """Streams a generated report as a downloadable Markdown (.md) file."""
    try:
        report = generate_report(report_type=report_type, facility_id=facility_id, range_code=range_code)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    md = render_markdown_report(report)
    fname = f"{report_type}_{facility_id}_{datetime.now().strftime('%Y%m%d')}.md"
    return Response(
        content=md,
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename={fname}"}
    )


# ═══════════════════════════════════════════════════════════════════════════════
# FEATURE 2A: DEPARTMENT HEAD DIRECTORY CRUD
# ═══════════════════════════════════════════════════════════════════════════════

class DeptHeadCreate(BaseModel):
    facility_id: str
    department_type: str
    head_name: str
    email_address: str
    role_title: str
    notify_on_critical_alerts: bool = True
    auto_send_scheduled_reports: bool = True

class DeptHeadUpdate(BaseModel):
    head_name: Optional[str] = None
    email_address: Optional[str] = None
    role_title: Optional[str] = None
    notify_on_critical_alerts: Optional[bool] = None
    auto_send_scheduled_reports: Optional[bool] = None
    is_active: Optional[bool] = None

@app.get("/api/dept-heads")
def get_department_heads(facility_id: Optional[str] = None):
    """Returns all department heads, optionally filtered by facility."""
    with get_db() as conn:
        cursor = conn.cursor()
        if facility_id:
            cursor.execute(
                "SELECT * FROM department_heads WHERE facility_id=? ORDER BY department_type ASC;",
                (facility_id,)
            )
        else:
            cursor.execute("SELECT * FROM department_heads ORDER BY facility_id, department_type ASC;")
        heads = [dict(r) for r in cursor.fetchall()]
    return {"department_heads": heads, "count": len(heads)}

@app.post("/api/dept-heads")
def create_department_head(head: DeptHeadCreate):
    """Creates a new Department Head record."""
    head_id = f"DH-{uuid.uuid4().hex[:6].upper()}"
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        try:
            conn.execute("""
                INSERT INTO department_heads
                (head_id, facility_id, department_type, head_name, email_address, role_title,
                 notify_on_critical_alerts, auto_send_scheduled_reports, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """, (
                head_id, head.facility_id, head.department_type, head.head_name,
                head.email_address, head.role_title,
                int(head.notify_on_critical_alerts), int(head.auto_send_scheduled_reports),
                now, now
            ))
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))
    return {"status": "CREATED", "head_id": head_id}

@app.put("/api/dept-heads/{head_id}")
def update_department_head(head_id: str, update: DeptHeadUpdate):
    """Updates an existing Department Head record."""
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM department_heads WHERE head_id=?;", (head_id,))
        existing = cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Department Head not found")

        fields, values = [], []
        if update.head_name is not None:
            fields.append("head_name=?"); values.append(update.head_name)
        if update.email_address is not None:
            fields.append("email_address=?"); values.append(update.email_address)
        if update.role_title is not None:
            fields.append("role_title=?"); values.append(update.role_title)
        if update.notify_on_critical_alerts is not None:
            fields.append("notify_on_critical_alerts=?"); values.append(int(update.notify_on_critical_alerts))
        if update.auto_send_scheduled_reports is not None:
            fields.append("auto_send_scheduled_reports=?"); values.append(int(update.auto_send_scheduled_reports))
        if update.is_active is not None:
            fields.append("is_active=?"); values.append(int(update.is_active))

        fields.append("updated_at=?"); values.append(now)
        values.append(head_id)
        cursor.execute(f"UPDATE department_heads SET {', '.join(fields)} WHERE head_id=?;", values)
    return {"status": "UPDATED", "head_id": head_id}

@app.delete("/api/dept-heads/{head_id}")
def delete_department_head(head_id: str):
    """Soft-deletes (deactivates) a Department Head."""
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT head_id FROM department_heads WHERE head_id=?;", (head_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Department Head not found")
        cursor.execute("UPDATE department_heads SET is_active=0, updated_at=? WHERE head_id=?;", (now, head_id))
    return {"status": "DELETED", "head_id": head_id}


# ═══════════════════════════════════════════════════════════════════════════════
# FEATURE 2B: EMAIL DISPATCH ACTIONS
# ═══════════════════════════════════════════════════════════════════════════════

class TestEmailRequest(BaseModel):
    head_id: str
    facility_id: str = "FAC-001"

class AlertDispatchRequest(BaseModel):
    alert_id: str
    facility_id: str = "FAC-001"

class ReportEmailRequest(BaseModel):
    report_type: str
    facility_id: str = "FAC-001"
    range_code: str = "7D"

@app.post("/api/email/send-test")
def send_test_email(req: TestEmailRequest):
    """Sends a test email to a Department Head to verify dispatch config."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM department_heads WHERE head_id=?;", (req.head_id,))
        head = cursor.fetchone()
    if not head:
        raise HTTPException(status_code=404, detail="Department Head not found")
    head = dict(head)

    result = send_email(
        recipient_email=head["email_address"],
        recipient_name=head["head_name"],
        department_type=head["department_type"],
        payload_type="ALERT",
        subject=f"[TEST] FacilityOps AI — Email Dispatch Verification for {head['department_type']}",
        body_data={
            "facility_id": req.facility_id,
            "severity": "LOW",
            "report_title": "Email Dispatch Test",
            "message": f"This is a test email from the Agentic FacilityOps AI Platform. Your dispatch configuration for the {head['department_type']} department is active. No action is required.",
            "kpis": {
                "head_name": head["head_name"],
                "role_title": head["role_title"],
                "department": head["department_type"],
                "email_address": head["email_address"],
                "platform_mode": "Mock (SMTP sandbox)" if MOCK_MODE else "Live SMTP",
            }
        },
        facility_id=req.facility_id,
    )
    return {"status": "SUCCESS", "email_result": result, "mock_mode": MOCK_MODE}

@app.post("/api/email/dispatch-alert")
def dispatch_alert_email(req: AlertDispatchRequest):
    """Dispatches a specific alert to the matching Department Head via email."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM alerts WHERE alert_id=?;", (req.alert_id,))
        alert = cursor.fetchone()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    result = dispatch_alert_to_dept_head(dict(alert), req.facility_id)

    # Log to audit trail
    with get_db() as conn:
        log_id = f"LOG-{uuid.uuid4().hex[:8]}"
        conn.execute("""
            INSERT INTO audit_logs (log_id, facility_id, actor, action, details, category, created_at)
            VALUES (?, ?, 'Email Dispatch Agent', 'Alert Escalated via Email', ?, 'DISPATCH', ?)
        """, (
            log_id, req.facility_id,
            f"Alert {req.alert_id} dispatched to {result.get('recipient','N/A')}. Status: {result.get('status')}",
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))
    return {"status": "SUCCESS", "dispatch_result": result, "mock_mode": MOCK_MODE}

@app.post("/api/email/dispatch-report")
def dispatch_report_email(req: ReportEmailRequest):
    """Generates a report and dispatches it to the matching Department Head."""
    try:
        report = generate_report(
            report_type=req.report_type,
            facility_id=req.facility_id,
            range_code=req.range_code,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    md_content = render_markdown_report(report)
    result = dispatch_report_to_dept_head(report, md_content, req.facility_id)

    with get_db() as conn:
        log_id = f"LOG-{uuid.uuid4().hex[:8]}"
        conn.execute("""
            INSERT INTO audit_logs (log_id, facility_id, actor, action, details, category, created_at)
            VALUES (?, ?, 'Report Generator Agent', 'Report Emailed to Dept Head', ?, 'DISPATCH', ?)
        """, (
            log_id, req.facility_id,
            f"{report.get('report_title','')} dispatched to {result.get('recipient','N/A')}. Status: {result.get('status')}",
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))
    return {"status": "SUCCESS", "report_title": report.get("report_title"), "dispatch_result": result, "mock_mode": MOCK_MODE}


# ═══════════════════════════════════════════════════════════════════════════════
# FEATURE 2C: NOTIFICATION LOGS (Delivery Audit)
# ═══════════════════════════════════════════════════════════════════════════════

@app.get("/api/notification-logs")
def get_notification_logs(facility_id: Optional[str] = None, limit: int = 50):
    """Returns the email dispatch audit trail."""
    with get_db() as conn:
        cursor = conn.cursor()
        if facility_id:
            cursor.execute(
                "SELECT * FROM notification_logs WHERE facility_id=? ORDER BY sent_at DESC LIMIT ?;",
                (facility_id, limit)
            )
        else:
            cursor.execute("SELECT * FROM notification_logs ORDER BY sent_at DESC LIMIT ?;", (limit,))
        logs = [dict(r) for r in cursor.fetchall()]
    return {"notification_logs": logs, "count": len(logs), "mock_mode": MOCK_MODE}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

