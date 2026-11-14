import { Bot, Eye, EyeOff, Flame, Layers, Thermometer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useFacilitySimulation } from '../../context/FacilitySimulationContext';
import { CampusSite, SensorPoint, SiteId } from '../../types/facility';

type OverlayMode = 'combined' | 'thermal' | 'anomaly';

interface FloorZoneBlueprint {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hotspotX: number;
  hotspotY: number;
  baseTempC: number;
  baseDensityWsqft: number;
  linkedRegister?: string;
  zoneType: 'chiller' | 'lab' | 'ahu' | 'office';
}

const CAMPUS_FLOORPLANS: Record<Exclude<SiteId, 'all'>, FloorZoneBlueprint[]> = {
  'palo-alto': [
    {
      id: 'pa-z1',
      label: 'Bldg A · R&D Cleanroom North',
      sublabel: 'AHU-01 · 142,000 sq ft',
      x: 24,
      y: 24,
      w: 230,
      h: 120,
      hotspotX: 138,
      hotspotY: 84,
      baseTempC: 21.8,
      baseDensityWsqft: 6.4,
      linkedRegister: 'MOD-PA-4001',
      zoneType: 'lab',
    },
    {
      id: 'pa-z2',
      label: 'Central Chiller Plant Yard',
      sublabel: 'CHW-PA-01/02/03',
      x: 274,
      y: 24,
      w: 168,
      h: 120,
      hotspotX: 358,
      hotspotY: 84,
      baseTempC: 24.4,
      baseDensityWsqft: 8.2,
      linkedRegister: 'BAC-PA-2088',
      zoneType: 'chiller',
    },
    {
      id: 'pa-z3',
      label: 'Bldg B · Executive Atrium & Labs',
      sublabel: 'AHU-04 · 195,000 sq ft',
      x: 462,
      y: 24,
      w: 194,
      h: 185,
      hotspotX: 558,
      hotspotY: 112,
      baseTempC: 23.2,
      baseDensityWsqft: 5.9,
      linkedRegister: 'BAC-PA-1104',
      zoneType: 'ahu',
    },
    {
      id: 'pa-z4',
      label: 'Sub-Basement Reclaim & Switchgear',
      sublabel: 'HYD-LOOP-A · 148,000 sq ft',
      x: 24,
      y: 162,
      w: 418,
      h: 94,
      hotspotX: 210,
      hotspotY: 209,
      baseTempC: 20.4,
      baseDensityWsqft: 4.1,
      linkedRegister: 'MOD-PA-7210',
      zoneType: 'office',
    },
  ],
  munich: [
    {
      id: 'muc-z1',
      label: 'Lab 01 · Battery Testing Wing',
      sublabel: 'AHU-02 · 118,000 sq ft',
      x: 24,
      y: 24,
      w: 240,
      h: 135,
      hotspotX: 144,
      hotspotY: 92,
      baseTempC: 21.4,
      baseDensityWsqft: 6.1,
      linkedRegister: 'MOD-MUC-3012',
      zoneType: 'lab',
    },
    {
      id: 'muc-z2',
      label: 'Free-Cooling Plate Plant',
      sublabel: 'CHW-MUC-01/02',
      x: 284,
      y: 24,
      w: 170,
      h: 135,
      hotspotX: 368,
      hotspotY: 92,
      baseTempC: 19.6,
      baseDensityWsqft: 4.9,
      linkedRegister: 'BAC-MUC-1402',
      zoneType: 'chiller',
    },
    {
      id: 'muc-z3',
      label: 'Lab 02 · Acoustics Chamber',
      sublabel: 'AHU-05 · 112,000 sq ft',
      x: 474,
      y: 24,
      w: 182,
      h: 232,
      hotspotX: 565,
      hotspotY: 138,
      baseTempC: 20.8,
      baseDensityWsqft: 4.4,
      zoneType: 'ahu',
    },
    {
      id: 'muc-z4',
      label: 'Tower Basin & Heat Recovery',
      sublabel: 'MOD-MUC-7004 · 90,000 sq ft',
      x: 24,
      y: 178,
      w: 430,
      h: 78,
      hotspotX: 238,
      hotspotY: 216,
      baseTempC: 18.9,
      baseDensityWsqft: 3.6,
      linkedRegister: 'MOD-MUC-7004',
      zoneType: 'office',
    },
  ],
  austin: [
    {
      id: 'aus-z1',
      label: 'Fab East · Silicon Fabrication Bay',
      sublabel: 'AHU-01 · 185,000 sq ft',
      x: 24,
      y: 24,
      w: 256,
      h: 132,
      hotspotX: 152,
      hotspotY: 90,
      baseTempC: 25.4,
      baseDensityWsqft: 9.2,
      linkedRegister: 'MOD-AUS-4108',
      zoneType: 'lab',
    },
    {
      id: 'aus-z2',
      label: 'Central Utility High-Lift Plant',
      sublabel: 'CHW-AUS-01/02 · Peak Load',
      x: 300,
      y: 24,
      w: 172,
      h: 132,
      hotspotX: 386,
      hotspotY: 90,
      baseTempC: 27.1,
      baseDensityWsqft: 10.6,
      linkedRegister: 'MOD-AUS-4108',
      zoneType: 'chiller',
    },
    {
      id: 'aus-z3',
      label: 'Main Collaboration Concourse',
      sublabel: 'AHU-03 · 130,000 sq ft',
      x: 492,
      y: 24,
      w: 164,
      h: 232,
      hotspotX: 574,
      hotspotY: 135,
      baseTempC: 24.1,
      baseDensityWsqft: 6.8,
      linkedRegister: 'BAC-AUS-1903',
      zoneType: 'ahu',
    },
    {
      id: 'aus-z4',
      label: 'Zone 2 Atrium & Switchgear',
      sublabel: 'BAC-AUS-5201 · 95,000 sq ft',
      x: 24,
      y: 174,
      w: 448,
      h: 82,
      hotspotX: 248,
      hotspotY: 215,
      baseTempC: 22.8,
      baseDensityWsqft: 5.2,
      linkedRegister: 'BAC-AUS-5201',
      zoneType: 'office',
    },
  ],
  tokyo: [
    {
      id: 'tyo-z1',
      label: 'Tower 2 · Robotics Prototyping Bay',
      sublabel: 'MOD-TYO-8841 · Pneumatic Header',
      x: 24,
      y: 24,
      w: 270,
      h: 138,
      hotspotX: 158,
      hotspotY: 93,
      baseTempC: 24.6,
      baseDensityWsqft: 7.4,
      linkedRegister: 'MOD-TYO-8841',
      zoneType: 'lab',
    },
    {
      id: 'tyo-z2',
      label: 'Inverter Chiller Deck',
      sublabel: 'CHW-TYO-01/02',
      x: 314,
      y: 24,
      w: 162,
      h: 138,
      hotspotX: 395,
      hotspotY: 93,
      baseTempC: 21.2,
      baseDensityWsqft: 5.1,
      zoneType: 'chiller',
    },
    {
      id: 'tyo-z3',
      label: 'Floor 4 · Engineering & Plug Bus',
      sublabel: 'MOD-TYO-4002 · 115,000 sq ft',
      x: 496,
      y: 24,
      w: 160,
      h: 232,
      hotspotX: 576,
      hotspotY: 136,
      baseTempC: 20.5,
      baseDensityWsqft: 4.3,
      linkedRegister: 'MOD-TYO-4002',
      zoneType: 'office',
    },
    {
      id: 'tyo-z4',
      label: 'Robotics Corridor & Air Distribution',
      sublabel: 'AHU-01 · 82,000 sq ft',
      x: 24,
      y: 180,
      w: 452,
      h: 76,
      hotspotX: 250,
      hotspotY: 218,
      baseTempC: 21.6,
      baseDensityWsqft: 4.8,
      linkedRegister: 'MOD-TYO-4002',
      zoneType: 'ahu',
    },
  ],
};

