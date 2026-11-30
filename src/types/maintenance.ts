export type AssetType =
  | 'Chiller'
  | 'AHU'
  | 'Water Pump'
  | 'Cooling Tower'
  | 'Transformer'
  | 'Elevator'
  | 'Backup Generator';

export type HealthTier = 'Excellent' | 'Good' | 'Warning' | 'Critical';

export type AssetStatus =
  | 'Operational'
  | 'Degraded'
  | 'Critical'
  | 'Under Maintenance';

export type WorkOrderStatus =
  | 'Open — Escalation Ready'
  | 'Scheduled Check'
  | 'In Progress'
  | 'Resolved';

export type WorkOrderSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type VibrationZone = 'good' | 'acceptable' | 'warning' | 'critical';

export interface MaintenanceAsset {
  asset_id: string;
  facility_id: string;
  name: string;
  asset_type: AssetType;
  location: string;
  health_score: number;
  health_tier: HealthTier;
  status: AssetStatus;
  vibration_mm_s: number;
  temp_c: number;
  pressure_psi: number;
  runtime_hours: number;
  predicted_failure_hours: number;
  active_work_order_no: string | null;
  last_maintenance_date: string | null;
  installed_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkOrderRecord {
  id: string;
  work_order_no: string;
  asset_id: string;
  asset_name: string;
  facility_id: string;
  health_tier: HealthTier;
  issue_type: string;
  predicted_failure_window: string;
  severity: WorkOrderSeverity;
  maintenance_date: string;
  status: WorkOrderStatus;
  assigned_technician: string | null;
  estimated_cost_inr: number;
  downtime_avoided_hours: number;
  created_at: string;
  updated_at: string;
}

export interface SensorReadingRecord {
  reading_id: number;
  asset_id: string;
  timestamp: string;
  vibration_mm_s: number;
  temp_c: number;
  pressure_psi: number;
  power_kw: number;
  is_anomaly: number;
  anomaly_type: string | null;
}

export interface HealthDistributionStats {
  excellent_pct: number;
  good_pct: number;
  warning_pct: number;
  critical_pct: number;
  excellent_count: number;
  good_count: number;
  warning_count: number;
  critical_count: number;
}

export interface MaintenanceKpis {
  assets_monitored: number;
  maintenance_tickets: number;
  total_tickets: number;
  predicted_failures: number;
  downtime_reduction_pct: number;
  estimated_monthly_savings_inr: number;
  total_downtime_avoided_hours: number;
  health_distribution: HealthDistributionStats;
}

export interface PipelineBenchmarkMetrics {
  accuracy_pct: number;
  precision_pct: number;
  recall_pct: number;
  lead_time_hours: number;
  samples_evaluated: number;
  iso_standard: string;
  retrained_at: string;
}

export interface FleetSummaryResponse {
  facility_id: string;
  kpis: MaintenanceKpis;
  assets: MaintenanceAsset[];
  work_orders: WorkOrderRecord[];
  pipeline_metrics: PipelineBenchmarkMetrics;
  generated_at: string;
}

export interface AssetDiagnosticReport {
  asset: MaintenanceAsset;
  health: {
    health_score: number;
    health_tier: HealthTier;
    status: AssetStatus;
    rul_hours: number;
    diagnostics: string[];
  };
  vibration_zone: VibrationZone;
  temp_status: 'normal' | 'warning' | 'critical';
  recommendation: string;
  urgency: 'CRITICAL' | 'HIGH' | 'ROUTINE';
  sensor_history_48h: SensorReadingRecord[];
}

export interface PredictiveHealthFactor {
  id: 'vibration' | 'thermal' | 'pressure' | 'lifecycle';
  label: string;
  score: number;
  detail: string;
  status: 'optimal' | 'watch' | 'risk';
}

export interface HealthTrajectoryPoint {
  horizonLabel: string;
  daysAhead: number;
  unmitigatedScore: number;
  mitigatedScore: number;
}

export interface EquipmentFailureForecast {
  asset_id: string;
  facility_id: string;
  asset_name: string;
  asset_type: AssetType;
  location: string;
  health_score: number;
  health_tier: HealthTier;
  vibration_mm_s: number;
  temp_c: number;
  pressure_psi: number;
  vibration_trend_pct: number;
  temp_trend_pct: number;
  failure_probability_7d: number;
  failure_probability_30d: number;
  predicted_rul_hours: number;
  estimated_failure_window: string;
  primary_risk_driver: string;
  anomaly_count_48h: number;
  active_work_order_no: string | null;
}

export interface PreventativeTaskSuggestion {
  task_id: string;
  asset_id: string;
  facility_id: string;
  asset_name: string;
  asset_type: AssetType;
  location: string;
  title: string;
  rationale: string;
  priority: WorkOrderSeverity;
  recommended_window: string;
  recommended_date: string;
  estimated_score_gain: number;
  downtime_avoided_hours: number;
  estimated_cost_inr: number;
  assigned_technician: string;
  existing_work_order_no: string | null;
}

export interface PredictiveHealthResponse {
  facility_id: string;
  composite_score: number;
  projected_score_7d: number;
  projected_score_mitigated_7d: number;
  score_delta_24h: number;
  health_tier: HealthTier;
  assets_analyzed: number;
  telemetry_readings_analyzed: number;
  high_risk_count: number;
  warning_count: number;
  factors: PredictiveHealthFactor[];
  trajectory: HealthTrajectoryPoint[];
  forecasts: EquipmentFailureForecast[];
  preventative_tasks: PreventativeTaskSuggestion[];
  generated_at: string;
}

