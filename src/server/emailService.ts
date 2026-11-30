import nodemailer from 'nodemailer';
import type {
  DepartmentHeadRecord,
  DepartmentType,
  NotificationLogRecord,
  PayloadType,
  SmtpStatusInfo,
} from '../types/operations';
import {
  findDepartmentHeadsForRouting,
  getDepartmentHeadById,
  getDepartmentHeadsByIds,
  getFacility,
  insertNotificationLog,
} from './db.ts';

export const DEFAULT_GMAIL_SENDER = 'manuayinala312612@gmail.com';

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
  recipientHeadIds?: number[];
  attachment?: {
    filename: string;
    content: Buffer;
    contentType: string;
  };
  bypassOptIn?: boolean;
}

export interface BatchDispatchResult {
  primaryLog: NotificationLogRecord;
  logs: NotificationLogRecord[];
  sentCount: number;
  failedCount: number;
  senderEmail: string;
  errors: string[];
}

function getSmtpConfig() {
  const envHost = process.env.SMTP_HOST?.trim() || '';
  const host = envHost.includes('.') ? envHost : 'smtp.gmail.com';

  const parsedPort = Number(process.env.SMTP_PORT);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  const envUser = process.env.SMTP_USER?.trim() || '';
  const user = envUser.includes('@') ? envUser : DEFAULT_GMAIL_SENDER;

  const gmailAppPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const pass = gmailAppPass || smtpPass;

  // Gmail SMTP requires the From address to match the authenticated Gmail account
  const senderEmail = host === 'smtp.gmail.com' ? user : (process.env.SENDER_EMAIL?.trim() || user);
  const fromHeader = `Building Energy & Operations <${senderEmail}>`;
  const configured = Boolean(host && user && pass);
  const missingVars: string[] = [];
  if (!pass) {
    missingVars.push('GMAIL_APP_PASSWORD (or SMTP_PASS)');
  }
  return {
    host,
    port,
    user,
    pass,
    senderEmail,
    fromHeader,
    configured,
    missingVars,
  };
}

export function getSmtpStatus(): SmtpStatusInfo {
  const cfg = getSmtpConfig();
  return {
    configured: cfg.configured,
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    senderEmail: cfg.senderEmail,
    missingVars: cfg.missingVars,
  };
}

function createGmailTransporter() {
  const smtp = getSmtpConfig();
  if (!smtp.configured) {
    throw new Error(
      `Gmail SMTP is not configured. Add ${smtp.missingVars.join(' & ')} for ${smtp.user} in AI Studio Secrets so emails can send for real.`
    );
  }
  return {
    smtp,
    transporter: nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    }),
  };
}

