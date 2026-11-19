export type DepartmentType =
  | 'ENERGY'
  | 'MAINTENANCE'
  | 'SECURITY'
  | 'OCCUPANCY'
  | 'EXECUTIVE_COST';

export type PayloadType = 'ALERT' | 'REPORT' | 'MAINTENANCE_TICKET';

export type ReportType =
  | 'ENERGY_SUSTAINABILITY'
  | 'PREDICTIVE_MAINTENANCE'
  | 'SECURITY_OCCUPANCY'
  | 'EXECUTIVE_COST_ROI';

export type DateRangePreset = '24H' | '7D' | '30D' | 'Custom';

export type ReportDocumentFormat = 'pdf' | 'docx' | 'md';

export interface FacilityRecord {
  facility_id: string;
  name: string;
  location: string;
  total_sqft: number;
  health_score: number;
  created_at: string;
}

export interface DepartmentHeadRecord {
  head_id: number;
  facility_id: string;
  department_type: DepartmentType;
  head_name: string;
  email_address: string;
  role_title: string;
  notify_on_critical_alerts: boolean;
  auto_send_scheduled_reports: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationLogRecord {
  log_id: number;
  facility_id: string;
  recipient_email: string;
  recipient_name: string;
  department_type: DepartmentType;
  payload_type: PayloadType;
  subject: string;
  status: 'SENT' | 'FAILED';
  delivery_mode: 'SMTP' | 'SANDBOX';
  rendered_html: string;
  attachment_name: string | null;
  sent_at: string;
}

export interface SmtpStatusInfo {
  configured: boolean;
  host: string;
  port: number;
  user: string;
  senderEmail: string;
  missingVars: string[];
}

export interface ReportKpiBadge {
  label: string;
  value: string;
  delta?: string;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
}

export interface ReportTableSection {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface CompiledReportData {
  reportType: ReportType;
  title: string;
  subtitle: string;
  targetDepartment: DepartmentType;
  facilityId: string;
  facilityName: string;
  facilityLocation: string;
  dateRange: DateRangePreset;
  periodLabel: string;
  generatedAt: string;
  executiveSummary: string;
  kpis: ReportKpiBadge[];
  tables: ReportTableSection[];
  recommendations: string[];
}

export interface MaintenanceAlertItem {
  id: string;
  facility_id: string;
  asset_id: string;
  asset_name: string;
  issue_type: string;
  maintenance_date: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  work_order_no: string;
  department_type: DepartmentType;
  summary: string;
  status: string;
}

export interface SecurityOccupancyEventItem {
  id: string;
  facility_id: string;
  zone: string;
  event_type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  camera_or_badge: string;
  timestamp: string;
  details: string;
}
