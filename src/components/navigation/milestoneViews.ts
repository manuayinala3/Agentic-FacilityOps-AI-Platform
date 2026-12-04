import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  Cpu,
  FileText,
  Layers,
  LayoutDashboard,
  ShieldAlert,
  Users,
  Workflow,
} from 'lucide-react';

export type MilestoneKey = 'M1' | 'M2' | 'M3' | 'M4';

export type MilestoneSubViewKey =
  | 'overview'
  | 'charts'
  | 'spatial'
  | 'fleet'
  | 'orchestration'
  | 'visitors'
  | 'logs';

export interface MilestoneSubViewItem {
  key: MilestoneSubViewKey;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}

export interface MilestoneDefinition {
  key: MilestoneKey;
  shortLabel: string;
  milestoneLabel: string;
  title: string;
  subtitle: string;
  views: MilestoneSubViewItem[];
}

export const MILESTONE_DEFINITIONS: Record<MilestoneKey, MilestoneDefinition> = {
  M1: {
    key: 'M1',
    shortLabel: 'Milestone 1',
    milestoneLabel: 'M1 · Energy',
    title: 'Energy Intelligence',
    subtitle: 'Power telemetry, HVAC automation & anomaly detection',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Live 3s KPI summary, smart controls & accuracy benchmark',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '24h demand curves, system stack, cost donut & 168h heatmap',
        icon: BarChart3,
      },
      {
        key: 'spatial',
        label: 'Floor Plan & Zone Map',
        description: 'Interactive building schematic & spatial load overlay',
        icon: Layers,
      },
      {
        key: 'logs',
        label: 'Alerts & Activity Logs',
        description: 'Anomaly alerts, detector records & energy dispatch history',
        icon: ClipboardList,
      },
    ],
  },
  M2: {
    key: 'M2',
    shortLabel: 'Milestone 2',
    milestoneLabel: 'M2 · Maintenance',
    title: 'Predictive Maintenance',
    subtitle: 'ISO 10816 vibration scoring, RUL forecasting & dispatch',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Fleet KPIs, health distribution & pipeline controls',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '14-day degradation trend, RUL risk timeline & floor plan',
        icon: Activity,
      },
      {
        key: 'fleet',
        label: 'Equipment Fleet',
        description: 'Monitored machinery grid & deep asset diagnostics',
        icon: Cpu,
      },
      {
        key: 'logs',
        label: 'Work Orders & Dispatch Logs',
        description: 'Preventive ticket queue & maintenance email history',
        icon: ClipboardList,
      },
    ],
  },
  M3: {
    key: 'M3',
    shortLabel: 'Milestone 3',
    milestoneLabel: 'M3 · Occupancy',
    title: 'Occupancy & Security',
    subtitle: 'Space utilization, R1–R10 rule engine & visitor tracking',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Occupancy KPIs, zone density heatmap & HVAC sync',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '24-hour occupancy forecast (>= 80% benchmark) & insights',
        icon: BarChart3,
      },
      {
        key: 'visitors',
        label: 'Visitor Tracker',
        description: 'Active badges, check-in workflow & flagged visitor alerts',
        icon: Users,
      },
      {
        key: 'logs',
        label: 'Security & Rule Logs',
        description: 'R1–R10 triggers, incident triage & security audit log',
        icon: ShieldAlert,
      },
    ],
  },
  M4: {
    key: 'M4',
    shortLabel: 'Milestone 4',
    milestoneLabel: 'M4 · Cost & Exec',
    title: 'Cost & Executive',
    subtitle: 'OPEX compliance, cross-agent health & ROI orchestration',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Executive ROI KPIs & actionable M1–M4 cost actions',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: 'OPEX bullet bars, 30-day savings gap & M1–M4 health matrix',
        icon: BarChart3,
      },
      {
        key: 'orchestration',
        label: 'Orchestration & Vendors',
        description: '5-node LangGraph reallocation & vendor contract governance',
        icon: Workflow,
      },
      {
        key: 'logs',
        label: 'Logs & Audit History',
        description: 'Orchestration feed, budget variance alerts & audit trail',
        icon: FileText,
      },
    ],
  },
};

export const MILESTONE_ORDER: MilestoneKey[] = ['M1', 'M2', 'M3', 'M4'];

export type BuildingScopeLabelMap = Record<string, string>;

export const SCOPE_DISPLAY_MAP: BuildingScopeLabelMap = {
  ALL: 'All Buildings (Building A – Building C)',
  'FAC-001': 'Building A — Main Office',
  'FAC-002': 'Building B — North Annex',
  'FAC-003': 'Building C — East Lab',
};

export function formatBuildingName(
  facilityId?: string | null,
  style: 'short' | 'full' | 'subtitle' = 'short'
): string {
  if (!facilityId || facilityId === 'ALL') {
    return style === 'full'
      ? 'All Buildings (Building A – Building C)'
      : 'All Buildings';
  }
  if (facilityId === 'FAC-001') {
    return style === 'full'
      ? 'Building A — Main Office'
      : style === 'subtitle'
      ? 'Main Office'
      : 'Building A';
  }
  if (facilityId === 'FAC-002') {
    return style === 'full'
      ? 'Building B — North Annex'
      : style === 'subtitle'
      ? 'North Annex'
      : 'Building B';
  }
  if (facilityId === 'FAC-003') {
    return style === 'full'
      ? 'Building C — East Lab'
      : style === 'subtitle'
      ? 'East Lab'
      : 'Building C';
  }
  return facilityId;
}

export { Building2 };
