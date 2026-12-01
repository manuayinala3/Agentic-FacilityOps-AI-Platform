export type ZoneCategory =
  | 'Office Floors'
  | 'Meeting Rooms'
  | 'Common Areas'
  | 'Parking Areas';

export type ZoneDensityStatus =
  | 'Normal'
  | 'High Density'
  | 'Overcrowded'
  | 'Underutilized';

export type SecurityIncidentStatus =
  | 'Open'
  | 'Investigating'
  | 'Escalated'
  | 'Resolved';

export type SecurityEventCategory =
  | 'Access Control'
  | 'CCTV Analytics'
  | 'Visitor Tracking'
  | 'Perimeter';

export type VisitorStatus = 'Active' | 'Escorted' | 'Flagged' | 'Checked Out';

export type AccessResult = 'Granted' | 'Denied' | 'Tailgate Alert' | 'After-Hours';

export type SecurityRuleCode =
  | 'R1'
  | 'R2'
  | 'R3'
  | 'R4'
  | 'R5'
  | 'R6'
  | 'R7'
  | 'R8'
  | 'R9'
  | 'R10';

export interface SecurityRuleEvaluation {
  rule_no: number;
  rule_code: SecurityRuleCode;
  rule_name: string;
  trigger_condition: string;
  category: SecurityEventCategory;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  status: 'Triggered' | 'Armed';
  matches_count: number;
  last_triggered_at: string | null;
  last_zone: string | null;
}

export interface OccupancyZoneRecord {
  zone_id: string;
  facility_id: string;
  zone_name: string;
  floor_label: string;
  category: ZoneCategory;
  capacity: number;
  current_occupancy: number;
  active_visitors: number;
  utilization_pct: number;
  peak_window: string;
  hvac_sync_status: string;
  status: ZoneDensityStatus;
  forecast_next_4h_pct: number;
  camera_count: number;
  door_status: 'Secured' | 'Badge Required' | 'Alert Flagged';
  recommended_action: string;
}

export interface ZoneCategoryDistribution {
  category: ZoneCategory;
  current_occupancy: number;
  capacity: number;
  utilization_pct: number;
  active_visitors: number;
  zone_count: number;
}

export interface OccupancyHourlyPoint {
  hour_label: string;
  timestamp: string;
  actual_occupancy: number;
  forecast_occupancy: number;
  capacity: number;
  actual_pct: number;
  forecast_pct: number;
  visitors: number;
}

export interface OccupancyForecastBenchmark {
  facility_id: string;
  accuracy_pct: number;
  mape_pct: number;
  mae_people: number;
  r2_score: number;
  sample_points: number;
  target_accuracy_pct: number;
  meets_milestone_criteria: boolean;
  evaluated_at: string;
}

export interface SecurityEventRecord {
  sec_id: number;
  facility_id: string;
  zone_name: string;
  event_type: string;
  category: SecurityEventCategory;
  camera_or_badge: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  details: string;
  occurred_at: string;
  status: SecurityIncidentStatus;
  assigned_officer: string;
  investigation_notes: string;
  rule_code?: SecurityRuleCode | string | null;
  rule_name?: string | null;
}

export interface VisitorPassRecord {
  visitor_id: string;
  facility_id: string;
  visitor_name: string;
  company: string;
  host_name: string;
  badge_id: string;
  assigned_zone: string;
  check_in_at: string;
  expected_out_at: string;
  status: VisitorStatus;
}

export interface AccessDoorLogRecord {
  access_id: number;
  facility_id: string;
  door_name: string;
  zone_name: string;
  badge_id: string;
  person_name: string;
  access_result: AccessResult;
  timestamp: string;
}

export interface OccupancySecurityInsight {
  insight_id: string;
  agent: 'Occupancy Agent' | 'Security Agent';
  priority: 'High' | 'Medium' | 'Low';
  facility_id: string;
  zone_id?: string;
  title: string;
  summary: string;
  action_label: string;
}

export interface OccupancySecurityKpis {
  occupancy_rate_pct: number;
  total_occupancy: number;
  total_capacity: number;
  active_visitors: number;
  security_events_count: number;
  open_security_events_count: number;
  unauthorized_access_count: number;
  overcrowded_zones_count: number;
  forecast_accuracy_pct: number;
}

export interface OccupancySecurityOverviewResponse {
  facility_id: string;
  kpis: OccupancySecurityKpis;
  category_distribution: ZoneCategoryDistribution[];
  zones: OccupancyZoneRecord[];
  hourly_forecast: OccupancyHourlyPoint[];
  benchmark: OccupancyForecastBenchmark;
  security_events: SecurityEventRecord[];
  visitors: VisitorPassRecord[];
  access_logs: AccessDoorLogRecord[];
  security_rules: SecurityRuleEvaluation[];
  insights: OccupancySecurityInsight[];
}
