import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Building2,
  Compass,
  Flame,
  Layers,
  Thermometer,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BUILDING_LIST,
  BUILDING_PROFILES,
  BuildingId,
  MaintenanceBuildingScope,
  TELEMETRY_HOURS,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';
import type {
  AssetDiagnosticReport,
  HealthTier,
  MaintenanceAsset,
  WorkOrderSeverity,
} from '../../types/maintenance';
import { AssetInspectionModal } from '../maintenance/AssetInspectionModal';
import {
  ArchitecturalZone,
  CAMPUS_BUILDING_FOOTPRINTS,
  FLOOR_BANDS,
  FLOOR_PLAN_BLUEPRINTS,
  FloorBand,
} from './floorPlanLayouts';

export type FloorPlanOverlayMode = 'energy' | 'maintenance';

interface FacilityFloorPlanProps {
  defaultOverlay?: FloorPlanOverlayMode;
  assets?: MaintenanceAsset[];
  buildingScope?: MaintenanceBuildingScope;
  onInspectAsset?: (assetId: string) => void;
}

interface ZoneComputedState {
  zone: ArchitecturalZone;
  kw: number;
  wattsPerSqFt: number;
  energyRatio: number; // 0..1 intensity
  energyTier: 'low' | 'moderate' | 'normal' | 'peak' | 'critical';
  isEnergySpike: boolean;
  zoneAssets: MaintenanceAsset[];
  worstTier: HealthTier;
  minHealthScore: number;
  activeWoCount: number;
}

const TIER_SEVERITY_RANK: Record<HealthTier, number> = {
  Critical: 4,
  Warning: 3,
  Good: 2,
  Excellent: 1,
};

function getEnergyPalette(tier: ZoneComputedState['energyTier'], isDark: boolean) {
  switch (tier) {
    case 'critical':
      return {
        fill: isDark ? 'rgba(225, 29, 72, 0.28)' : 'rgba(244, 63, 94, 0.20)',
        stroke: isDark ? '#FB7185' : '#E11D48',
        badgeText: isDark ? '#FDA4AF' : '#BE123C',
        label: 'Alert Load',
      };
    case 'peak':
      return {
        fill: isDark ? 'rgba(245, 158, 11, 0.24)' : 'rgba(245, 158, 11, 0.18)',
        stroke: isDark ? '#FBBF24' : '#D97706',
        badgeText: isDark ? '#FDE68A' : '#B45309',
        label: 'Peak Load',
      };
    case 'normal':
      return {
        fill: isDark ? 'rgba(37, 99, 235, 0.24)' : 'rgba(37, 99, 235, 0.13)',
        stroke: isDark ? '#60A5FA' : '#2563EB',
        badgeText: isDark ? '#93C5FD' : '#1D4ED8',
        label: 'Workday Normal',
      };
    case 'moderate':
      return {
        fill: isDark ? 'rgba(14, 165, 233, 0.20)' : 'rgba(56, 189, 248, 0.14)',
        stroke: isDark ? '#38BDF8' : '#0284C7',
        badgeText: isDark ? '#7DD3FC' : '#0369A1',
        label: 'Moderate Load',
      };
    default:
      return {
        fill: isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(16, 185, 129, 0.13)',
        stroke: isDark ? '#34D399' : '#059669',
        badgeText: isDark ? '#6EE7B7' : '#047857',
        label: 'Low Base',
      };
  }
}

function getMaintenancePalette(tier: HealthTier, isDark: boolean) {
  switch (tier) {
    case 'Critical':
      return {
        fill: isDark ? 'rgba(225, 29, 72, 0.26)' : 'rgba(244, 63, 94, 0.17)',
        stroke: isDark ? '#FB7185' : '#E11D48',
        pinFill: '#E11D48',
        textClass: 'text-rose-600 dark:text-rose-400',
        dotClass: 'bg-rose-500',
      };
    case 'Warning':
      return {
        fill: isDark ? 'rgba(245, 158, 11, 0.22)' : 'rgba(245, 158, 11, 0.16)',
        stroke: isDark ? '#FBBF24' : '#D97706',
        pinFill: '#D97706',
        textClass: 'text-amber-600 dark:text-amber-400',
        dotClass: 'bg-amber-500',
      };
    case 'Good':
      return {
        fill: isDark ? 'rgba(37, 99, 235, 0.20)' : 'rgba(37, 99, 235, 0.11)',
        stroke: isDark ? '#60A5FA' : '#2563EB',
        pinFill: '#2563EB',
        textClass: 'text-royalBlue dark:text-blue-400',
        dotClass: 'bg-royalBlue',
      };
    default:
      return {
        fill: isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(16, 185, 129, 0.12)',
        stroke: isDark ? '#34D399' : '#059669',
        pinFill: '#059669',
        textClass: 'text-emerald-600 dark:text-emerald-400',
        dotClass: 'bg-emerald-500',
      };
  }
}

