import nodemailer from 'nodemailer';
import type {
  DepartmentType,
  NotificationLogRecord,
  PayloadType,
} from '../types/operations';
import {
  findDepartmentHeadForRouting,
  getDepartmentHeadById,
  getFacility,
  insertNotificationLog,
} from './db.ts';

export interface EmailKpiItem {
  label: string;
  value: string;
}

export interface MaintenanceDetailPayload {
  asset_id: string;
  asset_name: string;
  issue_type: string;
  maintenance_date: string;
  severity: string;
  work_order_no?: string;
}

export interface DispatchEmailInput {
  facilityId: string;
  departmentType: DepartmentType;
  payloadType: PayloadType;
  subject: string;
  summaryText: string;
  severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  kpis?: EmailKpiItem[];
  recommendations?: string[];
  maintenanceDetails?: MaintenanceDetailPayload;
  explicitHeadId?: number;
  attachment?: {
    filename: string;
    content: Buffer;
    contentType: string;
  };
  bypassOptIn?: boolean;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const sender = process.env.SENDER_EMAIL?.trim() || 'alerts@facilityops.io';
  const configured = Boolean(host && user && pass);
  return { host, port, user, pass, sender, configured };
}

export function renderBrandedHtmlEmail(input: {
  recipientName: string;
  roleTitle: string;
  facilityLabel: string;
  departmentType: DepartmentType;
  payloadType: PayloadType;
  subject: string;
  summaryText: string;
  severity: string;
  kpis: EmailKpiItem[];
  recommendations: string[];
  maintenanceDetails?: MaintenanceDetailPayload;
  attachmentName?: string | null;
}): string {
  const isCritical = input.severity === 'CRITICAL' || input.severity === 'HIGH';
  const headerColor = isCritical ? '#E11D48' : '#2563EB';
  const badgeBg = isCritical ? '#FFE4E6' : '#DBEAFE';
  const badgeText = isCritical ? '#9F1239' : '#1E40AF';

  const kpiCardsHtml =
    input.kpis.length > 0
      ? `<table width="100%" cellpadding="0" cellspacing="8" style="margin:16px 0;">
          <tr>
            ${input.kpis
              .slice(0, 4)
              .map(
                (k) => `<td style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:10px 12px;vertical-align:top;">
                  <div style="font-size:10px;text-transform:uppercase;color:#64748B;font-weight:700;">${k.label}</div>
                  <div style="font-size:14px;font-weight:700;color:#0F172A;margin-top:4px;font-family:monospace;">${k.value}</div>
                </td>`
              )
              .join('')}
          </tr>
        </table>`
      : '';

  const maintenanceTableHtml = input.maintenanceDetails
    ? `<div style="margin:16px 0;border:1px solid #FECDD3;background:#FFF1F2;border-radius:10px;padding:14px;">
        <div style="font-size:12px;font-weight:700;color:#9F1239;margin-bottom:8px;">
          Repair Ticket &amp; Equipment Details
        </div>
        <table width="100%" cellpadding="5" cellspacing="0" style="font-size:12px;color:#0F172A;">
          <tr><td width="35%" style="color:#64748B;">Equipment ID:</td><td style="font-family:monospace;font-weight:700;">${input.maintenanceDetails.asset_id}</td></tr>
          <tr><td style="color:#64748B;">Machine Name:</td><td><strong>${input.maintenanceDetails.asset_name}</strong></td></tr>
          ${input.maintenanceDetails.work_order_no ? `<tr><td style="color:#64748B;">Repair Ticket:</td><td style="font-family:monospace;font-weight:700;">${input.maintenanceDetails.work_order_no}</td></tr>` : ''}
          <tr><td style="color:#64748B;">Problem Found:</td><td>${input.maintenanceDetails.issue_type}</td></tr>
          <tr><td style="color:#64748B;">Check By Date:</td><td style="font-family:monospace;">${input.maintenanceDetails.maintenance_date}</td></tr>
          <tr><td style="color:#64748B;">Urgency:</td><td><span style="background:#E11D48;color:#FFFFFF;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;">${input.maintenanceDetails.severity}</span></td></tr>
        </table>
      </div>`
    : '';

  const recsHtml =
    input.recommendations.length > 0
      ? `<div style="margin-top:16px;padding-top:14px;border-top:1px solid #E2E8F0;">
          <div style="font-size:12px;font-weight:700;color:#0F172A;margin-bottom:8px;">Suggested Next Steps</div>
          <ul style="margin:0;padding-left:18px;color:#334155;font-size:13px;line-height:1.6;">
            ${input.recommendations.map((r) => `<li>${r}</li>`).join('')}
          </ul>
        </div>`
      : '';

  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F172A;">
  <table width="100%" max-width="640" align="center" cellpadding="0" cellspacing="0" style="max-width:640px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:${headerColor};padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">
          Building Energy &amp; Operations · ${input.facilityLabel}
        </div>
        <h1 style="margin:6px 0 0;font-size:18px;line-height:1.3;">${input.subject}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px;">
        <div style="margin-bottom:14px;">
          <span style="display:inline-block;background:${badgeBg};color:${badgeText};font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;">
            ${input.payloadType === 'MAINTENANCE_TICKET' ? 'Repair Ticket' : input.payloadType === 'REPORT' ? 'Report' : 'Alert'} · ${input.severity}
          </span>
          <span style="font-size:12px;color:#64748B;margin-left:8px;">
            Sent to ${input.departmentType} Team
          </span>
        </div>

        <p style="font-size:13px;color:#334155;line-height:1.6;margin:0 0 12px;">
          Hello <strong>${input.recipientName}</strong> (${input.roleTitle}),
        </p>
        <p style="font-size:13px;color:#334155;line-height:1.6;margin:0 0 12px;">
          ${input.summaryText}
        </p>

        ${kpiCardsHtml}
        ${maintenanceTableHtml}
        ${recsHtml}

        ${
          input.attachmentName
            ? `<div style="margin-top:16px;padding:10px 12px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;font-size:12px;color:#166534;">
                📎 Attached File: <strong>${input.attachmentName}</strong>
              </div>`
            : ''
        }
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;">
        Automatic Building Update · ${new Date().toISOString()}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function dispatchNotification(
  input: DispatchEmailInput
): Promise<NotificationLogRecord> {
  const head = input.explicitHeadId
    ? getDepartmentHeadById(input.explicitHeadId)
    : findDepartmentHeadForRouting(input.facilityId, input.departmentType);

  if (!head) {
    throw new Error(
      `No Department Head registered for ${input.departmentType} at ${input.facilityId}. Add a contact in Department Directory.`
    );
  }

  if (!input.bypassOptIn) {
    if (input.payloadType !== 'REPORT' && !head.notify_on_critical_alerts) {
      throw new Error(
        `${head.head_name} (${head.email_address}) has disabled critical alert notifications.`
      );
    }
    if (input.payloadType === 'REPORT' && !head.auto_send_scheduled_reports) {
      throw new Error(
        `${head.head_name} (${head.email_address}) has disabled scheduled report delivery.`
      );
    }
  }

  const facility = getFacility(input.facilityId);
  const facilityLabel = facility ? `${facility.facility_id} · ${facility.name}` : input.facilityId;
  const severity = input.severity || 'INFO';

  const renderedHtml = renderBrandedHtmlEmail({
    recipientName: head.head_name,
    roleTitle: head.role_title,
    facilityLabel,
    departmentType: input.departmentType,
    payloadType: input.payloadType,
    subject: input.subject,
    summaryText: input.summaryText,
    severity,
    kpis: input.kpis || [],
    recommendations: input.recommendations || [],
    maintenanceDetails: input.maintenanceDetails,
    attachmentName: input.attachment?.filename || null,
  });

  const smtp = getSmtpConfig();
  let status: 'SENT' | 'FAILED' = 'SENT';
  const deliveryMode: 'SMTP' | 'SANDBOX' = smtp.configured ? 'SMTP' : 'SANDBOX';

  if (smtp.configured) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.port === 465,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
      });

      await transporter.sendMail({
        from: smtp.sender,
        to: head.email_address,
        subject: input.subject,
        html: renderedHtml,
        attachments: input.attachment
          ? [
              {
                filename: input.attachment.filename,
                content: input.attachment.content,
                contentType: input.attachment.contentType,
              },
            ]
          : undefined,
      });
    } catch (err) {
      status = 'FAILED';
      console.error('[SMTP Dispatch Failed]', err);
    }
  } else {
    console.log(
      `[EMAIL SANDBOX] -> To: ${head.email_address} (${head.department_type}) | Subject: ${input.subject} | Attachment: ${input.attachment?.filename || 'none'}`
    );
  }

  return insertNotificationLog({
    facility_id: input.facilityId,
    recipient_email: head.email_address,
    recipient_name: head.head_name,
    department_type: head.department_type,
    payload_type: input.payloadType,
    subject: input.subject,
    status,
    delivery_mode: deliveryMode,
    rendered_html: renderedHtml,
    attachment_name: input.attachment?.filename || null,
  });
}

export async function sendTestEmailToHead(headId: number): Promise<NotificationLogRecord> {
  const head = getDepartmentHeadById(headId);
  if (!head) {
    throw new Error('Department Head not found.');
  }

  return dispatchNotification({
    facilityId: head.facility_id,
    departmentType: head.department_type,
    payloadType: 'ALERT',
    subject: `Test Email Check — ${head.department_type} Team`,
    summaryText: `This test confirms that automatic building alerts, repair tickets, and reports are set up properly for your email address.`,
    severity: 'INFO',
    kpis: [
      { label: 'Building', value: head.facility_id },
      { label: 'Team', value: head.department_type },
      { label: 'Alert Emails', value: head.notify_on_critical_alerts ? 'On' : 'Off' },
      { label: 'Report Emails', value: head.auto_send_scheduled_reports ? 'On' : 'Off' },
    ],
    recommendations: [
      'No action needed. Future alerts and reports for your team will be sent here automatically.',
    ],
    explicitHeadId: head.head_id,
    bypassOptIn: true,
  });
}