export async function verifySmtpConnection(): Promise<{
  ok: boolean;
  host: string;
  port: number;
  user: string;
  senderEmail: string;
}> {
  const { smtp, transporter } = createGmailTransporter();
  try {
    await transporter.verify();
    return {
      ok: true,
      host: smtp.host,
      port: smtp.port,
      user: smtp.user,
      senderEmail: smtp.senderEmail,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (rawMsg.includes('535') || rawMsg.toLowerCase().includes('username and password not accepted')) {
      throw new Error(
        `Gmail rejected login for ${smtp.user}. Make sure 2-Step Verification is enabled and you added a 16-character Google App Password (not your regular Gmail password) in AI Studio Secrets.`
      );
    }
    throw new Error(`Gmail SMTP verification failed (${smtp.host}:${smtp.port}): ${rawMsg}`);
  }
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
                Attached File: <strong>${input.attachmentName}</strong>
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

function resolveRecipients(input: DispatchEmailInput): DepartmentHeadRecord[] {
  if (Array.isArray(input.recipientHeadIds) && input.recipientHeadIds.length > 0) {
    const selected = getDepartmentHeadsByIds(input.recipientHeadIds);
    if (selected.length === 0) {
      throw new Error('None of the selected Manager Mails contacts were found.');
    }
    return selected;
  }

  if (input.explicitHeadId) {
    const one = getDepartmentHeadById(input.explicitHeadId);
    if (!one) {
      throw new Error('Selected Manager Mails contact was not found.');
    }
    return [one];
  }

  const matched = findDepartmentHeadsForRouting(input.facilityId, input.departmentType);
  if (matched.length === 0) {
    throw new Error(
      `No Manager registered for ${input.departmentType} at ${input.facilityId}. Add an email in Manager Mails first.`
    );
  }

  if (input.bypassOptIn) {
    return matched;
  }

  const optedIn = matched.filter((head) =>
    input.payloadType === 'REPORT'
      ? head.auto_send_scheduled_reports
      : head.notify_on_critical_alerts
  );

  if (optedIn.length === 0) {
    const first = matched[0];
    throw new Error(
      input.payloadType === 'REPORT'
        ? `${first.head_name} (${first.email_address}) has disabled scheduled report delivery.`
        : `${first.head_name} (${first.email_address}) has disabled critical alert notifications.`
    );
  }

  return optedIn;
}

export async function dispatchNotificationBatch(
  input: DispatchEmailInput
): Promise<BatchDispatchResult> {
  const recipients = resolveRecipients(input);
  const { smtp, transporter } = createGmailTransporter();

  const facility = input.facilityId === 'ALL' ? undefined : getFacility(input.facilityId);
  const facilityLabel =
    input.facilityId === 'ALL'
      ? 'ALL · All Buildings (Campus Portfolio)'
      : facility
      ? `${facility.facility_id} · ${facility.name}`
      : input.facilityId;
  const severity = input.severity || 'INFO';

  const logs: NotificationLogRecord[] = [];
  const errors: string[] = [];
  let sentCount = 0;
  let failedCount = 0;

  for (const head of recipients) {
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

    let status: 'SENT' | 'FAILED' = 'SENT';

    try {
      await transporter.sendMail({
        from: smtp.fromHeader,
        replyTo: smtp.senderEmail,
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
      sentCount += 1;
    } catch (err) {
      status = 'FAILED';
      failedCount += 1;
      const rawMsg = err instanceof Error ? err.message : String(err);
      const readableError =
        rawMsg.includes('535') || rawMsg.toLowerCase().includes('username and password not accepted')
          ? `Gmail rejected login for ${smtp.user}. Ensure GMAIL_APP_PASSWORD in AI Studio Secrets is a valid 16-character Google App Password.`
          : rawMsg;
      errors.push(`${head.email_address}: ${readableError}`);
      console.error(`[Gmail SMTP Dispatch Failed -> ${head.email_address}]`, err);
    }

    const logRecord = insertNotificationLog({
      facility_id: input.facilityId,
      recipient_email: head.email_address,
      recipient_name: head.head_name,
      department_type: head.department_type,
      payload_type: input.payloadType,
      subject: input.subject,
      status,
      delivery_mode: 'SMTP',
      rendered_html: renderedHtml,
      attachment_name: input.attachment?.filename || null,
    });
    logs.push(logRecord);
  }

  if (sentCount === 0) {
    throw new Error(
      errors[0] || `Gmail SMTP failed to send from ${smtp.senderEmail}.`
    );
  }

  return {
    primaryLog: logs[0],
    logs,
    sentCount,
    failedCount,
    senderEmail: smtp.senderEmail,
    errors,
  };
}

export async function dispatchNotification(
  input: DispatchEmailInput
): Promise<NotificationLogRecord> {
  const result = await dispatchNotificationBatch(input);
  return result.primaryLog;
}

export async function sendTestEmailToHead(
  headId: number,
  overrides?: {
    recipientHeadIds?: number[];
    subject?: string;
    summaryText?: string;
  }
): Promise<BatchDispatchResult> {
  const head = getDepartmentHeadById(headId);
  if (!head) {
    throw new Error('Department Head not found.');
  }

  return dispatchNotificationBatch({
    facilityId: head.facility_id,
    departmentType: head.department_type,
    payloadType: 'ALERT',
    subject: overrides?.subject?.trim() || `Test Email Check — ${head.department_type} Team`,
    summaryText:
      overrides?.summaryText?.trim() ||
      `This test confirms that real Gmail alerts, repair tickets, and reports from ${DEFAULT_GMAIL_SENDER} are working for your email address.`,
    severity: 'INFO',
    kpis: [
      { label: 'Building', value: head.facility_id },
      { label: 'Team', value: head.department_type },
      { label: 'Alert Emails', value: head.notify_on_critical_alerts ? 'On' : 'Off' },
      { label: 'Report Emails', value: head.auto_send_scheduled_reports ? 'On' : 'Off' },
    ],
    recommendations: [
      'No action needed. Future alerts, repair tickets, and reports for your team will arrive from this sender.',
    ],
    explicitHeadId: head.head_id,
    recipientHeadIds: overrides?.recipientHeadIds,
    bypassOptIn: true,
  });
}