interface ComputedZoneMetrics {
  zone: FloorZoneBlueprint;
  sensor?: SensorPoint;
  intensity: number; // 0..1 normalized severity
  thermalC: number;
  powerDensityWsqft: number;
  anomalyScore: number;
  severityLabel: 'Nominal' | 'Elevated' | 'Hotspot';
}

function computeZoneMetrics(
  zone: FloorZoneBlueprint,
  site: CampusSite,
  sensors: SensorPoint[],
  mode: OverlayMode
): ComputedZoneMetrics {
  const sensor = sensors.find((s) => s.register === zone.linkedRegister);
  const siteLoadRatio = site.livePowerKw / (site.basePowerKw || 1);
  const ductFactor = (site.setpoints.staticDuctPressurePa - 360) / 140;
  const chwFactor = (6.8 - site.setpoints.chilledWaterTempC) * 0.08;
  const throttleRelief = site.setpoints.peakThrottleActive ? -0.06 : 0;

  let sensorAnomaly = 0;
  if (sensor) {
    if (sensor.state === 'Fault Detected') sensorAnomaly = 0.88;
    else if (sensor.state === 'Load Throttling') sensorAnomaly = 0.62;
    else if (sensor.deltaPct > 8) sensorAnomaly = 0.35;
    else sensorAnomaly = Math.max(0.08, Math.abs(sensor.deltaPct) / 45);
  }

  const thermalC = Number(
    (
      zone.baseTempC +
      (site.outsideTempC - 18) * 0.14 +
      chwFactor * 3.5 +
      (sensor?.state === 'Fault Detected' ? 2.4 : 0)
    ).toFixed(1)
  );

  const powerDensityWsqft = Number(
    (zone.baseDensityWsqft * siteLoadRatio * (1 + ductFactor * 0.15 + throttleRelief)).toFixed(1)
  );

  const thermalNorm = Math.min(1, Math.max(0.08, (thermalC - 18.5) / 10));
  const anomalyNorm = Math.min(
    1,
    Math.max(0.08, sensorAnomaly * 0.72 + Math.max(0, siteLoadRatio - 0.85) * 1.1)
  );

  const intensity =
    mode === 'thermal'
      ? thermalNorm
      : mode === 'anomaly'
      ? anomalyNorm
      : Number((thermalNorm * 0.48 + anomalyNorm * 0.52).toFixed(2));

  const anomalyScore = Math.round(intensity * 100);
  const severityLabel =
    intensity >= 0.68 ? 'Hotspot' : intensity >= 0.42 ? 'Elevated' : 'Nominal';

  return {
    zone,
    sensor,
    intensity,
    thermalC,
    powerDensityWsqft,
    anomalyScore,
    severityLabel,
  };
}

