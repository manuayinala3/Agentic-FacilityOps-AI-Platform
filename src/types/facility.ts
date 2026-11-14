export type ScreenId = 'overview' | 'agent' | 'forecasting' | 'telemetry' | 'hvac';

export type SiteId = 'all' | 'palo-alto' | 'munich' | 'austin' | 'tokyo';

export type OperationalState =
  | 'Autonomous Nominal'
  | 'Active Optimization'
  | 'Load Throttling'
  | 'Fault Detected';

export type Subsystem = 'Electricity' | 'HVAC' | 'Water' | 'Carbon';

export interface SiteSetpoints {
  chilledWaterTempC: number;
  staticDuctPressurePa: number;
  economizerDamperPct: number;
  peakThrottleActive: boolean;
}

export interface ChillerUnit {
  id: string;
  name: string;
  tag: string;
  capacityTons: number;
  loadPct: number;
  powerKw: number;
  cop: number;
  leavingWaterTempC: number;
  enteringWaterTempC: number;
  status: 'Running' | 'Standby' | 'Locked Out';
}

export interface AhuZone {
  id: string;
  name: string;
  building: string;
  supplyAirTempC: number;
  returnAirTempC: number;
  staticPressurePa: number;
  occupancyPct: number;
  vfdSpeedPct: number;
}

export interface CampusSite {
  id: Exclude<SiteId, 'all'>;
  name: string;
  shortCode: string;
  location: string;
  timezone: string;
  areaSqFt: number;
  occupancyPct: number;
  basePowerKw: number;
  livePowerKw: number;
  waterReclaimPct: number;
  dailyWaterKl: number;
  carbonOffsetTco2: number;
  gridIntensityGco2: number;
  outsideTempC: number;
  state: OperationalState;
  setpoints: SiteSetpoints;
  chillers: ChillerUnit[];
  ahuZones: AhuZone[];
}

export interface SensorPoint {
  id: string;
  siteId: Exclude<SiteId, 'all'>;
  register: string;
  name: string;
  location: string;
  subsystem: Subsystem;
  protocol: 'BACnet/IP' | 'Modbus TCP';
  value: number;
  unit: string;
  minLimit: number;
  maxLimit: number;
  baselineValue: number;
  deltaPct: number;
  state: OperationalState;
  lastUpdated: string;
  history: number[];
  diagnosticNote?: string;
}

export type SetpointTargetKey =
  | 'chilledWaterTempC'
  | 'staticDuctPressurePa'
  | 'economizerDamperPct'
  | 'peakThrottleActive';

export interface AgentAction {
  id: string;
  siteId: Exclude<SiteId, 'all'>;
  equipmentTag: string;
  subsystem: Subsystem;
  title: string;
  rationale: string;
  confidencePct: number;
  proposedVector: string;
  targetKey: SetpointTargetKey;
  currentValue: number | boolean;
  recommendedValue: number | boolean;
  unit: string;
  minAllowed?: number;
  maxAllowed?: number;
  step?: number;
  projectedSavingsKw: number;
  projectedCarbonTco2Yr: number;
  projectedCostUsdYr: number;
  status: 'Pending' | 'Approved' | 'Modified' | 'Dismissed';
  createdAt: string;
  resolvedAt?: string;
  appliedValue?: number | boolean;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  siteId: Exclude<SiteId, 'all'>;
  actor: 'Autonomous Agent' | 'Facility Engineer';
  actionTitle: string;
  equipmentTag: string;
  registerDiff: string;
  outcome: 'Applied' | 'Modified' | 'Overridden' | 'Dismissed' | 'Reverted' | 'Cleared';
  revertData?: {
    targetKey: SetpointTargetKey;
    previousValue: number | boolean;
    agentActionId?: string;
  };
}

export interface TelemetryHistoryPoint {
  label: string;
  powerKw: number;
  baselineKw: number;
  thermalLoadKw: number;
  waterKl: number;
}

export interface ToastMessage {
  id: string;
  title: string;
  detail: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

export interface LangGraphTraceStep {
  nodeId: string;
  label: string;
  durationMs: number;
  summary: string;
}

export interface AiOptimizationSuggestion {
  id: string;
  title: string;
  campus: string;
  equipmentTag: string;
  rationale: string;
  estimatedSavingsKw: number;
  estimatedCarbonTco2Yr: number;
  priority: 'High' | 'Medium' | 'Low';
}

export interface TelemetrySnapshotPayload {
  activeSiteId: string;
  timestamp: string;
  sites: {
    id: string;
    name: string;
    shortCode: string;
    occupancyPct: number;
    livePowerKw: number;
    basePowerKw: number;
    waterReclaimPct: number;
    outsideTempC: number;
    state: OperationalState;
    setpoints: SiteSetpoints;
    chillers: {
      name: string;
      tag: string;
      loadPct: number;
      powerKw: number;
      cop: number;
      status: string;
    }[];
  }[];
  sensors: {
    register: string;
    siteId: string;
    name: string;
    subsystem: Subsystem;
    value: number;
    unit: string;
    deltaPct: number;
    state: OperationalState;
    diagnosticNote?: string;
  }[];
  pendingAgentTitles: string[];
}

export interface AiAnalystTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  trace?: LangGraphTraceStep[];
  suggestions?: AiOptimizationSuggestion[];
  error?: string;
}
