import type {
  AiAnswerMode,
  AiOptimizationSuggestion,
  LangGraphTraceStep,
  TelemetrySnapshotPayload,
} from '../types/facility';
import type {
  ReportDocumentFormat,
  ReportType,
} from '../types/operations';

export type { AiAnswerMode };

export type BackendGraphMode = 'M1' | 'M2' | 'M3' | 'M4';

export type BackendTelemetrySnapshot = Omit<TelemetrySnapshotPayload, 'mode'> & {
  mode?: BackendGraphMode;
  answerMode?: AiAnswerMode;
};

export type BackendReportType = ReportType;

export type BackendReportFormat = ReportDocumentFormat;

export type RbacRole = 'VIEWER' | 'ANALYST' | 'FACILITY_MANAGER' | 'ADMIN';

export type M4AgentCode = 'M1' | 'M2' | 'M3' | 'M4';

export type VendorActionTag = 'Consolidate' | 'Renegotiate' | 'Optimal' | 'Monitor';

export type M4RecommendationStatus = 'Pending' | 'Executed';

export type M4EffortLevel = 'Low' | 'Medium' | 'High';

export type M4BudgetComplianceStatus =
  | 'Under Budget'
  | 'On Track'
  | 'At Risk'
  | 'Over Budget';

export interface M4CostRecommendation {
  rec_id: string;
  facility_id: string;
  source_agent: M4AgentCode;
  title: string;
  description: string;
  target_asset_or_zone: string;
  monthly_savings_usd: number;
  annual_savings_usd: number;
  effort: M4EffortLevel;
  payback_months: number;
  status: M4RecommendationStatus;
  executed_at: string | null;
}

export interface M4OpexLedgerRow {
  id: number;
  facility_id: string;
  category: string;
  monthly_budget_usd: number;
  actual_spend_usd: number;
  projected_eom_usd: number;
  ai_savings_usd: number;
}

export interface M4OrchestrationEvent {
  event_id: string;
  facility_id: string;
  playbook_name: string;
  trigger_agent: M4AgentCode;
  collaborating_agents: string;
  action_summary: string;
  savings_realized_usd: number;
  status: string;
  created_at: string;
}

export interface M4VendorContract {
  vendor_id: string;
  facility_id: string;
  vendor_name: string;
  service_domain: string;
  monthly_retainer_usd: number;
  utilization_pct: number;
  sla_score_pct: number;
  reclaimable_usd: number;
  action_tag: VendorActionTag;
}

export interface M4OverviewKpis {
  total_monthly_budget_usd: number;
  total_actual_spend_usd: number;
  total_projected_eom_usd: number;
  total_monthly_savings_usd: number;
  annualized_savings_usd: number;
  cost_reduction_pct: number;
  peak_tariff_avoided_usd: number;
  cross_agent_roi_pct: number;
  reclaimable_vendor_usd: number;
  budget_variance_pct: number;
  budget_compliance_status: M4BudgetComplianceStatus;
  composite_facility_health_score: number;
}

export interface M4CrossAgentMatrixRow {
  agent_code: M4AgentCode;
  agent_name: string;
  health_score: number;
  status: 'Optimal' | 'Watch' | 'Action Required';
  monthly_savings_usd: number;
  active_signals: number;
  summary: string;
}

export interface M4BuildingBenchmarkRow {
  facility_id: string;
  facility_name: string;
  health_score: number;
  monthly_budget_usd: number;
  actual_spend_usd: number;
  projected_eom_usd: number;
  monthly_savings_usd: number;
  efficiency_score_pct: number;
  maintenance_score: number;
  occupancy_rate_pct: number;
  reclaimable_vendor_usd: number;
}

export interface M4OverviewResponse {
  facility_id: string;
  generated_at: string;
  kpis: M4OverviewKpis;
  opex_ledger: M4OpexLedgerRow[];
  recommendations: M4CostRecommendation[];
  vendor_contracts: M4VendorContract[];
  orchestration_logs: M4OrchestrationEvent[];
  cross_agent_matrix: M4CrossAgentMatrixRow[];
  building_benchmarks: M4BuildingBenchmarkRow[];
}

export interface M4DomainScores {
  energy: number;
  maintenance: number;
  occupancy_security: number;
  cost_budget: number;
}

export interface M4CrossAgentCorrelation {
  correlation_id: string;
  source_agents: M4AgentCode[];
  title: string;
  description: string;
  facility_id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  estimated_monthly_impact_usd: number;
  recommended_playbook: string;
}

export interface M4ResourceAllocationItem {
  category: string;
  facility_id: string;
  current_allocation_usd: number;
  recommended_allocation_usd: number;
  delta_usd: number;
  rationale: string;
  priority: 'High' | 'Medium' | 'Low';
}

export interface M4OpexForecastPoint {
  day_offset: number;
  date_label: string;
  baseline_spend_usd: number;
  ai_optimized_spend_usd: number;
  cumulative_savings_usd: number;
}

export interface M4BudgetAlert {
  alert_id: string;
  facility_id: string;
  category: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  status: string;
  variance_pct: number;
  message: string;
}

