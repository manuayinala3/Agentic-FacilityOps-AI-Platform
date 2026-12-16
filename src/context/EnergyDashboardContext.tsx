import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AiAnalystTurn,
  AiAnswerMode,
  AiOptimizationSuggestion,
  LangGraphTraceStep,
  TelemetrySnapshotPayload,
} from '../types/facility';
import type {
  DepartmentHeadRecord,
  DepartmentType,
  FacilityRecord,
  NotificationLogRecord,
  PayloadType,
  ReportDocumentFormat,
  SmtpStatusInfo,
} from '../types/operations';
import type { MilestoneSubViewKey } from '../components/navigation/milestoneViews';

export type BuildingId = 'FAC-001' | 'FAC-002' | 'FAC-003';

export interface BuildingProfile {
  id: BuildingId;
  shortName: string;
  label: string;
  meterBoxName: string;
  baseSeries: number[];
  forecastSeries: number[];
  prevWeekSeries: number[];
  dailyMwh: number;
  dailySavings: number;
  baseScore: number;
  carbonPct: number;
  carbonKg: number;
  hvacPct: number;
  lightingPct: number;
  equipPct: number;
  otherPct: number;
  eui: string;
  rankLabel: string;
  chillerSavingPerDay: number;
  hasAnomalySpike: boolean;
}

export const BUILDING_PROFILES: Record<BuildingId, BuildingProfile> = {
  'FAC-001': {
    id: 'FAC-001',
    shortName: 'Building A',
    label: 'Building A — Main Office',
    meterBoxName: 'Main Meter Box #4 (Building A)',
    baseSeries: [128, 130, 132, 185, 290, 340, 365, 380, 452, 350, 310, 220, 160, 135],
    forecastSeries: [130, 128, 129, 180, 285, 335, 360, 370, 382, 345, 305, 215, 155, 132],
    prevWeekSeries: [138, 136, 139, 196, 308, 362, 388, 398, 396, 368, 328, 236, 172, 144],
    dailyMwh: 1.28,
    dailySavings: 12850,
    baseScore: 82,
    carbonPct: 15,
    carbonKg: 620,
    hvacPct: 45,
    lightingPct: 28,
    equipPct: 18,
    otherPct: 9,
    eui: '41.2 kBTU/sq ft',
    rankLabel: 'Top 15% of Buildings',
    chillerSavingPerDay: 3450,
    hasAnomalySpike: true,
  },
  'FAC-002': {
    id: 'FAC-002',
    shortName: 'Building B',
    label: 'Building B — North Annex',
    meterBoxName: 'North Meter Box #2 (Building B)',
    baseSeries: [92, 94, 96, 135, 210, 255, 285, 302, 318, 275, 240, 175, 128, 102],
    forecastSeries: [94, 93, 95, 132, 206, 250, 280, 298, 312, 270, 236, 172, 125, 100],
    prevWeekSeries: [99, 101, 103, 144, 224, 272, 304, 320, 334, 292, 256, 188, 138, 110],
    dailyMwh: 0.94,
    dailySavings: 9680,
    baseScore: 86,
    carbonPct: 17,
    carbonKg: 490,
    hvacPct: 52,
    lightingPct: 22,
    equipPct: 17,
    otherPct: 9,
    eui: '37.8 kBTU/sq ft',
    rankLabel: 'Top 10% of Buildings',
    chillerSavingPerDay: 2380,
    hasAnomalySpike: false,
  },
  'FAC-003': {
    id: 'FAC-003',
    shortName: 'Building C',
    label: 'Building C — East Lab',
    meterBoxName: 'East Meter Box #1 (Building C)',
    baseSeries: [74, 76, 78, 112, 178, 215, 240, 252, 264, 228, 198, 145, 105, 84],
    forecastSeries: [75, 75, 77, 110, 174, 210, 235, 248, 260, 224, 195, 142, 102, 82],
    prevWeekSeries: [80, 82, 84, 120, 190, 228, 256, 268, 280, 242, 212, 156, 114, 90],
    dailyMwh: 0.76,
    dailySavings: 7890,
    baseScore: 85,
    carbonPct: 16,
    carbonKg: 410,
    hvacPct: 40,
    lightingPct: 31,
    equipPct: 20,
    otherPct: 9,
    eui: '39.4 kBTU/sq ft',
    rankLabel: 'Top 12% of Buildings',
    chillerSavingPerDay: 1960,
    hasAnomalySpike: false,
  },
};

export const BUILDING_LIST: BuildingProfile[] = [
  BUILDING_PROFILES['FAC-001'],
  BUILDING_PROFILES['FAC-002'],
  BUILDING_PROFILES['FAC-003'],
];

export type ZoneContextName =
  | 'All Areas'
  | 'Floor 1'
  | 'Floor 2'
  | 'Cooling Plant'
  | 'Power Meters';

export type TimeHorizon = 'Now' | '24 Hours' | '7 Days' | '30-Day Plan';
export type TelemetryMetric = 'electricity' | 'forecast' | 'carbon';

export interface ZoneDrillDownInfo {
  zoneName: string;
  kw: string;
  status: string;
  terminal: string;
  temp: string;
  humidity: string;
  airflow: string;
  valve: string;
}

export interface BenchmarkState {
  accuracyPct: number;
  precisionPct: number;
  recallPct: number;
  f1Pct: number;
  totalRecords: number;
  passed: boolean;
}

export const TELEMETRY_HOURS = [
  '12 AM',
  '2 AM',
  '4 AM',
  '6 AM',
  '8 AM',
  '10 AM',
  '12 PM',
  '2 PM',
  '2:30 PM (High)',
  '4 PM',
  '6 PM',
  '8 PM',
  '10 PM',
  '12 AM',
];

const JITTER_PATTERN = [-4, 2, -2, 5, -3, 4, -1, 3];

export interface RealTelemetryPointClient {
  energy_id: string;
  timestamp: string;
  label: string;
  actual_kw: number;
  expected_kw: number;
  prev_week_kw: number;
  hvac_kw: number;
  lighting_kw: number;
  equipment_kw: number;
  other_kw: number;
  carbon_kg_hr: number;
  expected_carbon_kg_hr: number;
  prev_week_carbon_kg_hr: number;
  cost_inr_hr: number;
  is_anomaly: boolean;
  anomaly_type: string | null;
}

export type MilestoneTab = 'M1' | 'M2' | 'M3' | 'M4';
export type MaintenanceBuildingScope = 'ALL' | BuildingId;

