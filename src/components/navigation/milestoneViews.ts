import {
  Activity,
  BarChart3,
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
    shortLabel: 'Energy Intelligence & Monitoring',
    milestoneLabel: 'Energy Intelligence & Monitoring',
    title: 'Energy Intelligence & Monitoring',
    subtitle: 'Live power use, cooling control, and alerts',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Live power totals, quick controls, and accuracy check',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '24-hour power charts, system split, cost share & weekly map',
        icon: BarChart3,
      },
      {
        key: 'spatial',
        label: 'Floor Plan & Zone Map',
        description: 'Interactive building map & room power view',
        icon: Layers,
      },
      {
        key: 'logs',
        label: 'Alerts & Activity Logs',
        description: 'High-power alerts, power checks, and sent emails',
        icon: ClipboardList,
      },
    ],
  },
  M2: {
    key: 'M2',
    shortLabel: 'Predictive Maintenance System',
    milestoneLabel: 'Predictive Maintenance System',
    title: 'Predictive Maintenance System',
    subtitle: 'Machine health scores, repair timing, and repair tasks',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Live machine totals, health breakdown, and tools',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '14-day wear chart, repair timeline & floor map',
        icon: Activity,
      },
      {
        key: 'fleet',
        label: 'Equipment Fleet',
        description: 'All monitored machines & detailed health checks',
        icon: Cpu,
      },
      {
        key: 'logs',
        label: 'Repair Tasks & Sent Emails',
        description: 'Repair tasks & emails sent to the Maintenance team',
        icon: ClipboardList,
      },
    ],
  },
  M3: {
    key: 'M3',
    shortLabel: 'Occupancy & Security Intelligence',
    milestoneLabel: 'Occupancy & Security Intelligence',
    title: 'Occupancy & Security Intelligence',
    subtitle: 'Room crowding, safety rules (R1–R10), and visitor sign-ins',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'People count, room crowding & smart AC adjustments',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: '24-hour people forecast (80%+ goal) & tips',
        icon: BarChart3,
      },
      {
        key: 'visitors',
        label: 'Visitor Tracker',
        description: 'Active visitor badges, check-ins & flagged guests',
        icon: Users,
      },
      {
        key: 'logs',
        label: 'Security & Rule Logs',
        description: 'Safety rule triggers (R1–R10) & security alerts',
        icon: ShieldAlert,
      },
    ],
  },
  M4: {
    key: 'M4',
    shortLabel: 'Cost Optimization & Enterprise Deployment',
    milestoneLabel: 'Cost Optimization & Enterprise Deployment',
    title: 'Cost Optimization & Enterprise Deployment',
    subtitle: 'Monthly budget tracking, building scores, and money saved',
    views: [
      {
        key: 'overview',
        label: 'Overview & Dashboard',
        description: 'Money saved summary & cross-system savings actions',
        icon: LayoutDashboard,
      },
      {
        key: 'charts',
        label: 'Graphical Representation',
        description: 'Budget vs. spending bars, 30-day savings & system scores',
        icon: BarChart3,
      },
      {
        key: 'orchestration',
        label: 'Orchestration & Vendors',
        description: 'Smart team budget shifts & vendor contract savings',
        icon: Workflow,
      },
      {
        key: 'logs',
        label: 'Logs & Audit History',
        description: 'Activity feed, budget alerts & report history',
        icon: FileText,
      },
    ],
  },
};

export const MILESTONE_ORDER: MilestoneKey[] = ['M1', 'M2', 'M3', 'M4'];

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