export interface M4ExecutiveAnalyticsResponse {
  facility_id: string;
  generated_at: string;
  facility_health_score: number;
  domain_scores: M4DomainScores;
  cross_agent_correlations: M4CrossAgentCorrelation[];
  resource_allocation_plan: M4ResourceAllocationItem[];
  opex_forecast_30d: M4OpexForecastPoint[];
  budget_alerts: M4BudgetAlert[];
}

export interface M4RoiSummary {
  total_monthly_savings_usd: number;
  annualized_savings_usd: number;
  implementation_cost_usd: number;
  net_roi_pct: number;
  avg_payback_months: number;
  realized_savings_usd: number;
  pending_potential_usd: number;
}

export interface M4RoiCategoryBreakdown {
  source_agent: M4AgentCode;
  category: string;
  recommendation_count: number;
  executed_count: number;
  monthly_savings_usd: number;
  annualized_savings_usd: number;
  share_pct: number;
}

export interface M4RoiBuildingBreakdown {
  facility_id: string;
  facility_name: string;
  monthly_savings_usd: number;
  annualized_savings_usd: number;
  peak_tariff_avoided_usd: number;
  cost_reduction_pct: number;
  roi_pct: number;
}

export interface M4RoiVendorBreakdown {
  vendor_id: string;
  facility_id: string;
  vendor_name: string;
  service_domain: string;
  monthly_retainer_usd: number;
  reclaimable_usd: number;
  annual_reclaimable_usd: number;
  utilization_pct: number;
  sla_score_pct: number;
  action_tag: VendorActionTag;
}

export interface M4RoiReportResponse {
  facility_id: string;
  generated_at: string;
  roi_summary: M4RoiSummary;
  category_roi_breakdown: M4RoiCategoryBreakdown[];
  building_roi_breakdown: M4RoiBuildingBreakdown[];
  vendor_savings_breakdown: M4RoiVendorBreakdown[];
}

export interface M4OpexSummary {
  facility_id: string;
  total_monthly_budget_usd: number;
  total_actual_spend_usd: number;
  total_projected_eom_usd: number;
  total_ai_savings_usd: number;
  budget_variance_pct: number;
}

export interface M4CostExecuteResponse {
  status: 'executed' | 'already_executed';
  recommendation: M4CostRecommendation;
  orchestration_event: M4OrchestrationEvent | null;
  updated_opex_summary: M4OpexSummary;
}

export interface M4VendorOptimizeResponse {
  status: 'optimized';
  vendor: M4VendorContract;
  orchestration_event: M4OrchestrationEvent;
}

export interface M4OrchestrateResponse {
  status: 'completed';
  facility_id: string;
  orchestration_event: M4OrchestrationEvent;
  cross_agent_insights: M4CrossAgentCorrelation[];
  recommendations: M4CostRecommendation[];
  trace: LangGraphTraceStep[];
  model_used: string;
}

export interface M4AnalyzeKpiContext {
  facility_id: string;
  total_monthly_budget_usd: number;
  total_actual_spend_usd: number;
  total_monthly_savings_usd: number;
  reclaimable_vendor_usd: number;
  cross_agent_roi_pct: number;
  composite_facility_health_score: number;
}

export interface M4AnalyzeResponse {
  answer: string;
  suggestions: AiOptimizationSuggestion[];
  trace: LangGraphTraceStep[];
  kpi_context: M4AnalyzeKpiContext;
  model_used: string;
}

export interface M4ReportHistoryRecord {
  report_id: string;
  report_type: BackendReportType;
  facility_id: string;
  date_range: string;
  format: BackendReportFormat;
  title: string;
  executive_summary: string;
  payload_json?: string;
  created_at: string;
}

export interface EnterpriseAuditLogRecord {
  audit_id: number;
  request_id: string;
  actor_role: string;
  method: string;
  path: string;
  status_code: number;
  facility_id: string | null;
  action: string;
  details: string | null;
  created_at: string;
}

export interface EnterpriseStatusResponse {
  status: 'operational';
  auth_enabled: boolean;
  auth_mode: 'disabled' | 'api_key_rbac';
  rbac_roles: RbacRole[];
  rate_limit: {
    window_ms: number;
    max_requests: number;
  };
  smtp_configured: boolean;
  gemini_configured: boolean;
  db_wal_mode: boolean;
  cors_origins: string[];
  audit_log_count: number;
  version: string;
  timestamp: string;
}

export interface ReadinessResponse {
  ready: boolean;
  database: 'connected' | 'error';
  tables_verified?: string[];
  missing_tables?: string[];
  error?: string;
  timestamp: string;
}

export interface MetricsJsonResponse {
  requests_total: number;
  errors_total: number;
  avg_latency_ms: number;
  uptime_sec: number;
  db_counts: {
    facilities: number;
    alerts: number;
    work_orders: number;
    open_security_events: number;
    m4_recommendations_pending: number;
    m4_orchestration_events: number;
  };
  m4_monthly_savings_usd: number;
  timestamp: string;
}