function getHeatColors(intensity: number) {
  if (intensity >= 0.68) {
    return {
      core: '#E11D48',
      mid: '#F59E0B',
      badgeBg: 'bg-[#FFF1F2]',
      badgeText: 'text-[#9F1239]',
      stroke: '#E11D48',
    };
  }
  if (intensity >= 0.42) {
    return {
      core: '#F59E0B',
      mid: '#FBBF24',
      badgeBg: 'bg-[#FFFBEB]',
      badgeText: 'text-[#92400E]',
      stroke: '#D97706',
    };
  }
  return {
    core: '#0D9488',
    mid: '#10B981',
    badgeBg: 'bg-[#ECFDF5]',
    badgeText: 'text-[#065F46]',
    stroke: '#0D9488',
  };
}

export function FacilityFloorplanHeatmap() {
  const {
    sites,
    sensors,
    activeSiteId,
    setSelectedSensorId,
    askFacilityAnalyst,
  } = useFacilitySimulation();

  const [focusedCampusId, setFocusedCampusId] = useState<Exclude<SiteId, 'all'>>('austin');
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('combined');
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [selectedZoneId, setSelectedZoneId] = useState<string>('aus-z2');

  useEffect(() => {
    if (activeSiteId !== 'all') {
      setFocusedCampusId(activeSiteId);
      const firstZone = CAMPUS_FLOORPLANS[activeSiteId]?.[0];
      if (firstZone) setSelectedZoneId(firstZone.id);
    }
  }, [activeSiteId]);

  const campusSite = sites.find((s) => s.id === focusedCampusId) || sites[0];
  const blueprints = CAMPUS_FLOORPLANS[campusSite.id];

  const zoneMetrics = useMemo(() => {
    return blueprints.map((zone) => computeZoneMetrics(zone, campusSite, sensors, overlayMode));
  }, [blueprints, campusSite, overlayMode, sensors]);

  const selectedMetrics =
    zoneMetrics.find((m) => m.zone.id === selectedZoneId) || zoneMetrics[0];

  const hotspotCount = zoneMetrics.filter((m) => m.severityLabel === 'Hotspot').length;
  const elevatedCount = zoneMetrics.filter((m) => m.severityLabel === 'Elevated').length;

  return (
    <section className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Spatial Floor-Plan Heat Map & Anomaly Density
            </h2>
            <span className="font-mono text-[11px] text-[#64748B]">
              {campusSite.shortCode} · {hotspotCount} hotspot{hotspotCount === 1 ? '' : 's'} ·{' '}
              {elevatedCount} elevated
            </span>
          </div>
          <p className="text-[12px] text-[#64748B]">
            Real-time thermal and energy anomaly contours projected across campus architectural zones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Campus Plan Selector */}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9]">
            {sites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setFocusedCampusId(s.id);
                  const first = CAMPUS_FLOORPLANS[s.id]?.[0];
                  if (first) setSelectedZoneId(first.id);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  campusSite.id === s.id
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {s.shortCode}
              </button>
            ))}
          </div>

          {/* Overlay Mode Selector */}
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9]">
            {(
              [
                { id: 'combined', label: 'Combined', icon: Layers },
                { id: 'thermal', label: 'Thermal', icon: Thermometer },
                { id: 'anomaly', label: 'Anomaly', icon: Flame },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOverlayMode(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                    overlayMode === tab.id
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[11px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {showHeatmap ? <Eye className="w-3.5 h-3.5 text-[#2563EB]" /> : <EyeOff className="w-3.5 h-3.5 text-[#64748B]" />}
            <span>{showHeatmap ? 'Heatmap On' : 'CAD Only'}</span>
          </button>
        </div>
      </div>

      {/* 12-Col Layout: Floor Plan Canvas (8 cols) + Selected Zone Inspector (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex flex-col justify-between">
          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 680 280"
              className="w-full min-w-[540px] h-[270px] select-none"
              role="img"
              aria-label={`${campusSite.name} architectural floor plan with thermal and energy anomaly heatmap`}
            >
              <defs>
                <pattern
                  id="cadGrid"
                  width="20"
                  height="20"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 20 0 L 0 0 0 20"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="0.7"
                  />
                </pattern>

                {zoneMetrics.map((m) => {
                  const colors = getHeatColors(m.intensity);
                  const coreOpacity = (0.35 + m.intensity * 0.42).toFixed(2);
                  const midOpacity = (0.14 + m.intensity * 0.24).toFixed(2);
                  return (
                    <radialGradient
                      key={`grad-${m.zone.id}`}
                      id={`heat-${m.zone.id}`}
                      cx="50%"
                      cy="50%"
                      r="50%"
                    >
                      <stop offset="0%" stopColor={colors.core} stopOpacity={coreOpacity} />
                      <stop offset="52%" stopColor={colors.mid} stopOpacity={midOpacity} />
                      <stop offset="100%" stopColor={colors.mid} stopOpacity="0" />
                    </radialGradient>
                  );
                })}
              </defs>

              {/* Architectural CAD Grid Background */}
              <rect x="0" y="0" width="680" height="280" rx="8" fill="#FFFFFF" />
              <rect x="0" y="0" width="680" height="280" rx="8" fill="url(#cadGrid)" />

              {/* Outer Campus Envelope Wall */}
              <rect
                x="14"
                y="14"
                width="652"
                height="252"
                rx="6"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.5"
              />

              {/* Architectural Rooms & Zone Partitions */}
              {zoneMetrics.map((m) => {
                const isSelected = selectedMetrics.zone.id === m.zone.id;
                const colors = getHeatColors(m.intensity);
                const radius = 58 + m.intensity * 54;

                return (
                  <g
                    key={m.zone.id}
                    onClick={() => setSelectedZoneId(m.zone.id)}
                    className="cursor-pointer"
                  >
                    <clipPath id={`clip-${m.zone.id}`}>
                      <rect
                        x={m.zone.x}
                        y={m.zone.y}
                        width={m.zone.w}
                        height={m.zone.h}
                        rx="6"
                      />
                    </clipPath>

                    {/* Base Room Fill */}
                    <rect
                      x={m.zone.x}
                      y={m.zone.y}
                      width={m.zone.w}
                      height={m.zone.h}
                      rx="6"
                      fill="#F8FAFC"
                      fillOpacity="0.65"
                      stroke={isSelected ? '#2563EB' : '#CBD5E1'}
                      strokeWidth={isSelected ? '2' : '1.2'}
                    />

                    {/* Heat-map Radial Plume Clipped to Architectural Zone */}
                    {showHeatmap && (
                      <g clipPath={`url(#clip-${m.zone.id})`}>
                        <circle
                          cx={m.zone.hotspotX}
                          cy={m.zone.hotspotY}
                          r={radius}
                          fill={`url(#heat-${m.zone.id})`}
                        />
                        <circle
                          cx={m.zone.hotspotX + 34}
                          cy={m.zone.hotspotY - 16}
                          r={radius * 0.58}
                          fill={`url(#heat-${m.zone.id})`}
                        />
                      </g>
                    )}

                    {/* Room Title & Sublabel */}
                    <text
                      x={m.zone.x + 12}
                      y={m.zone.y + 20}
                      className="fill-[#0F172A] font-display text-[11px] font-semibold"
                    >
                      {m.zone.label}
                    </text>
                    <text
                      x={m.zone.x + 12}
                      y={m.zone.y + 34}
                      className="fill-[#64748B] font-mono text-[9.5px]"
                    >
                      {m.zone.sublabel}
                    </text>

                    {/* Sensor Hotspot Anchor Pin + Live Readout */}
                    <circle
                      cx={m.zone.hotspotX}
                      cy={m.zone.hotspotY + 12}
                      r="5"
                      fill={colors.core}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={m.zone.x + 12}
                      y={m.zone.y + m.zone.h - 28}
                      width="136"
                      height="20"
                      rx="4"
                      fill="#FFFFFF"
                      fillOpacity="0.92"
                      stroke="#E2E8F0"
                    />
                    <text
                      x={m.zone.x + 18}
                      y={m.zone.y + m.zone.h - 14}
                      className="fill-[#0F172A] font-mono text-[10px] font-medium"
                    >
                      {m.thermalC}°C · {m.powerDensityWsqft} W/ft²
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Calibrated Heat-Map Legend */}
          <div className="mt-2.5 pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#64748B]">
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-[#0F172A]">Intensity Scale:</span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
                <span>Nominal (&lt;42)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                <span>Elevated (42–67)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
                <span>Anomaly Hotspot (68+)</span>
              </span>
            </div>
            <span className="font-mono text-[11px]">Click any floor zone to inspect register</span>
          </div>
        </div>

        {/* Zone Telemetry Inspector Panel */}
        <div className="xl:col-span-4 rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] text-[#64748B]">
                  {campusSite.name} · {selectedMetrics.zone.sublabel}
                </div>
                <h3 className="mt-0.5 font-display text-[15px] font-semibold text-[#0F172A]">
                  {selectedMetrics.zone.label}
                </h3>
              </div>
              <span
                className={`h-[22px] px-2 rounded-full inline-flex items-center font-mono text-[11px] font-medium shrink-0 ${
                  getHeatColors(selectedMetrics.intensity).badgeBg
                } ${getHeatColors(selectedMetrics.intensity).badgeText}`}
              >
                {selectedMetrics.severityLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[10px] text-[#64748B]">Zone Temp</div>
                <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">
                  {selectedMetrics.thermalC}°C
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[10px] text-[#64748B]">Load Density</div>
                <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#2563EB] tabular-nums">
                  {selectedMetrics.powerDensityWsqft}
                  <span className="text-[10px] font-normal text-[#64748B] ml-0.5">W/ft²</span>
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                <div className="text-[10px] text-[#64748B]">Density Index</div>
                <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">
                  {selectedMetrics.anomalyScore}/100
                </div>
              </div>
            </div>

            {selectedMetrics.sensor ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-medium text-[#434655]">
                    {selectedMetrics.sensor.register}
                  </span>
                  <span className="font-mono text-[#64748B] tabular-nums">
                    {selectedMetrics.sensor.value.toFixed(1)} {selectedMetrics.sensor.unit} (
                    {selectedMetrics.sensor.deltaPct > 0
                      ? `+${selectedMetrics.sensor.deltaPct}%`
                      : `${selectedMetrics.sensor.deltaPct}%`}
                    )
                  </span>
                </div>
                <div className="text-[12px] font-medium text-[#0F172A]">
                  {selectedMetrics.sensor.name}
                </div>
                {selectedMetrics.sensor.diagnosticNote && (
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    {selectedMetrics.sensor.diagnosticNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px] text-[#64748B]">
                Zone operating within scheduled ASHRAE comfort envelope ({campusSite.setpoints.chilledWaterTempC}°C CHW · {campusSite.setpoints.staticDuctPressurePa} Pa).
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row xl:flex-col gap-2 pt-2 border-t border-[#E2E8F0]">
            {selectedMetrics.sensor && (
              <button
                type="button"
                onClick={() => setSelectedSensorId(selectedMetrics.sensor!.id)}
                className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] transition-colors"
              >
                Open Register Diagnostics ({selectedMetrics.sensor.register})
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void askFacilityAnalyst(
                  `Diagnose the ${selectedMetrics.severityLabel.toLowerCase()} hotspot in ${selectedMetrics.zone.label} at ${campusSite.name} (${selectedMetrics.thermalC}°C, ${selectedMetrics.powerDensityWsqft} W/sq ft) and give cooling/current reduction suggestions.`,
                  true
                )
              }
              className="w-full h-9 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Diagnose Zone with LangGraph AI</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
