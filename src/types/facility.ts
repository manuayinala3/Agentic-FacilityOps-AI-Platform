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
  impactLabel?: string;
  priority: 'High' | 'Medium' | 'Low';
}

export type AiAnswerMode = 'quick' | 'action_plan' | 'deep_compare' | 'executive';

export interface TelemetrySnapshotPayload {
  mode?: 'M1' | 'M2' | 'M3' | 'M4';
  answerMode?: AiAnswerMode;
  facilityScope?: string;
  activeZone?: string;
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
  answerMode?: AiAnswerMode;
  trace?: LangGraphTraceStep[];
  suggestions?: AiOptimizationSuggestion[];
  error?: string;
}