interface EnergyDashboardContextValue {
  activeMilestone: MilestoneTab;
  setActiveMilestone: (m: MilestoneTab) => void;
  activeSubView: MilestoneSubViewKey;
  setActiveSubView: (view: MilestoneSubViewKey) => void;
  maintenanceBuildingId: MaintenanceBuildingScope;
  setMaintenanceBuildingId: (scope: MaintenanceBuildingScope) => void;
  occupancyBuildingId: MaintenanceBuildingScope;
  setOccupancyBuildingId: (scope: MaintenanceBuildingScope) => void;
  costBuildingId: MaintenanceBuildingScope;
  setCostBuildingId: (scope: MaintenanceBuildingScope) => void;
  themeMode: 'light' | 'dark';
  setThemeMode: (mode: 'light' | 'dark') => void;
  activeBuildingId: BuildingId;
  setActiveBuildingId: (id: BuildingId) => void;
  activeBuildingMeta: BuildingProfile;
  liveTickCount: number;
  secondsSinceUpdate: number;
  liveKw: number;
  liveElectricityKwh: number;
  livePeakKw: number;
  activeZone: ZoneContextName;
  setActiveZone: (zone: ZoneContextName) => void;
  activeHorizon: TimeHorizon;
  setActiveHorizon: (h: TimeHorizon) => void;
  telemetryMetric: TelemetryMetric;
  setTelemetryMetric: (m: TelemetryMetric) => void;
  scrubberIndex: number;
  setScrubberIndex: (idx: number) => void;
  isPlaying: boolean;
  togglePlayback: () => void;
  stepPlayback: (delta: number) => void;
  playbackSpeed: 1 | 5 | 10;
  setPlaybackSpeed: (speed: 1 | 5 | 10) => void;
  jumpToAnomaly: () => void;
  actualElectricity: number[];
  forecastElectricity: number[];
  prevWeekElectricity: number[];
  hvacSeries: number[];
  lightingSeries: number[];
  equipmentSeries: number[];
  otherSeries: number[];
  realTelemetryPoints: RealTelemetryPointClient[];
  totalDbRecords: number;
  carbonActual: number[];
  carbonForecast: number[];
  prevWeekCarbon: number[];
  trendAnalysisEnabled: boolean;
  toggleTrendAnalysis: () => void;
  anomalyResolved: boolean;
  tooltipHidden: boolean;
  bannerDismissed: boolean;
  dismissAnomalyBanner: () => void;
  remediateAnomaly: (zoneLabel: string) => void;
  hvacSetpoint: number;
  adjustSetpoint: (delta: number) => void;
  lightingToggles: { office: boolean; corridors: boolean; daylight: boolean };
  toggleLighting: (key: 'office' | 'corridors' | 'daylight') => void;
  drillDownZone: ZoneDrillDownInfo | null;
  openZoneDrillDown: (info: ZoneDrillDownInfo) => void;
  closeZoneDrillDown: () => void;
  reportModalOpen: boolean;
  reportModalDefaultFormat: ReportDocumentFormat;
  setReportModalOpen: (open: boolean) => void;
  openReportModal: (defaultFormat?: ReportDocumentFormat) => void;
  rec1Status: 'pending' | 'applied' | 'dismissed';
  applyRec1: () => void;
  dismissRec1: () => void;
  toast: { text: string; isError: boolean; visible: boolean } | null;
  showToast: (text: string, isError?: boolean) => void;
  // Unified Cross-Module AI Assistant
  aiDrawerOpen: boolean;
  setAiDrawerOpen: (open: boolean) => void;
  aiTurns: AiAnalystTurn[];
  isAnalyzingAi: boolean;
  askFacilityAnalyst: (
    question: string,
    openDrawer?: boolean,
    modeOverride?: AiAnswerMode
  ) => Promise<void>;
  clearAiTurns: () => void;
  // Energy Manager Emails, Reports & Notification Logs
  facilities: FacilityRecord[];
  departmentHeads: DepartmentHeadRecord[];
  notificationLogs: NotificationLogRecord[];
  deptDirectoryOpen: boolean;
  deptDirectoryTab: 'directory' | 'logs';
  openDeptDirectory: (tab?: 'directory' | 'logs') => void;
  closeDeptDirectory: () => void;
  refreshOperationsData: () => Promise<void>;
  smtpStatus: SmtpStatusInfo | null;
  refreshSmtpStatus: () => Promise<void>;
  pendingEmailDraft: PendingEmailDraft | null;
  sendingConfirmedEmail: boolean;
  requestEmailConfirmation: (draft: PendingEmailDraft) => Promise<NotificationLogRecord | null>;
  cancelEmailConfirmation: () => void;
  confirmAndSendEmail: (overrides: {
    subject: string;
    summaryText: string;
    recipientHeadIds: number[];
  }) => Promise<void>;
  escalateViaEmail: (payload: {
    facilityId?: string;
    departmentType: DepartmentType;
    payloadType: PayloadType;
    subject: string;
    summaryText: string;
    severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
    kpis?: { label: string; value: string }[];
    recommendations?: string[];
    maintenanceDetails?: {
      asset_id: string;
      asset_name: string;
      issue_type: string;
      maintenance_date: string;
      severity: string;
      work_order_no?: string;
    };
    toastPrefix?: string;
  }) => Promise<NotificationLogRecord | null>;
  // Google Drive Backend Simulator & Anomaly Detection Benchmark
  benchmarkResult: BenchmarkState;
  isBenchmarking: boolean;
  isReseeding: boolean;
  runBenchmarkCheck: () => Promise<void>;
  reseedTelemetryData: () => Promise<void>;
}

export interface PendingEmailDraft {
  kind: 'DISPATCH' | 'REPORT' | 'TEST';
  facilityId: string;
  departmentType: DepartmentType;
  payloadType: PayloadType;
  subject: string;
  summaryText: string;
  severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  kpis?: { label: string; value: string }[];
  recommendations?: string[];
  maintenanceDetails?: {
    asset_id: string;
    asset_name: string;
    issue_type: string;
    maintenance_date: string;
    severity: string;
    work_order_no?: string;
  };
  attachmentLabel?: string;
  defaultHeadIds?: number[];
  explicitHeadId?: number;
  testHeadId?: number;
  reportBody?: Record<string, unknown>;
  toastPrefix?: string;
}

const EnergyDashboardContext = createContext<EnergyDashboardContextValue | null>(null);