export function FacilityFloorPlan({
  defaultOverlay = 'energy',
  assets: propAssets,
  buildingScope,
  onInspectAsset,
}: FacilityFloorPlanProps) {
  const {
    themeMode,
    activeBuildingId,
    actualElectricity,
    scrubberIndex,
    anomalyResolved,
    hvacSetpoint,
    lightingToggles,
    liveTickCount,
    openZoneDrillDown,
    remediateAnomaly,
    askFacilityAnalyst,
    escalateViaEmail,
    showToast,
  } = useEnergyDashboard();

  const isDark = themeMode === 'dark';

  const [overlayMode, setOverlayMode] = useState<FloorPlanOverlayMode>(defaultOverlay);
  const [localScope, setLocalScope] = useState<MaintenanceBuildingScope>(
    buildingScope ?? activeBuildingId
  );
  const [floorBand, setFloorBand] = useState<FloorBand>('ALL');
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('A-F2-ZONEB');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const [fetchedAssets, setFetchedAssets] = useState<MaintenanceAsset[]>([]);
  const [localInspectAssetId, setLocalInspectAssetId] = useState<string | null>(null);

  // Sync localScope when parent buildingScope or activeBuildingId changes
  useEffect(() => {
    setLocalScope(buildingScope ?? activeBuildingId);
  }, [buildingScope, activeBuildingId]);

  useEffect(() => {
    setOverlayMode(defaultOverlay);
  }, [defaultOverlay]);

  // Self-load assets from SQLite when not provided via props (e.g., Milestone 1 view)
  const fetchStandaloneAssets = useCallback(async () => {
    try {
      const res = await fetch('/api/m2/assets?facility_id=ALL');
      if (!res.ok) return;
      const data = (await res.json()) as { assets?: MaintenanceAsset[] };
      if (Array.isArray(data.assets)) {
        setFetchedAssets(data.assets);
      }
    } catch {
      // keep fallback empty list
    }
  }, []);

  useEffect(() => {
    if (!propAssets) {
      void fetchStandaloneAssets();
    }
  }, [propAssets, fetchStandaloneAssets]);

  const allAssets = propAssets ?? fetchedAssets;

  const assetMap = useMemo(() => {
    const map = new Map<string, MaintenanceAsset>();
    for (const a of allAssets) {
      map.set(a.asset_id, a);
    }
    return map;
  }, [allAssets]);

  // Compute live zone state for a given building
  const computeBuildingZones = useCallback(
    (facId: BuildingId): ZoneComputedState[] => {
      const blueprint = FLOOR_PLAN_BLUEPRINTS[facId];
      const profile = BUILDING_PROFILES[facId];
      const totalBuildingKw =
        facId === activeBuildingId
          ? actualElectricity[scrubberIndex] ?? profile.baseSeries[scrubberIndex]
          : Math.max(
              24,
              Math.round(
                (profile.baseSeries[scrubberIndex] ?? 220) +
                  (facId === 'FAC-001' && anomalyResolved && scrubberIndex === 8 ? -70 : 0) +
                  ((22.5 - hvacSetpoint) * 5) +
                  ((liveTickCount % 5) - 2)
              )
            );

      const zoneBSpikeMultiplier =
        facId === 'FAC-001' && !anomalyResolved && scrubberIndex >= 6 && scrubberIndex <= 9
          ? 1.38
          : 1;

      const rawWeights = blueprint.zones.map((z) => {
        const hvacFactor = 1 + (22.5 - hvacSetpoint) * 0.03 * z.hvacWeight;
        const lightFactor = lightingToggles.office ? 1 : 1 - 0.14 * z.lightingWeight;
        const spikeFactor = z.id === 'A-F2-ZONEB' ? zoneBSpikeMultiplier : 1;
        return z.baseSharePct * Math.max(0.6, hvacFactor) * Math.max(0.7, lightFactor) * spikeFactor;
      });
      const weightSum = rawWeights.reduce((sum, w) => sum + w, 0) || 100;

      return blueprint.zones.map((zone, idx) => {
        const kw = Math.round((totalBuildingKw * rawWeights[idx]) / weightSum);
        const wattsPerSqFt = Number(((kw * 1000) / zone.areaSqFt).toFixed(1));
        const isEnergySpike =
          zone.id === 'A-F2-ZONEB' && !anomalyResolved && scrubberIndex >= 6 && scrubberIndex <= 9;

        const ratio = Math.min(1, Math.max(0, (wattsPerSqFt - 6) / 16));
        const energyTier: ZoneComputedState['energyTier'] = isEnergySpike || wattsPerSqFt >= 19.5
          ? 'critical'
          : wattsPerSqFt >= 16.0
          ? 'peak'
          : wattsPerSqFt >= 12.5
          ? 'normal'
          : wattsPerSqFt >= 9.5
          ? 'moderate'
          : 'low';

        const zoneAssets = zone.assetIds
          .map((id) => assetMap.get(id))
          .filter((a): a is MaintenanceAsset => Boolean(a));

        let worstTier: HealthTier = 'Excellent';
        let minHealthScore = 100;
        let activeWoCount = 0;

        for (const a of zoneAssets) {
          if (TIER_SEVERITY_RANK[a.health_tier] > TIER_SEVERITY_RANK[worstTier]) {
            worstTier = a.health_tier;
          }
          if (a.health_score < minHealthScore) {
            minHealthScore = a.health_score;
          }
          if (a.active_work_order_no) {
            activeWoCount += 1;
          }
        }

        return {
          zone,
          kw,
          wattsPerSqFt,
          energyRatio: ratio,
          energyTier,
          isEnergySpike,
          zoneAssets,
          worstTier,
          minHealthScore,
          activeWoCount,
        };
      });
    },
    [
      activeBuildingId,
      actualElectricity,
      anomalyResolved,
      assetMap,
      hvacSetpoint,
      lightingToggles.office,
      liveTickCount,
      scrubberIndex,
    ]
  );

  const campusZonesByBuilding = useMemo(
    () => ({
      'FAC-001': computeBuildingZones('FAC-001'),
      'FAC-002': computeBuildingZones('FAC-002'),
      'FAC-003': computeBuildingZones('FAC-003'),
    }),
    [computeBuildingZones]
  );

  const allZoneStates = useMemo(
    () => [
      ...campusZonesByBuilding['FAC-001'],
      ...campusZonesByBuilding['FAC-002'],
      ...campusZonesByBuilding['FAC-003'],
    ],
    [campusZonesByBuilding]
  );

  const activeZones = useMemo(
    () => (localScope === 'ALL' ? allZoneStates : campusZonesByBuilding[localScope]),
    [localScope, allZoneStates, campusZonesByBuilding]
  );

  // Ensure selectedZoneId always stays valid inside current scope & floor band
  useEffect(() => {
    const visibleInFloor = activeZones.filter(
      (z) => floorBand === 'ALL' || z.zone.floorBand === floorBand
    );
    const pool = visibleInFloor.length > 0 ? visibleInFloor : activeZones;
    if (pool.length === 0) return;

    if (!pool.some((z) => z.zone.id === selectedZoneId)) {
      const priority =
        overlayMode === 'maintenance'
          ? [...pool].sort((a, b) => a.minHealthScore - b.minHealthScore)[0]
          : [...pool].sort((a, b) => b.wattsPerSqFt - a.wattsPerSqFt)[0];
      if (priority) {
        setSelectedZoneId(priority.zone.id);
        setSelectedAssetId(priority.zoneAssets[0]?.asset_id ?? null);
      }
    }
  }, [activeZones, floorBand, overlayMode, selectedZoneId]);

  const inspectedZoneState = useMemo(() => {
    const targetId = hoveredZoneId || selectedZoneId;
    return activeZones.find((z) => z.zone.id === targetId) || activeZones[0];
  }, [activeZones, hoveredZoneId, selectedZoneId]);

  const handleOpenAssetModal = (assetId: string) => {
    if (onInspectAsset) {
      onInspectAsset(assetId);
    } else {
      setLocalInspectAssetId(assetId);
    }
  };

  // Fallback work order creator for standalone M1 inspection modal
  const handleStandaloneCreateWorkOrder = async (payload: {
    asset_id: string;
    issue_type: string;
    severity: WorkOrderSeverity;
    maintenance_date: string;
    assigned_technician: string;
    estimated_cost_inr: number;
    alsoEmailManager: boolean;
  }): Promise<boolean> => {
    try {
      const res = await fetch('/api/m2/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset_id: payload.asset_id,
          issue_type: payload.issue_type,
          severity: payload.severity,
          maintenance_date: payload.maintenance_date,
          assigned_technician: payload.assigned_technician,
          estimated_cost_inr: payload.estimated_cost_inr,
        }),
      });
      const data = (await res.json()) as {
        work_order?: {
          work_order_no: string;
          asset_id: string;
          asset_name: string;
          facility_id: string;
          issue_type: string;
          severity: WorkOrderSeverity;
          maintenance_date: string;
        };
        error?: string;
      };
      if (!res.ok || !data.work_order) {
        throw new Error(data.error || 'Work order creation failed');
      }
      await fetchStandaloneAssets();
      showToast(
        `Created work order ${data.work_order.work_order_no} for ${data.work_order.asset_name}.`
      );
      if (payload.alsoEmailManager) {
        await escalateViaEmail({
          facilityId: data.work_order.facility_id,
          departmentType: 'MAINTENANCE',
          payloadType: 'MAINTENANCE_TICKET',
          severity: data.work_order.severity,
          subject: `Maintenance Ticket ${data.work_order.work_order_no}: ${data.work_order.asset_name}`,
          summaryText: `Predictive maintenance work order ${data.work_order.work_order_no} created from Floor Plan inspection for ${data.work_order.asset_name}. Issue: ${data.work_order.issue_type}.`,
          maintenanceDetails: {
            asset_id: data.work_order.asset_id,
            asset_name: data.work_order.asset_name,
            issue_type: data.work_order.issue_type,
            maintenance_date: data.work_order.maintenance_date,
            severity: data.work_order.severity,
            work_order_no: data.work_order.work_order_no,
          },
          toastPrefix: `Ticket ${data.work_order.work_order_no}`,
        });
      }
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Create failed', true);
      return false;
    }
  };

  const handleStandaloneAskAi = (report: AssetDiagnosticReport) => {
    setLocalInspectAssetId(null);
    const bLabel =
      BUILDING_PROFILES[report.asset.facility_id as BuildingId]?.label || report.asset.facility_id;
    const prompt = [
      `Analyze ${report.asset.name} (${report.asset.asset_id}) in ${bLabel} (${report.asset.location}):`,
      `- Health Score: ${report.health.health_score}/100 (${report.health.health_tier})`,
      `- Vibration: ${report.asset.vibration_mm_s.toFixed(2)} mm/s RMS | Temp: ${report.asset.temp_c.toFixed(1)}°C`,
      `- Predicted RUL: ${report.health.rul_hours} hrs | Diagnostics: ${report.health.diagnostics.join('; ')}`,
      `Recommend immediate engineering action and energy impact.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleZoneRoomDrillDown = (zState: ZoneComputedState) => {
    const d = zState.zone.drillDownDefaults;
    const isSpike = zState.isEnergySpike;
    openZoneDrillDown({
      zoneName: zState.zone.name,
      kw: `${zState.kw} kW`,
      status: isSpike
        ? 'High Alert (+18% above expected)'
        : zState.energyTier === 'peak'
        ? 'Peak Demand Watch'
        : 'Normal Operation',
      terminal: d.terminal,
      temp: `${isSpike ? '24.4' : d.tempC.toFixed(1)}°C (Target: ${hvacSetpoint.toFixed(1)}°C)`,
      humidity: `${d.humidityPct}%`,
      airflow: `${isSpike ? 1420 : d.airflowCfm} CFM`,
      valve: `${isSpike ? 88 : d.valvePct}% Open`,
    });
  };

  const scopeTitle =
    localScope === 'ALL'
      ? 'Campus Portfolio (Buildings A, B & C)'
      : BUILDING_PROFILES[localScope].label;

  const activeBlueprint = localScope !== 'ALL' ? FLOOR_PLAN_BLUEPRINTS[localScope] : null;
  const currentScrubLabel = TELEMETRY_HOURS[scrubberIndex] || '2:30 PM';

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
      {/* Header Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 pb-4 border-b border-slate-100 dark:border-nocBorder">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-royalBlue dark:text-blue-400 shrink-0" />
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Interactive Facility Floor Plan &amp; Zone Overlays
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {scopeTitle} · {currentScrubLabel} ·{' '}
            {overlayMode === 'energy'
              ? 'Live Spatial kW & Thermal Load Heatmap'
              : 'Live Equipment Health & ISO 10816 Maintenance Status'}
          </p>
        </div>

        {/* Right Controls: Overlay Switcher + Scope Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Overlay Mode Toggle */}
          <div
            role="group"
            aria-label="Floor plan overlay mode"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-nocCardElevated border border-slate-200/80 dark:border-nocBorder"
          >
            <button
              type="button"
              onClick={() => setOverlayMode('energy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                overlayMode === 'energy'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Energy Usage Heatmap</span>
            </button>
            <button
              type="button"
              onClick={() => setOverlayMode('maintenance')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                overlayMode === 'maintenance'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance Status</span>
            </button>
          </div>

          {/* Building Quick Tabs */}
          <div
            role="group"
            aria-label="Floor plan building filter"
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-nocCardElevated border border-slate-200/80 dark:border-nocBorder"
          >
            <button
              type="button"
              onClick={() => {
                setLocalScope('ALL');
                setFloorBand('ALL');
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                localScope === 'ALL'
                  ? 'bg-white dark:bg-nocCard text-slateDark dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white'
              }`}
            >
              Campus
            </button>
            {BUILDING_LIST.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setLocalScope(b.id);
                  setFloorBand('ALL');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  localScope === b.id
                    ? 'bg-white dark:bg-nocCard text-slateDark dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white'
                }`}
              >
                {b.shortName}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Floor Level Filter Strip (shown when inspecting a specific building) */}
      {localScope !== 'ALL' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 pb-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {FLOOR_BANDS.map((band) => (
              <button
                key={band}
                type="button"
                onClick={() => setFloorBand(band)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  floorBand === band
                    ? 'border-royalBlue bg-blue-50/80 dark:bg-blue-950/50 text-royalBlue dark:text-blue-400'
                    : 'border-slate-200 dark:border-nocBorder bg-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-nocCardElevated'
                }`}
              >
                {band === 'ALL' ? 'All Levels (Master Blueprint)' : band}
              </button>
            ))}
          </div>

          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            Click any architectural zone or equipment pin to inspect
          </span>
        </div>
      )}

      {/* Main Split View: Architectural SVG Canvas (8 cols) + Live Zone Inspector (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-3 items-stretch">
        {/* SVG Floor Plan Canvas */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="relative flex-1 rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50/70 dark:bg-[#0B1220] overflow-hidden">
            <svg
              viewBox="0 0 840 420"
              className="w-full h-auto block select-none"
              role="img"
              aria-label={`Architectural floor plan for ${scopeTitle} in ${overlayMode} mode`}
            >
              <defs>
                {/* CAD Architectural Grid Pattern */}
                <pattern
                  id="arch-grid-pattern"
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke={isDark ? 'rgba(148,163,184,0.08)' : 'rgba(100,116,139,0.09)'}
                    strokeWidth="0.75"
                  />
                </pattern>
                {/* Subtle Hatch Pattern for Elevator / Service Shafts */}
                <pattern
                  id="shaft-hatch"
                  width="8"
                  height="8"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="8"
                    stroke={isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.20)'}
                    strokeWidth="1.5"
                  />
                </pattern>
              </defs>

              {/* Blueprint Background Grid */}
              <rect width="840" height="420" fill="url(#arch-grid-pattern)" />

              {/* Top Architectural Title Bar inside SVG */}
              <text
                x="28"
                y="22"
                fontSize="10"
                fontWeight="700"
                letterSpacing="0.06em"
                fill={isDark ? '#94A3B8' : '#64748B'}
                className="font-mono uppercase"
              >
                {localScope === 'ALL'
                  ? 'SITE MASTER PLAN · CAMPUS CHILLED WATER & ELECTRICAL FEED'
                  : `${activeBlueprint?.title.toUpperCase()} · ARCHITECTURAL SCHEMATIC`}
              </text>

              {/* North Indicator & Scale Bar */}
              <g transform="translate(730, 12)">
                <line
                  x1="0"
                  y1="10"
                  x2="44"
                  y2="10"
                  stroke={isDark ? '#64748B' : '#94A3B8'}
                  strokeWidth="1.2"
                />
                <line
                  x1="0"
                  y1="6"
                  x2="0"
                  y2="14"
                  stroke={isDark ? '#64748B' : '#94A3B8'}
                  strokeWidth="1.2"
                />
                <line
                  x1="44"
                  y1="6"
                  x2="44"
                  y2="14"
                  stroke={isDark ? '#64748B' : '#94A3B8'}
                  strokeWidth="1.2"
                />
                <text
                  x="22"
                  y="7"
                  textAnchor="middle"
                  fontSize="8"
                  fill={isDark ? '#94A3B8' : '#64748B'}
                  className="font-mono"
                >
                  20m
                </text>
                <g transform="translate(66, 8)">
                  <circle
                    cx="0"
                    cy="0"
                    r="8"
                    fill="none"
                    stroke={isDark ? '#475569' : '#94A3B8'}
                    strokeWidth="1"
                  />
                  <path d="M 0 -5 L 3 3 L 0 1 L -3 3 Z" fill={isDark ? '#93C5FD' : '#2563EB'} />
                </g>
              </g>

              {localScope === 'ALL' ? (
                /* ===================== CAMPUS PORTFOLIO VIEW (ALL 3 BUILDINGS) ===================== */
                <g>
                  {/* Inter-building Chilled Water & 11kV Underground Loop */}
                  <path
                    d="M 159 388 L 159 404 L 682 404 L 682 388 M 421 388 L 421 404"
                    fill="none"
                    stroke={isDark ? '#38BDF8' : '#0284C7'}
                    strokeWidth="1.8"
                    strokeDasharray="5 4"
                    opacity="0.65"
                  />
                  <text
                    x="420"
                    y="416"
                    textAnchor="middle"
                    fontSize="8.5"
                    fill={isDark ? '#7DD3FC' : '#0369A1'}
                    className="font-mono"
                  >
                    CAMPUS DISTRICT CHILLED-WATER LOOP &amp; 11kV RING FEEDER
                  </text>

                  {CAMPUS_BUILDING_FOOTPRINTS.map((fp) => {
                    const bZones = campusZonesByBuilding[fp.facilityId];
                    const totalKw = bZones.reduce((s, z) => s + z.kw, 0);
                    const criticalCount = bZones.reduce(
                      (s, z) =>
                        s + z.zoneAssets.filter((a) => a.health_tier === 'Critical').length,
                      0
                    );
                    const warningCount = bZones.reduce(
                      (s, z) =>
                        s + z.zoneAssets.filter((a) => a.health_tier === 'Warning').length,
                      0
                    );

                    return (
                      <g key={fp.facilityId}>
                        {/* Outer Building Wall */}
                        <rect
                          x={fp.rect.x}
                          y={fp.rect.y}
                          width={fp.rect.w}
                          height={fp.rect.h}
                          rx="8"
                          fill={isDark ? '#111A2E' : '#FFFFFF'}
                          stroke={isDark ? '#334155' : '#94A3B8'}
                          strokeWidth="2"
                        />

                        {/* Building Header Strip */}
                        <g
                          onClick={() => setLocalScope(fp.facilityId)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={fp.rect.x + 1}
                            y={fp.rect.y + 1}
                            width={fp.rect.w - 2}
                            height="40"
                            rx="7"
                            fill={isDark ? '#17223B' : '#F1F5F9'}
                          />
                          <text
                            x={fp.rect.x + 12}
                            y={fp.rect.y + 18}
                            fontSize="11"
                            fontWeight="700"
                            fill={isDark ? '#F8FAFC' : '#0F172A'}
                          >
                            {fp.shortName}
                          </text>
                          <text
                            x={fp.rect.x + 12}
                            y={fp.rect.y + 32}
                            fontSize="8.5"
                            fill={isDark ? '#94A3B8' : '#64748B'}
                            className="font-mono"
                          >
                            {overlayMode === 'energy'
                              ? `${totalKw} kW live · Click header to zoom`
                              : `${criticalCount} Crit · ${warningCount} Warn · Click to zoom`}
                          </text>
                        </g>

                        {/* Stacked Zones inside Building Footprint */}
                        {bZones.map((zState, zIdx) => {
                          const zY = fp.rect.y + 48 + zIdx * ((fp.rect.h - 56) / bZones.length);
                          const zH = (fp.rect.h - 56) / bZones.length - 6;
                          const zX = fp.rect.x + 10;
                          const zW = fp.rect.w - 20;

                          const isSelected = selectedZoneId === zState.zone.id;
                          const isHovered = hoveredZoneId === zState.zone.id;
                          const palette =
                            overlayMode === 'energy'
                              ? getEnergyPalette(zState.energyTier, isDark)
                              : getMaintenancePalette(zState.worstTier, isDark);

                          return (
                            <g
                              key={zState.zone.id}
                              onMouseEnter={() => setHoveredZoneId(zState.zone.id)}
                              onMouseLeave={() => setHoveredZoneId(null)}
                              onClick={() => {
                                setSelectedZoneId(zState.zone.id);
                                setSelectedAssetId(zState.zoneAssets[0]?.asset_id ?? null);
                              }}
                              className="cursor-pointer"
                            >
                              <rect
                                x={zX}
                                y={zY}
                                width={zW}
                                height={zH}
                                rx="5"
                                fill={palette.fill}
                                stroke={palette.stroke}
                                strokeWidth={isSelected || isHovered ? 2.2 : 1.2}
                              />

                              <text
                                x={zX + 8}
                                y={zY + 16}
                                fontSize="9.5"
                                fontWeight="600"
                                fill={isDark ? '#F1F5F9' : '#0F172A'}
                              >
                                {zState.zone.shortLabel}
                              </text>

                              {overlayMode === 'energy' ? (
                                <text
                                  x={zX + zW - 8}
                                  y={zY + 16}
                                  textAnchor="end"
                                  fontSize="9.5"
                                  fontWeight="700"
                                  fill={isDark ? '#E2E8F0' : '#0F172A'}
                                  className="font-mono"
                                >
                                  {zState.kw} kW
                                </text>
                              ) : (
                                <text
                                  x={zX + zW - 8}
                                  y={zY + 16}
                                  textAnchor="end"
                                  fontSize="9"
                                  fontWeight="700"
                                  fill={palette.stroke}
                                  className="font-mono"
                                >
                                  {zState.minHealthScore}/100
                                </text>
                              )}

                              {/* Sub-caption or Asset Dots */}
                              {overlayMode === 'energy' ? (
                                <text
                                  x={zX + 8}
                                  y={zY + Math.min(31, zH - 7)}
                                  fontSize="8"
                                  fill={isDark ? '#94A3B8' : '#475569'}
                                  className="font-mono"
                                >
                                  {zState.wattsPerSqFt} W/sq ft · {zState.zone.floorBand}
                                </text>
                              ) : (
                                <g transform={`translate(${zX + 10}, ${zY + Math.min(30, zH - 9)})`}>
                                  {zState.zoneAssets.map((a, aIdx) => {
                                    const aPal = getMaintenancePalette(a.health_tier, isDark);
                                    return (
                                      <g key={a.asset_id} transform={`translate(${aIdx * 16}, 0)`}>
                                        <circle
                                          cx="0"
                                          cy="0"
                                          r="4.5"
                                          fill={aPal.pinFill}
                                          stroke={isDark ? '#0F172A' : '#FFFFFF'}
                                          strokeWidth="1.2"
                                        />
                                      </g>
                                    );
                                  })}
                                  <text
                                    x={zState.zoneAssets.length * 16 + 4}
                                    y="3"
                                    fontSize="8"
                                    fill={isDark ? '#94A3B8' : '#475569'}
                                    className="font-mono"
                                  >
                                    {zState.zoneAssets.length} assets
                                    {zState.activeWoCount > 0
                                      ? ` · ${zState.activeWoCount} WO`
                                      : ''}
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })}
                      </g>
                    );
                  })}
                </g>
              ) : (
                /* ===================== DETAILED SINGLE-BUILDING ARCHITECTURAL FLOOR PLAN ===================== */
                activeBlueprint && (
                  <g>
                    {/* Exterior Architectural Structural Perimeter Walls */}
                    <rect
                      x={activeBlueprint.footprintRect.x}
                      y={activeBlueprint.footprintRect.y}
                      width={activeBlueprint.footprintRect.w}
                      height={activeBlueprint.footprintRect.h}
                      rx="6"
                      fill={isDark ? '#0F172A' : '#FFFFFF'}
                      stroke={isDark ? '#475569' : '#64748B'}
                      strokeWidth="3"
                    />

                    {/* Structural Columns along Perimeter */}
                    {[42, 296, 582, 800].map((cx) =>
                      [46, 218, 382].map((cy) => (
                        <rect
                          key={`col-${cx}-${cy}`}
                          x={cx - 3}
                          y={cy - 3}
                          width="6"
                          height="6"
                          fill={isDark ? '#475569' : '#94A3B8'}
                        />
                      ))
                    )}

                    {/* Interior Hallways / Service Corridors */}
                    {activeBlueprint.corridors.map((c, idx) => (
                      <g key={`corr-${idx}`}>
                        <rect
                          x={c.x}
                          y={c.y}
                          width={c.w}
                          height={c.h}
                          fill={isDark ? '#1E293B' : '#F1F5F9'}
                          stroke={isDark ? '#334155' : '#CBD5E1'}
                          strokeWidth="1"
                          strokeDasharray="4 3"
                        />
                        {c.label && (
                          <text
                            x={c.x + c.w / 2}
                            y={c.y + c.h / 2 + 3}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="600"
                            letterSpacing="0.08em"
                            fill={isDark ? '#64748B' : '#94A3B8'}
                            className="font-mono"
                          >
                            {c.label}
                          </text>
                        )}
                      </g>
                    ))}

                    {/* Elevator / Mechanical Shaftways */}
                    {activeBlueprint.shaftways.map((s, idx) => (
                      <g key={`shaft-${idx}`}>
                        <rect
                          x={s.x}
                          y={s.y}
                          width={s.w}
                          height={s.h}
                          fill="url(#shaft-hatch)"
                          stroke={isDark ? '#475569' : '#94A3B8'}
                          strokeWidth="1.2"
                        />
                        <text
                          x={s.x + s.w / 2}
                          y={s.y + s.h / 2 + 3}
                          textAnchor="middle"
                          fontSize="7.5"
                          fontWeight="700"
                          fill={isDark ? '#94A3B8' : '#475569'}
                          className="font-mono"
                        >
                          {s.label}
                        </text>
                      </g>
                    ))}

                    {/* Architectural Zones */}
                    {activeZones.map((zState) => {
                      const { zone } = zState;
                      const isFloorMatch = floorBand === 'ALL' || zone.floorBand === floorBand;
                      const isSelected = selectedZoneId === zone.id;
                      const isHovered = hoveredZoneId === zone.id;

                      const energyPal = getEnergyPalette(zState.energyTier, isDark);
                      const maintPal = getMaintenancePalette(zState.worstTier, isDark);
                      const fill = overlayMode === 'energy' ? energyPal.fill : maintPal.fill;
                      const stroke = overlayMode === 'energy' ? energyPal.stroke : maintPal.stroke;

                      return (
                        <g
                          key={zone.id}
                          opacity={isFloorMatch ? 1 : 0.24}
                          onMouseEnter={() => setHoveredZoneId(zone.id)}
                          onMouseLeave={() => setHoveredZoneId(null)}
                          onClick={() => {
                            setSelectedZoneId(zone.id);
                            setSelectedAssetId(zState.zoneAssets[0]?.asset_id ?? null);
                          }}
                          className="cursor-pointer transition-opacity duration-200"
                        >
                          {/* Room Polygon */}
                          <rect
                            x={zone.rect.x}
                            y={zone.rect.y}
                            width={zone.rect.w}
                            height={zone.rect.h}
                            rx="4"
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={isSelected ? 2.6 : isHovered ? 2 : 1.3}
                          />

                          {/* Selected Corner Highlight Brackets */}
                          {isSelected && (
                            <rect
                              x={zone.rect.x - 3}
                              y={zone.rect.y - 3}
                              width={zone.rect.w + 6}
                              height={zone.rect.h + 6}
                              rx="6"
                              fill="none"
                              stroke={isDark ? '#93C5FD' : '#2563EB'}
                              strokeWidth="1.2"
                              strokeDasharray="6 4"
                            />
                          )}

                          {/* Room Label & Floor Tag */}
                          <text
                            x={zone.labelPos.x}
                            y={zone.labelPos.y}
                            fontSize={zone.rect.w < 120 ? '9' : '11'}
                            fontWeight="700"
                            fill={isDark ? '#F8FAFC' : '#0F172A'}
                          >
                            {zone.shortLabel}
                          </text>
                          <text
                            x={zone.labelPos.x}
                            y={zone.labelPos.y + 13}
                            fontSize="8.5"
                            fill={isDark ? '#94A3B8' : '#475569'}
                            className="font-mono"
                          >
                            {zone.floorBand} · {zone.areaSqFt.toLocaleString('en-IN')} sq ft
                          </text>

                          {/* Overlay-Specific In-Room Readout */}
                          {overlayMode === 'energy' ? (
                            <g>
                              <text
                                x={zone.rect.x + zone.rect.w - 10}
                                y={zone.rect.y + zone.rect.h - 24}
                                textAnchor="end"
                                fontSize={zone.rect.w < 120 ? '12' : '16'}
                                fontWeight="700"
                                fill={isDark ? '#F8FAFC' : '#0F172A'}
                                className="font-mono"
                              >
                                {zState.kw} kW
                              </text>
                              <text
                                x={zone.rect.x + zone.rect.w - 10}
                                y={zone.rect.y + zone.rect.h - 10}
                                textAnchor="end"
                                fontSize="8.5"
                                fontWeight="600"
                                fill={energyPal.badgeText}
                                className="font-mono"
                              >
                                {zState.wattsPerSqFt} W/sq ft
                                {zState.isEnergySpike ? ' · +18% SPIKE' : ''}
                              </text>
                            </g>
                          ) : (
                            /* Maintenance Mode: Live Equipment Pins inside Room */
                            <g>
                              {zState.zoneAssets.map((asset) => {
                                const pin = zone.assetPins[asset.asset_id];
                                if (!pin) return null;
                                const aPal = getMaintenancePalette(asset.health_tier, isDark);
                                const isAssetSelected = selectedAssetId === asset.asset_id;
                                const shortAssetCode = asset.asset_id
                                  .replace('AST-', '')
                                  .replace('FAC2-', '')
                                  .replace('FAC3-', '');

                                return (
                                  <g
                                    key={asset.asset_id}
                                    transform={`translate(${pin.x}, ${pin.y})`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedZoneId(zone.id);
                                      setSelectedAssetId(asset.asset_id);
                                    }}
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenAssetModal(asset.asset_id);
                                    }}
                                    className="cursor-pointer"
                                  >
                                    {/* Critical Pulsing Halo */}
                                    {asset.health_tier === 'Critical' && (
                                      <circle
                                        cx="0"
                                        cy="0"
                                        r="16"
                                        fill="none"
                                        stroke="#E11D48"
                                        strokeWidth="1.5"
                                        opacity="0.65"
                                      >
                                        <animate
                                          attributeName="r"
                                          from="11"
                                          to="21"
                                          dur="1.6s"
                                          repeatCount="indefinite"
                                        />
                                        <animate
                                          attributeName="opacity"
                                          from="0.75"
                                          to="0"
                                          dur="1.6s"
                                          repeatCount="indefinite"
                                        />
                                      </circle>
                                    )}

                                    {/* Selected Pin Ring */}
                                    {isAssetSelected && (
                                      <circle
                                        cx="0"
                                        cy="0"
                                        r="15"
                                        fill="none"
                                        stroke={isDark ? '#FFFFFF' : '#0F172A'}
                                        strokeWidth="1.8"
                                      />
                                    )}

                                    {/* Pin Marker Circle */}
                                    <circle
                                      cx="0"
                                      cy="0"
                                      r="11"
                                      fill={aPal.pinFill}
                                      stroke={isDark ? '#0F172A' : '#FFFFFF'}
                                      strokeWidth="2"
                                    />
                                    <text
                                      x="0"
                                      y="3.5"
                                      textAnchor="middle"
                                      fontSize="8.5"
                                      fontWeight="700"
                                      fill="#FFFFFF"
                                      className="font-mono"
                                    >
                                      {Math.round(asset.health_score)}
                                    </text>

                                    {/* Micro Asset Tag beneath Pin */}
                                    <rect
                                      x="-34"
                                      y="13"
                                      width="68"
                                      height="13"
                                      rx="3"
                                      fill={isDark ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.92)'}
                                      stroke={aPal.stroke}
                                      strokeWidth="0.7"
                                    />
                                    <text
                                      x="0"
                                      y="22"
                                      textAnchor="middle"
                                      fontSize="7.2"
                                      fontWeight="600"
                                      fill={isDark ? '#E2E8F0' : '#0F172A'}
                                      className="font-mono"
                                    >
                                      {shortAssetCode}
                                    </text>
                                  </g>
                                );
                              })}
                            </g>
                          )}
                        </g>
                      );
                    })}
                  </g>
                )
              )}
            </svg>
          </div>

          {/* Legend Footer beneath SVG */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            {overlayMode === 'energy' ? (
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/70" />
                  Low (&lt;9.5 W/sq ft)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-400/80" />
                  Moderate
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600/80" />
                  Workday Normal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/80" />
                  Peak Demand
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-600/85" />
                  High Alert / Spike
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Excellent (88–100)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-royalBlue" />
                  Good (72–87)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                  Warning (50–71)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-roseRed" />
                  Critical (&lt;50 · Pulsing)
                </span>
              </div>
            )}
            <span className="font-mono text-[10px] inline-flex items-center gap-1">
              <Compass className="w-3 h-3" />
              {localScope === 'ALL' ? 'Click building header to zoom in' : 'Double-click pin for diagnostics'}
            </span>
          </div>
        </div>

        {/* Right-Hand Adjacent Zone & Asset Inspector Panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200/90 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/40 p-4 flex flex-col justify-between gap-4">
          {inspectedZoneState && (
            <>
              <div className="space-y-4">
                {/* Zone Header */}
                <div className="pb-3 border-b border-slate-200/80 dark:border-nocBorder">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                      {BUILDING_PROFILES[inspectedZoneState.zone.facilityId].shortName} ·{' '}
                      {inspectedZoneState.zone.floorBand}
                    </span>
                    <span className="tabular-nums">
                      {inspectedZoneState.zone.areaSqFt.toLocaleString('en-IN')} sq ft
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-sm text-slateDark dark:text-white mt-1 leading-snug">
                    {inspectedZoneState.zone.name}
                  </h3>
                </div>

                {/* Overlay-Specific Inspector Content */}
                {overlayMode === 'energy' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard p-2.5">
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                          Zone Demand
                        </span>
                        <span className="font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                          {inspectedZoneState.kw} kW
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard p-2.5">
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 block">
                          Power Density
                        </span>
                        <span className="font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                          {inspectedZoneState.wattsPerSqFt}
                          <span className="text-[11px] font-normal ml-1">W/ft²</span>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Est. Hourly Run Cost</span>
                        <span className="font-mono font-bold text-slateDark dark:text-white tabular-nums">
                          ₹{Math.round(inspectedZoneState.kw * 8.5).toLocaleString('en-IN')}/hr
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Primary Terminal</span>
                        <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">
                          {inspectedZoneState.zone.drillDownDefaults.terminal}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Cooling Valve / Temp</span>
                        <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 tabular-nums">
                          {inspectedZoneState.isEnergySpike
                            ? '88% Open · 24.4°C'
                            : `${inspectedZoneState.zone.drillDownDefaults.valvePct}% · ${inspectedZoneState.zone.drillDownDefaults.tempC.toFixed(1)}°C`}
                        </span>
                      </div>
                    </div>

                    {inspectedZoneState.isEnergySpike && (
                      <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/40 p-3 space-y-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-roseRed shrink-0 mt-0.5" />
                          <p className="text-[11px] text-rose-900 dark:text-rose-200 leading-relaxed">
                            <strong>Zone B Spike (+18%):</strong> VAV-B-04 cooling valve stuck open at 88%. Lower cooling by 12% to normalize load.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => remediateAnomaly('Zone B: Main Offices')}
                          className="w-full py-1.5 px-3 rounded-lg bg-roseRed hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Lower Cooling by 12%
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        Monitored Zone Equipment ({inspectedZoneState.zoneAssets.length})
                      </span>
                      <span
                        className={`font-semibold ${
                          getMaintenancePalette(inspectedZoneState.worstTier, isDark).textClass
                        }`}
                      >
                        Worst: {inspectedZoneState.worstTier} ({inspectedZoneState.minHealthScore}/100)
                      </span>
                    </div>

                    <div className="space-y-2 max-h-[250px] overflow-y-auto pr-0.5">
                      {inspectedZoneState.zoneAssets.map((asset) => {
                        const aPal = getMaintenancePalette(asset.health_tier, isDark);
                        const isChosen = selectedAssetId === asset.asset_id;
                        return (
                          <div
                            key={asset.asset_id}
                            onClick={() => setSelectedAssetId(asset.asset_id)}
                            className={`rounded-lg border p-2.5 bg-white dark:bg-nocCard transition-colors cursor-pointer ${
                              isChosen
                                ? 'border-royalBlue dark:border-blue-400'
                                : 'border-slate-200/80 dark:border-nocBorder hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slateDark dark:text-white truncate">
                                  {asset.name}
                                </p>
                                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  {asset.asset_id}
                                  {asset.active_work_order_no
                                    ? ` · ${asset.active_work_order_no}`
                                    : ''}
                                </p>
                              </div>
                              <span
                                className={`font-mono text-xs font-bold tabular-nums shrink-0 ${aPal.textClass}`}
                              >
                                {Math.round(asset.health_score)}/100
                              </span>
                            </div>

                            {/* Health Progress Bar */}
                            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${aPal.dotClass}`}
                                style={{ width: `${Math.max(4, Math.min(100, asset.health_score))}%` }}
                              />
                            </div>

                            <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Activity className="w-3 h-3" />
                                {asset.vibration_mm_s.toFixed(2)} mm/s
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Thermometer className="w-3 h-3" />
                                {asset.temp_c.toFixed(1)}°C
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenAssetModal(asset.asset_id);
                                }}
                                className="text-royalBlue dark:text-blue-400 font-sans font-semibold hover:underline cursor-pointer"
                              >
                                Inspect →
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Inspector Action Buttons */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-nocBorder flex flex-wrap gap-2">
                {overlayMode === 'energy' ? (
                  <button
                    type="button"
                    onClick={() => handleZoneRoomDrillDown(inspectedZoneState)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Inspect Zone Cooling</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const targetAsset =
                        inspectedZoneState.zoneAssets.find(
                          (a) => a.asset_id === selectedAssetId
                        ) || inspectedZoneState.zoneAssets[0];
                      if (targetAsset) handleOpenAssetModal(targetAsset.asset_id);
                    }}
                    disabled={inspectedZoneState.zoneAssets.length === 0}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Inspect Asset Diagnostics</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const summary =
                      overlayMode === 'energy'
                        ? `Explain the energy load in ${inspectedZoneState.zone.name} (${BUILDING_PROFILES[inspectedZoneState.zone.facilityId].shortName}): currently ${inspectedZoneState.kw} kW (${inspectedZoneState.wattsPerSqFt} W/sq ft) at ${currentScrubLabel}.`
                        : `Summarize maintenance health for ${inspectedZoneState.zone.name} (${BUILDING_PROFILES[inspectedZoneState.zone.facilityId].shortName}): worst tier ${inspectedZoneState.worstTier} (${inspectedZoneState.minHealthScore}/100) across ${inspectedZoneState.zoneAssets.map((a) => a.asset_id).join(', ')}.`;
                    void askFacilityAnalyst(summary, true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-purple-700 dark:text-purple-400 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Ask AI</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Standalone Asset Inspection Modal when rendered inside Milestone 1 */}
      {!onInspectAsset && (
        <AssetInspectionModal
          assetId={localInspectAssetId}
          onClose={() => setLocalInspectAssetId(null)}
          onCreateWorkOrder={handleStandaloneCreateWorkOrder}
          onAskAiDiagnostics={handleStandaloneAskAi}
        />
      )}
    </section>
  );
}

export default FacilityFloorPlan;