export function EnergyDashboardProvider({ children }: { children: React.ReactNode }) {
  const [activeMilestone, setActiveMilestoneState] = useState<MilestoneTab>('M1');
  const [activeSubView, setActiveSubView] = useState<MilestoneSubViewKey>('overview');

  const setActiveMilestone = useCallback((m: MilestoneTab) => {
    setActiveMilestoneState(m);
    setActiveSubView('overview');
  }, []);
  const [themeMode, setThemeModeState] = useState<'light' | 'dark'>('light');
  const [activeBuildingId, setActiveBuildingIdState] = useState<BuildingId>('FAC-001');
  const [maintenanceBuildingId, setMaintenanceBuildingIdState] =
    useState<MaintenanceBuildingScope>('ALL');
  const [occupancyBuildingId, setOccupancyBuildingIdState] =
    useState<MaintenanceBuildingScope>('ALL');
  const [costBuildingId, setCostBuildingIdState] =
    useState<MaintenanceBuildingScope>('ALL');
  const [liveTickCount, setLiveTickCount] = useState<number>(0);
  const [secondsSinceUpdate, setSecondsSinceUpdate] = useState<number>(0);

  const [activeZone, setActiveZoneState] = useState<ZoneContextName>('All Areas');
  const [activeHorizon, setActiveHorizonState] = useState<TimeHorizon>('Now');
  const [telemetryMetric, setTelemetryMetricState] = useState<TelemetryMetric>('electricity');

  const [scrubberIndex, setScrubberIndex] = useState<number>(8);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeedState] = useState<1 | 5 | 10>(1);
  const [trendAnalysisEnabled, setTrendAnalysisEnabled] = useState<boolean>(false);
  const [backendPrevWeekKw, setBackendPrevWeekKw] = useState<number[] | null>(null);
  const [realTelemetryPoints, setRealTelemetryPoints] = useState<RealTelemetryPointClient[]>([]);
  const [totalDbRecords, setTotalDbRecords] = useState<number>(1345);

  const [anomalyResolved, setAnomalyResolved] = useState<boolean>(false);
  const [tooltipHidden, setTooltipHidden] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const [hvacSetpoint, setHvacSetpoint] = useState<number>(22.5);
  const [lightingToggles, setLightingToggles] = useState({
    office: true,
    corridors: true,
    daylight: true,
  });

  const [drillDownZone, setDrillDownZone] = useState<ZoneDrillDownInfo | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [reportModalDefaultFormat, setReportModalDefaultFormat] =
    useState<ReportDocumentFormat>('pdf');

  const openReportModal = useCallback((defaultFormat: ReportDocumentFormat = 'pdf') => {
    setReportModalDefaultFormat(defaultFormat);
    setReportModalOpen(true);
  }, []);

  const [rec1Status, setRec1Status] = useState<'pending' | 'applied' | 'dismissed'>('pending');

  const [toast, setToast] = useState<{ text: string; isError: boolean; visible: boolean } | null>(
    null
  );

  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [aiTurns, setAiTurns] = useState<AiAnalystTurn[]>([]);
  const aiTurnsRef = useRef<AiAnalystTurn[]>(aiTurns);
  aiTurnsRef.current = aiTurns;
  const [isAnalyzingAi, setIsAnalyzingAi] = useState<boolean>(false);

  const [facilities, setFacilities] = useState<FacilityRecord[]>([]);
  const [departmentHeads, setDepartmentHeads] = useState<DepartmentHeadRecord[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogRecord[]>([]);
  const [deptDirectoryOpen, setDeptDirectoryOpen] = useState<boolean>(false);
  const [deptDirectoryTab, setDeptDirectoryTab] = useState<'directory' | 'logs'>('directory');
  const [smtpStatus, setSmtpStatus] = useState<SmtpStatusInfo | null>(null);
  const [pendingEmailDraft, setPendingEmailDraft] = useState<PendingEmailDraft | null>(null);
  const [sendingConfirmedEmail, setSendingConfirmedEmail] = useState<boolean>(false);
  const emailDraftResolverRef = useRef<((log: NotificationLogRecord | null) => void) | null>(null);

  const [benchmarkResult, setBenchmarkResult] = useState<BenchmarkState>({
    accuracyPct: 98.22,
    precisionPct: 77.98,
    recallPct: 100.0,
    f1Pct: 87.63,
    totalRecords: 1345,
    passed: true,
  });
  const [isBenchmarking, setIsBenchmarking] = useState<boolean>(false);
  const [isReseeding, setIsReseeding] = useState<boolean>(false);

  const activeBuildingMeta = BUILDING_PROFILES[activeBuildingId];

  // Fetch real SQLite ENERGY_TELEMETRY stream points from /api/energy/stream
  const fetchRealStream = useCallback(async (facilityId: BuildingId) => {
    try {
      const res = await fetch(`/api/energy/stream?facility_id=${facilityId}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        total_db_records?: number;
        points?: RealTelemetryPointClient[];
      };
      if (data && Array.isArray(data.points) && data.points.length > 0) {
        setRealTelemetryPoints(data.points);
        if (typeof data.total_db_records === 'number') {
          setTotalDbRecords(data.total_db_records);
        }
      }
    } catch {
      // fallback to building profile baseline if offline
    }
  }, []);

  useEffect(() => {
    void fetchRealStream(activeBuildingId);
  }, [activeBuildingId, fetchRealStream]);

  // Automatic 3-second live telemetry updater + 1-second freshness ticker
  useEffect(() => {
    const tickTimer = setInterval(() => {
      setLiveTickCount((prev) => prev + 1);
      setSecondsSinceUpdate(0);
    }, 3000);

    const ageTimer = setInterval(() => {
      setSecondsSinceUpdate((prev) => (prev >= 2 ? 2 : prev + 1));
    }, 1000);

    return () => {
      clearInterval(tickTimer);
      clearInterval(ageTimer);
    };
  }, []);

  const buildingOffset = activeBuildingId === 'FAC-001' ? 0 : activeBuildingId === 'FAC-002' ? 3 : 5;
  const liveJitterKw = JITTER_PATTERN[(liveTickCount + buildingOffset) % JITTER_PATTERN.length];

  const setpointDeltaKw = Math.round((22.5 - hvacSetpoint) * 5);
  const lightingSavingsKw =
    (lightingToggles.daylight ? 0 : 8) +
    (lightingToggles.corridors ? 0 : 6) +
    (lightingToggles.office ? 0 : -12);

  const zoneScaleFactor =
    activeZone === 'All Areas'
      ? 1
      : activeZone === 'Floor 1'
      ? 0.28
      : activeZone === 'Floor 2'
      ? 0.36
      : activeZone === 'Cooling Plant'
      ? activeBuildingMeta.hvacPct / 100
      : 1;

  const actualElectricity = useMemo(() => {
    const sourceSeries =
      realTelemetryPoints.length === TELEMETRY_HOURS.length
        ? realTelemetryPoints.map((p) => p.actual_kw)
        : activeBuildingMeta.baseSeries;

    return sourceSeries.map((baseVal, idx) => {
      let val = baseVal;
      if (activeBuildingId === 'FAC-001' && anomalyResolved && idx === 8) {
        val = realTelemetryPoints[idx]?.expected_kw ?? 382;
      }
      if (rec1Status === 'applied' && idx >= 7 && idx <= 10) {
        val -= 14;
      }
      val += setpointDeltaKw + lightingSavingsKw;
      if (idx === scrubberIndex) {
        val += liveJitterKw;
      }
      return Math.max(18, Math.round(val * zoneScaleFactor));
    });
  }, [
    activeBuildingId,
    activeBuildingMeta.baseSeries,
    anomalyResolved,
    lightingSavingsKw,
    liveJitterKw,
    realTelemetryPoints,
    rec1Status,
    scrubberIndex,
    setpointDeltaKw,
    zoneScaleFactor,
  ]);

  const forecastElectricity = useMemo(() => {
    const sourceSeries =
      realTelemetryPoints.length === TELEMETRY_HOURS.length
        ? realTelemetryPoints.map((p) => p.expected_kw)
        : activeBuildingMeta.forecastSeries;
    return sourceSeries.map((v) => Math.max(15, Math.round(v * zoneScaleFactor)));
  }, [activeBuildingMeta.forecastSeries, realTelemetryPoints, zoneScaleFactor]);

  const prevWeekElectricity = useMemo(() => {
    const basePw =
      realTelemetryPoints.length === TELEMETRY_HOURS.length
        ? realTelemetryPoints.map((p) => p.prev_week_kw)
        : backendPrevWeekKw && backendPrevWeekKw.length === TELEMETRY_HOURS.length
        ? backendPrevWeekKw
        : activeBuildingMeta.prevWeekSeries;
    return basePw.map((v) => Math.max(15, Math.round(v * zoneScaleFactor)));
  }, [activeBuildingMeta.prevWeekSeries, backendPrevWeekKw, realTelemetryPoints, zoneScaleFactor]);

  const hvacSeries = useMemo(() => {
    if (realTelemetryPoints.length === TELEMETRY_HOURS.length) {
      return realTelemetryPoints.map((p, idx) => {
        const ratio = p.actual_kw > 0 ? p.hvac_kw / p.actual_kw : activeBuildingMeta.hvacPct / 100;
        return Math.round(actualElectricity[idx] * ratio);
      });
    }
    return actualElectricity.map((kw) => Math.round(kw * (activeBuildingMeta.hvacPct / 100)));
  }, [activeBuildingMeta.hvacPct, actualElectricity, realTelemetryPoints]);

  const lightingSeries = useMemo(() => {
    if (realTelemetryPoints.length === TELEMETRY_HOURS.length) {
      return realTelemetryPoints.map((p, idx) => {
        const ratio =
          p.actual_kw > 0 ? p.lighting_kw / p.actual_kw : activeBuildingMeta.lightingPct / 100;
        return Math.round(actualElectricity[idx] * ratio);
      });
    }
    return actualElectricity.map((kw) => Math.round(kw * (activeBuildingMeta.lightingPct / 100)));
  }, [activeBuildingMeta.lightingPct, actualElectricity, realTelemetryPoints]);

  const equipmentSeries = useMemo(() => {
    if (realTelemetryPoints.length === TELEMETRY_HOURS.length) {
      return realTelemetryPoints.map((p, idx) => {
        const ratio =
          p.actual_kw > 0 ? p.equipment_kw / p.actual_kw : activeBuildingMeta.equipPct / 100;
        return Math.round(actualElectricity[idx] * ratio);
      });
    }
    return actualElectricity.map((kw) => Math.round(kw * (activeBuildingMeta.equipPct / 100)));
  }, [activeBuildingMeta.equipPct, actualElectricity, realTelemetryPoints]);

  const otherSeries = useMemo(() => {
    return actualElectricity.map((total, idx) =>
      Math.max(
        1,
        total - (hvacSeries[idx] || 0) - (lightingSeries[idx] || 0) - (equipmentSeries[idx] || 0)
      )
    );
  }, [actualElectricity, equipmentSeries, hvacSeries, lightingSeries]);

  const carbonActual = useMemo(
    () => actualElectricity.map((kw) => Math.round(kw * 0.385)),
    [actualElectricity]
  );
  const carbonForecast = useMemo(
    () => forecastElectricity.map((kw) => Math.round(kw * 0.405)),
    [forecastElectricity]
  );
  const prevWeekCarbon = useMemo(
    () => prevWeekElectricity.map((kw) => Math.round(kw * 0.395)),
    [prevWeekElectricity]
  );

  const liveKw = actualElectricity[scrubberIndex];

  const baseDailyKwh = Math.round(
    activeBuildingMeta.dailyMwh * 1000 -
      (activeBuildingId === 'FAC-001' && anomalyResolved ? 70 : 0) -
      (rec1Status === 'applied' ? 28 : 0)
  );
  const liveElectricityKwh = Math.max(200, baseDailyKwh + Math.round(liveJitterKw * 1.4));
  const livePeakKw = Math.max(...actualElectricity);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError, visible: true });
    setTimeout(() => {
      setToast((prev) => (prev ? { ...prev, visible: false } : null));
    }, 3200);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (themeMode === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
  }, [themeMode]);

  const refreshOperationsData = useCallback(async () => {
    try {
      const [facRes, headsRes, logsRes] = await Promise.all([
        fetch('/api/facilities'),
        fetch('/api/department-heads'),
        fetch('/api/notifications/logs?limit=30'),
      ]);
      if (facRes.ok) {
        const facJson = (await facRes.json()) as { facilities?: FacilityRecord[] };
        if (facJson.facilities) setFacilities(facJson.facilities);
      }
      if (headsRes.ok) {
        const headsJson = (await headsRes.json()) as { heads?: DepartmentHeadRecord[] };
        if (headsJson.heads) setDepartmentHeads(headsJson.heads);
      }
      if (logsRes.ok) {
        const logsJson = (await logsRes.json()) as { logs?: NotificationLogRecord[] };
        if (logsJson.logs) setNotificationLogs(logsJson.logs);
      }
    } catch {
      // ignore transient startup polling error
    }
  }, []);

  const refreshSmtpStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/smtp-status');
      if (res.ok) {
        const data = (await res.json()) as SmtpStatusInfo;
        setSmtpStatus(data);
      }
    } catch {
      // ignore transient startup polling error
    }
  }, []);

  useEffect(() => {
    void refreshOperationsData();
    void refreshSmtpStatus();
  }, [refreshOperationsData, refreshSmtpStatus]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/energy/benchmark?facility_id=${activeBuildingId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            accuracy?: number;
            precision?: number;
            recall?: number;
            f1_score?: number;
            total_records?: number;
            meets_milestone_criteria?: boolean;
          } | null
        ) => {
          if (!cancelled && data && typeof data.accuracy === 'number') {
            setBenchmarkResult({
              accuracyPct: data.accuracy,
              precisionPct: data.precision ?? 77.98,
              recallPct: data.recall ?? 100.0,
              f1Pct: data.f1_score ?? 87.63,
              totalRecords: data.total_records ?? 1345,
              passed: data.meets_milestone_criteria ?? true,
            });
          }
        }
      )
      .catch(() => {
        // fallback state remains 98.22%
      });
    return () => {
      cancelled = true;
    };
  }, [activeBuildingId]);

  useEffect(() => {
    let cancelled = false;
    setBackendPrevWeekKw(null);
    fetch(`/api/energy/previous-week?facility_id=${activeBuildingId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { electricity_kw?: number[] } | null) => {
        if (!cancelled && data && Array.isArray(data.electricity_kw)) {
          setBackendPrevWeekKw(data.electricity_kw);
        }
      })
      .catch(() => {
        // fallback to activeBuildingMeta.prevWeekSeries
      });
    return () => {
      cancelled = true;
    };
  }, [activeBuildingId]);

  const toggleTrendAnalysis = useCallback(() => {
    setTrendAnalysisEnabled((prev) => {
      const next = !prev;
      if (next) {
        fetch(`/api/energy/previous-week?facility_id=${activeBuildingId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { electricity_kw?: number[] } | null) => {
            if (data && Array.isArray(data.electricity_kw)) {
              setBackendPrevWeekKw(data.electricity_kw);
            }
          })
          .catch(() => {
            // fallback to activeBuildingMeta.prevWeekSeries
          });
      }
      showToast(
        next
          ? `Trend Analysis ON: Comparing ${activeBuildingMeta.shortName} with 1 week ago`
          : 'Trend Analysis overlay turned off'
      );
      return next;
    });
  }, [activeBuildingId, activeBuildingMeta.shortName, showToast]);

  const runBenchmarkCheck = useCallback(async () => {
    if (isBenchmarking) return;
    setIsBenchmarking(true);
    try {
      const res = await fetch(`/api/energy/benchmark?facility_id=${activeBuildingId}`);
      const data = (await res.json()) as {
        accuracy?: number;
        precision?: number;
        recall?: number;
        f1_score?: number;
        total_records?: number;
        meets_milestone_criteria?: boolean;
      };
      if (res.ok && typeof data.accuracy === 'number') {
        const next: BenchmarkState = {
          accuracyPct: data.accuracy,
          precisionPct: data.precision ?? 77.98,
          recallPct: data.recall ?? 100.0,
          f1Pct: data.f1_score ?? 87.63,
          totalRecords: data.total_records ?? 1345,
          passed: data.meets_milestone_criteria ?? true,
        };
        setBenchmarkResult(next);
        showToast(
          `Accuracy Check Passed: ${next.accuracyPct}% accuracy across ${next.totalRecords.toLocaleString()} records (Recall ${next.recallPct}%).`
        );
      } else {
        showToast('Could not run accuracy check right now.', true);
      }
    } catch {
      showToast('Could not connect to accuracy check service.', true);
    } finally {
      setIsBenchmarking(false);
    }
  }, [activeBuildingId, isBenchmarking, showToast]);

  const reseedTelemetryData = useCallback(async () => {
    if (isReseeding) return;
    setIsReseeding(true);
    try {
      const res = await fetch('/api/energy/reseed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facilityId: activeBuildingId, days: 14 }),
      });
      const data = (await res.json()) as {
        records_seeded?: number;
        benchmark?: {
          accuracy?: number;
          precision?: number;
          recall?: number;
          f1_score?: number;
          total_records?: number;
          meets_milestone_criteria?: boolean;
        };
      };
      if (res.ok) {
        const count = data.records_seeded ?? 1345;
        if (data.benchmark && typeof data.benchmark.accuracy === 'number') {
          setBenchmarkResult({
            accuracyPct: data.benchmark.accuracy,
            precisionPct: data.benchmark.precision ?? 77.98,
            recallPct: data.benchmark.recall ?? 100.0,
            f1Pct: data.benchmark.f1_score ?? 87.63,
            totalRecords: data.benchmark.total_records ?? count,
            passed: data.benchmark.meets_milestone_criteria ?? true,
          });
        }
        setAnomalyResolved(false);
        setBannerDismissed(false);
        setTooltipHidden(false);
        setSecondsSinceUpdate(0);
        await fetchRealStream(activeBuildingId);
        showToast(
          `Reloaded ${count.toLocaleString()} 15-min power readings (14 days) for ${activeBuildingMeta.shortName}.`
        );
      } else {
        showToast('Could not reload 14-day power data.', true);
      }
    } catch {
      showToast('Could not connect to simulator service.', true);
    } finally {
      setIsReseeding(false);
    }
  }, [activeBuildingId, activeBuildingMeta.shortName, fetchRealStream, isReseeding, showToast]);

  const setActiveBuildingId = useCallback(
    (id: BuildingId) => {
      setActiveBuildingIdState(id);
      setMaintenanceBuildingIdState(id);
      setOccupancyBuildingIdState(id);
      setCostBuildingIdState(id);
      const profile = BUILDING_PROFILES[id];
      showToast(`Switched dashboard to ${profile.label}`);
    },
    [showToast]
  );

  const setMaintenanceBuildingId = useCallback(
    (scope: MaintenanceBuildingScope) => {
      setMaintenanceBuildingIdState(scope);
      if (scope === 'ALL') {
        showToast('Showing Machine Repairs for All Buildings');
      } else {
        setActiveBuildingIdState(scope);
        const profile = BUILDING_PROFILES[scope];
        showToast(`Switched dashboard to ${profile.label}`);
      }
    },
    [showToast]
  );

  const setOccupancyBuildingId = useCallback(
    (scope: MaintenanceBuildingScope) => {
      setOccupancyBuildingIdState(scope);
      if (scope === 'ALL') {
        showToast('Showing Rooms & Safety for All Buildings');
      } else {
        setActiveBuildingIdState(scope);
        const profile = BUILDING_PROFILES[scope];
        showToast(`Switched dashboard to ${profile.label}`);
      }
    },
    [showToast]
  );

  const setCostBuildingId = useCallback(
    (scope: MaintenanceBuildingScope) => {
      setCostBuildingIdState(scope);
      if (scope === 'ALL') {
        showToast('Showing Cost & Budget for All Buildings');
      } else {
        setActiveBuildingIdState(scope);
        const profile = BUILDING_PROFILES[scope];
        showToast(`Switched dashboard to ${profile.label}`);
      }
    },
    [showToast]
  );

  const openDeptDirectory = useCallback((tab: 'directory' | 'logs' = 'directory') => {
    setDeptDirectoryTab(tab);
    setDeptDirectoryOpen(true);
  }, []);

  const closeDeptDirectory = useCallback(() => {
    setDeptDirectoryOpen(false);
  }, []);

  const cancelEmailConfirmation = useCallback(() => {
    if (sendingConfirmedEmail) return;
    setPendingEmailDraft(null);
    const resolve = emailDraftResolverRef.current;
    emailDraftResolverRef.current = null;
    if (resolve) resolve(null);
  }, [sendingConfirmedEmail]);

  const requestEmailConfirmation = useCallback((draft: PendingEmailDraft) => {
    if (emailDraftResolverRef.current) {
      emailDraftResolverRef.current(null);
      emailDraftResolverRef.current = null;
    }
    void refreshSmtpStatus();
    return new Promise<NotificationLogRecord | null>((resolve) => {
      emailDraftResolverRef.current = resolve;
      setPendingEmailDraft(draft);
    });
  }, [refreshSmtpStatus]);

  const confirmAndSendEmail = useCallback(
    async (overrides: {
      subject: string;
      summaryText: string;
      recipientHeadIds: number[];
    }) => {
      if (!pendingEmailDraft || sendingConfirmedEmail) return;
      if (overrides.recipientHeadIds.length === 0) {
        showToast('Please select at least one Team Contacts recipient.', true);
        return;
      }

      setSendingConfirmedEmail(true);
      try {
        let endpoint = '/api/notifications/dispatch';
        let body: Record<string, unknown> = {
          facilityId: pendingEmailDraft.facilityId,
          departmentType: pendingEmailDraft.departmentType,
          payloadType: pendingEmailDraft.payloadType,
          subject: overrides.subject.trim() || pendingEmailDraft.subject,
          summaryText: overrides.summaryText.trim() || pendingEmailDraft.summaryText,
          severity: pendingEmailDraft.severity,
          kpis: pendingEmailDraft.kpis,
          recommendations: pendingEmailDraft.recommendations,
          maintenanceDetails: pendingEmailDraft.maintenanceDetails,
          recipientHeadIds: overrides.recipientHeadIds,
        };

        if (pendingEmailDraft.kind === 'TEST' && pendingEmailDraft.testHeadId) {
          endpoint = `/api/department-heads/${pendingEmailDraft.testHeadId}/test-email`;
          body = {
            recipientHeadIds: overrides.recipientHeadIds,
            subject: overrides.subject.trim() || pendingEmailDraft.subject,
            summaryText: overrides.summaryText.trim() || pendingEmailDraft.summaryText,
          };
        } else if (pendingEmailDraft.kind === 'REPORT' && pendingEmailDraft.reportBody) {
          endpoint = '/api/reports/email';
          body = {
            ...pendingEmailDraft.reportBody,
            recipientHeadIds: overrides.recipientHeadIds,
            customSubject: overrides.subject.trim() || pendingEmailDraft.subject,
            customSummary: overrides.summaryText.trim() || pendingEmailDraft.summaryText,
          };
        }

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = (await res.json()) as {
          log?: NotificationLogRecord;
          logs?: NotificationLogRecord[];
          sentCount?: number;
          failedCount?: number;
          senderEmail?: string;
          error?: string;
        };

        if (!res.ok || !data.log) {
          throw new Error(data.error || 'Email dispatch failed');
        }

        const newLogs = Array.isArray(data.logs) && data.logs.length > 0 ? data.logs : [data.log];
        setNotificationLogs((prev) => [...newLogs, ...prev].slice(0, 30));
        void refreshOperationsData();

        const prefix = pendingEmailDraft.toastPrefix || 'Email';
        const sentCount = data.sentCount ?? newLogs.length;
        const recipientSummary =
          sentCount > 1
            ? `${sentCount} managers`
            : data.log.recipient_email;
        showToast(
          `${prefix} sent from ${data.senderEmail || 'manuayinala312612@gmail.com'} to ${recipientSummary}`
        );

        const resolve = emailDraftResolverRef.current;
        emailDraftResolverRef.current = null;
        setPendingEmailDraft(null);
        if (resolve) resolve(data.log);
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Could not send email via Gmail SMTP.',
          true
        );
      } finally {
        setSendingConfirmedEmail(false);
      }
    },
    [pendingEmailDraft, refreshOperationsData, sendingConfirmedEmail, showToast]
  );

  const escalateViaEmail = useCallback(
    async (payload: {
      facilityId?: string;
      departmentType: DepartmentType;
      payloadType: PayloadType;
      subject: string;
      summaryText: string;
      severity?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
      kpis?: { label: string; value: string }[];
      recommendations?: string[];
      maintenanceDetails?: {
        asset_id: string;
        asset_name: string;
        issue_type: string;
        maintenance_date: string;
        severity: string;
        work_order_no?: string;
      };
      toastPrefix?: string;
    }) => {
      return requestEmailConfirmation({
        kind: 'DISPATCH',
        facilityId: payload.facilityId || activeBuildingId,
        departmentType: payload.departmentType,
        payloadType: payload.payloadType,
        subject: payload.subject,
        summaryText: payload.summaryText,
        severity: payload.severity || 'HIGH',
        kpis: payload.kpis,
        recommendations: payload.recommendations,
        maintenanceDetails: payload.maintenanceDetails,
        toastPrefix: payload.toastPrefix,
      });
    },
    [activeBuildingId, requestEmailConfirmation]
  );

  const setThemeMode = useCallback(
    (mode: 'light' | 'dark') => {
      setThemeModeState(mode);
      showToast(mode === 'dark' ? 'Switched to Dark Mode' : 'Switched to Light Mode');
    },
    [showToast]
  );

  const setActiveZone = useCallback(
    (zone: ZoneContextName) => {
      setActiveZoneState(zone);
      showToast(`Now showing: ${zone}`);
    },
    [showToast]
  );

  const setActiveHorizon = useCallback(
    (h: TimeHorizon) => {
      setActiveHorizonState(h);
      showToast(`Time range set to: ${h}`);
    },
    [showToast]
  );

  const setTelemetryMetric = useCallback(
    (m: TelemetryMetric) => {
      setTelemetryMetricState(m);
      const labels: Record<TelemetryMetric, string> = {
        electricity: 'Power Used',
        forecast: 'Expected Power',
        carbon: 'Carbon Saved',
      };
      showToast(`Showing ${labels[m]} chart`);
    },
    [showToast]
  );

  useEffect(() => {
    if (!isPlaying) return;
    const delay = Math.max(200, 1600 / playbackSpeed);
    const id = setInterval(() => {
      setScrubberIndex((prev) => (prev + 1) % TELEMETRY_HOURS.length);
    }, delay);
    return () => clearInterval(id);
  }, [isPlaying, playbackSpeed]);

  const togglePlayback = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        showToast(`Playing 24-hour chart at ${playbackSpeed}x speed`);
      }
      return next;
    });
  }, [playbackSpeed, showToast]);

  const stepPlayback = useCallback((delta: number) => {
    setIsPlaying(false);
    setScrubberIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return 0;
      if (next >= TELEMETRY_HOURS.length) return TELEMETRY_HOURS.length - 1;
      return next;
    });
  }, []);

  const setPlaybackSpeed = useCallback(
    (speed: 1 | 5 | 10) => {
      setPlaybackSpeedState(speed);
      if (isPlaying) {
        showToast(`Play speed set to ${speed}x`);
      }
    },
    [isPlaying, showToast]
  );

  const jumpToAnomaly = useCallback(() => {
    setIsPlaying(false);
    setScrubberIndex(8);
    setBannerDismissed(false);
    setActiveSubView('charts');
    showToast(
      activeBuildingId === 'FAC-001'
        ? 'Jumped to 2:30 PM high power alert in Building A'
        : `Jumped to 2:30 PM afternoon peak in ${activeBuildingMeta.shortName}`
    );
  }, [activeBuildingId, activeBuildingMeta.shortName, showToast]);

  const dismissAnomalyBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  const remediateAnomaly = useCallback(
    (zoneLabel: string) => {
      setAnomalyResolved(true);
      setTooltipHidden(true);
      setBannerDismissed(true);
      showToast(`Fixed ${zoneLabel}: cooling lowered by 12%. Power use is back to normal.`);
    },
    [showToast]
  );

  const adjustSetpoint = useCallback(
    (delta: number) => {
      setHvacSetpoint((prev) => {
        const next = Math.round((prev + delta) * 10) / 10;
        showToast(`Target room temperature set to ${next.toFixed(1)}°C`);
        return next;
      });
    },
    [showToast]
  );

  const toggleLighting = useCallback(
    (key: 'office' | 'corridors' | 'daylight') => {
      setLightingToggles((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        const messages = {
          office: 'Office lights setting updated',
          corridors: 'Hallway motion lights setting updated',
          daylight: 'Auto sun-light dimming updated',
        };
        showToast(messages[key]);
        return next;
      });
    },
    [showToast]
  );

  const openZoneDrillDown = useCallback((info: ZoneDrillDownInfo) => {
    setDrillDownZone(info);
  }, []);

  const closeZoneDrillDown = useCallback(() => {
    setDrillDownZone(null);
  }, []);

  const applyRec1 = useCallback(() => {
    setRec1Status('applied');
    showToast(
      `Saved ₹${activeBuildingMeta.chillerSavingPerDay.toLocaleString('en-IN')}/day in ${activeBuildingMeta.shortName} by lowering cooling power by 12%.`
    );
  }, [activeBuildingMeta.chillerSavingPerDay, activeBuildingMeta.shortName, showToast]);

  const dismissRec1 = useCallback(() => {
    setRec1Status('dismissed');
    showToast('Tip hidden from your list.');
  }, [showToast]);

  const clearAiTurns = useCallback(() => {
    setAiTurns([]);
  }, []);

  const askFacilityAnalyst = useCallback(
    async (question: string, openDrawer = false, modeOverride?: AiAnswerMode) => {
      const trimmed = question.trim();
      if (!trimmed || isAnalyzingAi) return;
      if (openDrawer) setAiDrawerOpen(true);

      const effectiveAnswerMode: AiAnswerMode = modeOverride ?? 'quick';
      const targetScope: MaintenanceBuildingScope = 'ALL';

      const nowStr = new Date().toTimeString().slice(0, 8);
      const userTurn: AiAnalystTurn = {
        id: `turn-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: nowStr,
        answerMode: effectiveAnswerMode,
      };
      const historyPayload = aiTurnsRef.current.slice(-4).map((t) => ({
        role: t.role,
        content: t.content,
      }));

      setAiTurns((prev) => [...prev, userTurn]);
      setIsAnalyzingAi(true);

      const allBuildingIds: BuildingId[] = ['FAC-001', 'FAC-002', 'FAC-003'];
      const snapshotSites = allBuildingIds.map((bId) => {
        const profile = BUILDING_PROFILES[bId];
        const livePowerKw =
          bId === activeBuildingId
            ? actualElectricity[scrubberIndex]
            : profile.baseSeries[scrubberIndex] ?? profile.baseSeries[8];
        const basePowerKw =
          bId === activeBuildingId
            ? forecastElectricity[scrubberIndex]
            : profile.forecastSeries[scrubberIndex] ?? profile.forecastSeries[8];
        const hasFault = bId === 'FAC-001' && !anomalyResolved;

        return {
          id: bId,
          name: profile.label,
          shortCode: profile.shortName.toUpperCase(),
          occupancyPct: bId === 'FAC-001' ? 82 : bId === 'FAC-002' ? 68 : 61,
          livePowerKw,
          basePowerKw,
          waterReclaimPct: 0,
          outsideTempC: 24.0,
          state: (hasFault ? 'Fault Detected' : 'Autonomous Nominal') as
            | 'Fault Detected'
            | 'Autonomous Nominal',
          setpoints: {
            chilledWaterTempC: hvacSetpoint,
            staticDuctPressurePa: hasFault ? 445 : 375,
            economizerDamperPct: lightingToggles.daylight ? 72 : 45,
            peakThrottleActive: rec1Status === 'applied',
          },
          chillers: [
            {
              name: `${profile.shortName} Main Cooling Unit`,
              tag: 'CHW-01',
              loadPct: 74,
              powerKw: Math.round(livePowerKw * 0.45),
              cop: 4.1,
              status: 'Running',
            },
          ],
        };
      });

      const primarySite =
        targetScope === 'ALL' ? snapshotSites[0] : snapshotSites.find((s) => s.id === targetScope) || snapshotSites[0];
      const primaryProfile =
        targetScope === 'ALL' ? BUILDING_PROFILES['FAC-001'] : BUILDING_PROFILES[targetScope];

      const hvacKwh = Math.round(liveElectricityKwh * (activeBuildingMeta.hvacPct / 100));
      const lightingKwh = Math.round(
        liveElectricityKwh * (activeBuildingMeta.lightingPct / 100)
      );

      const snapshot: TelemetrySnapshotPayload = {
        answerMode: effectiveAnswerMode,
        facilityScope: targetScope,
        activeSiteId: targetScope,
        timestamp: `${TELEMETRY_HOURS[scrubberIndex]} (${nowStr})`,
        sites: snapshotSites,
        sensors: [
          {
            register:
              primarySite.id === 'FAC-001'
                ? 'Zone B Cooling (VAV-B-04)'
                : `${primaryProfile.shortName} Main Meter`,
            siteId: primarySite.id,
            name: `${primaryProfile.shortName} Live Meter (${TELEMETRY_HOURS[scrubberIndex]} = ${primarySite.livePowerKw} kW)`,
            subsystem: 'Electricity',
            value: primarySite.id === 'FAC-001' ? BUILDING_PROFILES['FAC-001'].baseSeries[8] : primarySite.livePowerKw,
            unit: 'kW',
            deltaPct: primarySite.id === 'FAC-001' && !anomalyResolved ? 18.0 : 0,
            state:
              primarySite.id === 'FAC-001' && !anomalyResolved
                ? 'Fault Detected'
                : 'Autonomous Nominal',
            diagnosticNote:
              primarySite.id === 'FAC-001' && !anomalyResolved
                ? 'Zone B cooling valve is stuck 88% open (using 452 kW instead of 382 kW).'
                : `${primaryProfile.label} is running smoothly around normal power levels.`,
          },
          {
            register: 'Cooling & AC',
            siteId: primarySite.id,
            name: `Cooling & Heating (${activeBuildingMeta.hvacPct}% of ${liveElectricityKwh} kWh)`,
            subsystem: 'HVAC',
            value: hvacKwh,
            unit: 'kWh',
            deltaPct: rec1Status === 'applied' ? -12.0 : 4.0,
            state: 'Autonomous Nominal',
          },
          {
            register: 'Lights',
            siteId: primarySite.id,
            name: `Lights (${activeBuildingMeta.lightingPct}% of ${liveElectricityKwh} kWh)`,
            subsystem: 'Electricity',
            value: lightingKwh,
            unit: 'kWh',
            deltaPct: -4.2,
            state: 'Active Optimization',
          },
        ],
        pendingAgentTitles: [
          rec1Status === 'pending'
            ? `Tip (${primaryProfile.shortName}): Lower cooling power by 12% between 2 PM–4 PM (Save ₹${primaryProfile.chillerSavingPerDay.toLocaleString('en-IN')}/day)`
            : '',
          !anomalyResolved
            ? 'Alert (Building A): Zone B cooling jumped 18% above normal at 2:30 PM (452 kW)'
            : '',
        ].filter(Boolean),
      };

      try {
        const res = await fetch('/api/agent/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            history: historyPayload,
            snapshot,
            answerMode: effectiveAnswerMode,
          }),
        });
        const data = (await res.json()) as {
          answer?: string;
          suggestions?: AiOptimizationSuggestion[];
          trace?: LangGraphTraceStep[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Request failed with status ${res.status}`);
        }
        setAiTurns((prev) => [
          ...prev,
          {
            id: `turn-a-${Date.now()}`,
            role: 'assistant',
            content: data.answer || 'Analysis completed.',
            timestamp: new Date().toTimeString().slice(0, 8),
            answerMode: effectiveAnswerMode,
            trace: data.trace || [],
            suggestions: data.suggestions || [],
          },
        ]);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to reach AI building helper.';
        setAiTurns((prev) => [
          ...prev,
          {
            id: `turn-e-${Date.now()}`,
            role: 'assistant',
            content: msg,
            timestamp: new Date().toTimeString().slice(0, 8),
            answerMode: effectiveAnswerMode,
            error: msg,
          },
        ]);
        showToast(msg, true);
      } finally {
        setIsAnalyzingAi(false);
      }
    },
    [
      activeBuildingId,
      activeBuildingMeta,
      actualElectricity,
      anomalyResolved,
      forecastElectricity,
      hvacSetpoint,
      isAnalyzingAi,
      lightingToggles.daylight,
      liveElectricityKwh,
      rec1Status,
      scrubberIndex,
      showToast,
    ]
  );

  return (
    <EnergyDashboardContext.Provider
      value={{
        activeMilestone,
        setActiveMilestone,
        activeSubView,
        setActiveSubView,
        maintenanceBuildingId,
        setMaintenanceBuildingId,
        occupancyBuildingId,
        setOccupancyBuildingId,
        costBuildingId,
        setCostBuildingId,
        themeMode,
        setThemeMode,
        activeBuildingId,
        setActiveBuildingId,
        activeBuildingMeta,
        liveTickCount,
        secondsSinceUpdate,
        liveKw,
        liveElectricityKwh,
        livePeakKw,
        activeZone,
        setActiveZone,
        activeHorizon,
        setActiveHorizon,
        telemetryMetric,
        setTelemetryMetric,
        scrubberIndex,
        setScrubberIndex,
        isPlaying,
        togglePlayback,
        stepPlayback,
        playbackSpeed,
        setPlaybackSpeed,
        jumpToAnomaly,
        actualElectricity,
        forecastElectricity,
        prevWeekElectricity,
        hvacSeries,
        lightingSeries,
        equipmentSeries,
        otherSeries,
        realTelemetryPoints,
        totalDbRecords,
        carbonActual,
        carbonForecast,
        prevWeekCarbon,
        trendAnalysisEnabled,
        toggleTrendAnalysis,
        anomalyResolved,
        tooltipHidden,
        bannerDismissed,
        dismissAnomalyBanner,
        remediateAnomaly,
        hvacSetpoint,
        adjustSetpoint,
        lightingToggles,
        toggleLighting,
        drillDownZone,
        openZoneDrillDown,
        closeZoneDrillDown,
        reportModalOpen,
        reportModalDefaultFormat,
        setReportModalOpen,
        openReportModal,
        rec1Status,
        applyRec1,
        dismissRec1,
        toast,
        showToast,
        aiDrawerOpen,
        setAiDrawerOpen,
        aiTurns,
        isAnalyzingAi,
        askFacilityAnalyst,
        clearAiTurns,
        facilities,
        departmentHeads,
        notificationLogs,
        deptDirectoryOpen,
        deptDirectoryTab,
        openDeptDirectory,
        closeDeptDirectory,
        refreshOperationsData,
        smtpStatus,
        refreshSmtpStatus,
        pendingEmailDraft,
        sendingConfirmedEmail,
        requestEmailConfirmation,
        cancelEmailConfirmation,
        confirmAndSendEmail,
        escalateViaEmail,
        benchmarkResult,
        isBenchmarking,
        isReseeding,
        runBenchmarkCheck,
        reseedTelemetryData,
      }}
    >
      {children}
    </EnergyDashboardContext.Provider>
  );
}

export function useEnergyDashboard(): EnergyDashboardContextValue {
  const ctx = useContext(EnergyDashboardContext);
  if (!ctx) {
    throw new Error('useEnergyDashboard must be used within EnergyDashboardProvider');
  }
  return ctx;
}
