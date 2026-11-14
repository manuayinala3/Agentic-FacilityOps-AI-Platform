import {
  AlertTriangle,
  BarChart3,
  Bot,
  Database,
  Gauge,
  LineChart,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  TELEMETRY_HOURS,
  TelemetryMetric,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';

const METRIC_TABS: { id: TelemetryMetric; label: string }[] = [
  { id: 'electricity', label: 'Electricity (kWh)' },
  { id: 'forecast', label: 'Expected Use' },
  { id: 'carbon', label: 'Carbon (CO₂)' },
];

export function RowTwoTelemetry() {
  const {
    themeMode,
    activeBuildingId,
    activeBuildingMeta,
    activeZone,
    activeHorizon,
    secondsSinceUpdate,
    liveElectricityKwh,
    livePeakKw,
    telemetryMetric,
    setTelemetryMetric,
    scrubberIndex,
    setScrubberIndex,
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
    remediateAnomaly,
    openZoneDrillDown,
    askFacilityAnalyst,
  } = useEnergyDashboard();

  const [chartVisualMode, setChartVisualMode] = useState<'curve' | 'stacked'>('curve');

  const isCarbon = telemetryMetric === 'carbon';
  const actualSeries = isCarbon ? carbonActual : actualElectricity;
  const forecastSeries = isCarbon ? carbonForecast : forecastElectricity;
  const prevWeekSeries = isCarbon ? prevWeekCarbon : prevWeekElectricity;

  const unit = isCarbon ? 'kg CO₂/h' : 'kW';
  const dynamicMax = Math.max(...actualSeries, ...forecastSeries, ...prevWeekSeries, 100);
  const maxVal = isCarbon
    ? Math.max(200, Math.ceil(dynamicMax / 50) * 50)
    : Math.max(400, Math.ceil((dynamicMax + 30) / 100) * 100);
  const minVal = 0;

  const currentVal = actualSeries[scrubberIndex] ?? actualSeries[0] ?? 0;
  const expectedVal = forecastSeries[scrubberIndex] ?? forecastSeries[0] ?? 0;
  const prevWeekVal = prevWeekSeries[scrubberIndex] ?? prevWeekSeries[0] ?? 0;
  const wowDelta = currentVal - prevWeekVal;
  const wowDeltaPct = prevWeekVal > 0 ? Math.round((wowDelta / prevWeekVal) * 1000) / 10 : 0;

  const avgVal = Math.round(
    actualSeries.reduce((sum, v) => sum + v, 0) / Math.max(1, actualSeries.length)
  );
  const prevWeekAvgVal = Math.round(
    prevWeekSeries.reduce((sum, v) => sum + v, 0) / Math.max(1, prevWeekSeries.length)
  );
  const avgWowPct =
    prevWeekAvgVal > 0
      ? Math.round(((avgVal - prevWeekAvgVal) / prevWeekAvgVal) * 1000) / 10
      : 0;
  const nightBaseline = Math.min(...actualSeries.slice(0, 3));

  const selectedDbPoint = realTelemetryPoints[scrubberIndex];
  const selectedHvacKw = hvacSeries[scrubberIndex] ?? 0;
  const selectedLightingKw = lightingSeries[scrubberIndex] ?? 0;
  const selectedEquipKw = equipmentSeries[scrubberIndex] ?? 0;
  const selectedOtherKw = otherSeries[scrubberIndex] ?? 0;
  const selectedHourCostInr = Math.round((actualElectricity[scrubberIndex] ?? 0) * 8.5);

  // SVG Chart Geometry
  const svgW = 680;
  const svgH = 250;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (idx: number) => padL + (idx / (TELEMETRY_HOURS.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - ((val - minVal) / (maxVal - minVal)) * plotH;

  const actualPoints = actualSeries.map((v, idx) => ({
    x: getX(idx),
    y: getY(v),
    v,
    idx,
  }));
  const forecastPoints = forecastSeries.map((v, idx) => ({
    x: getX(idx),
    y: getY(v),
    v,
    idx,
  }));
  const prevWeekPoints = prevWeekSeries.map((v, idx) => ({
    x: getX(idx),
    y: getY(v),
    v,
    idx,
  }));

  const buildPolyline = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const actualPath = buildPolyline(actualPoints);
  const forecastPath = buildPolyline(forecastPoints);
  const prevWeekPath = buildPolyline(prevWeekPoints);
  const areaPath = `${actualPath} L ${actualPoints[actualPoints.length - 1].x.toFixed(1)} ${(
    padT + plotH
  ).toFixed(1)} L ${actualPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const stepTick = Math.round(maxVal / 4);
  const yTicks = [0, stepTick, stepTick * 2, stepTick * 3, maxVal];

  const activePoint = actualPoints[scrubberIndex] || actualPoints[0];
  const activePrevWeekPoint = prevWeekPoints[scrubberIndex] || prevWeekPoints[0];
  const spikePoint = actualPoints[8] || actualPoints[0];
  const isBldgA = activeBuildingId === 'FAC-001';
  const showFloatingTooltip =
    isBldgA && scrubberIndex === 8 && !anomalyResolved && !tooltipHidden;

  // Dynamic building-specific Energy Distribution from real SQLite telemetry
  const totalPointKw = Math.max(
    1,
    selectedHvacKw + selectedLightingKw + selectedEquipKw + selectedOtherKw
  );
  const hvacPct =
    realTelemetryPoints.length > 0
      ? Math.round((selectedHvacKw / totalPointKw) * 100)
      : isBldgA && anomalyResolved
      ? Math.max(38, activeBuildingMeta.hvacPct - 3)
      : activeBuildingMeta.hvacPct;
  const lightingPct =
    realTelemetryPoints.length > 0
      ? Math.round((selectedLightingKw / totalPointKw) * 100)
      : activeBuildingMeta.lightingPct;
  const equipPct =
    realTelemetryPoints.length > 0
      ? Math.round((selectedEquipKw / totalPointKw) * 100)
      : activeBuildingMeta.equipPct;
  const otherPct = Math.max(0, 100 - hvacPct - lightingPct - equipPct);

  const horizonScale =
    activeHorizon === 'Now' || activeHorizon === '24 Hours'
      ? 1
      : activeHorizon === '7 Days'
      ? 6.8
      : 28.4;

  const totalDistKwh = Math.round(liveElectricityKwh * horizonScale);
  const hvacKwh = Math.round(totalDistKwh * (hvacPct / 100));
  const lightingKwh = Math.round(totalDistKwh * (lightingPct / 100));
  const equipKwh = Math.round(totalDistKwh * (equipPct / 100));
  const otherKwh = Math.max(0, totalDistKwh - hvacKwh - lightingKwh - equipKwh);

  const freshnessLabel =
    secondsSinceUpdate === 0 ? 'Updated just now' : `Updated ${secondsSinceUpdate}s ago`;

  // Donut SVG ring segments (circumference = 2 * pi * 36 = 226.2)
  const donutCirc = 226.2;
  const hvacArc = (hvacPct / 100) * donutCirc;
  const lightArc = (lightingPct / 100) * donutCirc;
  const equipArc = (equipPct / 100) * donutCirc;
  const otherArc = Math.max(0, donutCirc - hvacArc - lightArc - equipArc);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Energy Telemetry Stream Chart Container (7 Cols) */}
      <div
        id="energy-telemetry-stream-card"
        className="lg:col-span-7 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors"
      >
        <div>
          {/* Header & Metric Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                  Energy Telemetry Stream — {activeBuildingMeta.shortName}
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                  <Database className="w-3 h-3" />
                  SQLite Live ({totalDbRecords.toLocaleString()} rows)
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real database telemetry for {activeBuildingMeta.shortName} ({activeZone}) compared to
                14-day historical baseline
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Visual Representation Mode Toggle: Line Curve vs Stacked Subsystem Bars */}
              <div
                className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-1 rounded-lg border border-slate-200/70 dark:border-nocBorder"
                role="group"
                aria-label="Chart Representation Type"
              >
                <button
                  type="button"
                  onClick={() => setChartVisualMode('curve')}
                  className={
                    chartVisualMode === 'curve'
                      ? 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs cursor-pointer'
                      : 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white cursor-pointer'
                  }
                >
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Demand Curve</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartVisualMode('stacked')}
                  className={
                    chartVisualMode === 'stacked'
                      ? 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs cursor-pointer'
                      : 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white cursor-pointer'
                  }
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>System Stack</span>
                </button>
              </div>

              <button
                type="button"
                onClick={toggleTrendAnalysis}
                aria-pressed={trendAnalysisEnabled}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  trendAnalysisEnabled
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 shadow-xs'
                    : 'bg-white dark:bg-nocCardElevated border-slate-200/80 dark:border-nocBorder text-slate-600 dark:text-slate-300 hover:border-amber-300 dark:hover:border-amber-700'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                <span>Trend Analysis</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-mono uppercase ${
                    trendAnalysisEnabled
                      ? 'bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {trendAnalysisEnabled ? 'ON (-7d)' : 'OFF'}
                </span>
              </button>

              <div className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-1 rounded-lg border border-slate-200/70 dark:border-nocBorder shrink-0 overflow-x-auto">
                {METRIC_TABS.map((tab) => {
                  const isActive = telemetryMetric === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTelemetryMetric(tab.id)}
                      className={
                        isActive
                          ? 'px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs whitespace-nowrap transition-all cursor-pointer'
                          : 'px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white whitespace-nowrap transition-all cursor-pointer'
                      }
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Stat Tiles (Driven by Real SQLite Stream Data) */}
          <div className="grid grid-cols-3 gap-3 mb-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2.5">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
                  <span>Using Right Now</span>
                </span>
                <span className="font-mono text-[9px] text-slate-400">
                  {TELEMETRY_HOURS[scrubberIndex]}
                </span>
              </div>
              <div className="font-mono font-bold text-base text-slateDark dark:text-white tabular-nums mt-0.5 flex items-baseline justify-between gap-1">
                <span>
                  {currentVal} {unit}
                </span>
                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  Exp: {expectedVal} {unit}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2.5">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Daily Average</span>
                <span className="font-mono text-[9px] text-emerald-600 dark:text-emerald-400">
                  ₹{selectedHourCostInr.toLocaleString('en-IN')}/hr
                </span>
              </div>
              <div className="font-mono font-bold text-base text-slateDark dark:text-white tabular-nums mt-0.5">
                {avgVal} {unit}
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2.5">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {trendAnalysisEnabled ? 'Same Hour Last Week' : 'Nighttime Low'}
              </div>
              {trendAnalysisEnabled ? (
                <div className="font-mono font-bold text-base text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>
                    {prevWeekVal} {unit}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                      wowDelta <= 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-50 dark:bg-rose-950/60 text-roseRed dark:text-rose-400'
                    }`}
                  >
                    {wowDelta > 0 ? `+${wowDeltaPct}%` : `${wowDeltaPct}%`} vs last wk
                  </span>
                </div>
              ) : (
                <div className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {nightBaseline} {unit}
                </div>
              )}
            </div>
          </div>

          {/* Live SQLite Point Breakdown Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-3 rounded-xl bg-slate-50/90 dark:bg-nocCardElevated/60 border border-slate-200/70 dark:border-nocBorder text-[11px] font-mono">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span className="font-bold text-royalBlue dark:text-blue-400">
                {selectedDbPoint?.energy_id || `ENG-${activeBuildingId.replace('FAC-', '')}`}
              </span>
              <span>·</span>
              <span>{TELEMETRY_HOURS[scrubberIndex]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[10px] tabular-nums">
              <span className="text-royalBlue dark:text-blue-400 font-semibold">
                HVAC: {selectedHvacKw} kW
              </span>
              <span className="text-tealAccent dark:text-teal-400 font-semibold">
                Lights: {selectedLightingKw} kW
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                Equip: {selectedEquipKw} kW
              </span>
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                Other: {selectedOtherKw} kW
              </span>
            </div>
          </div>
        </div>

        {/* SVG Chart Container with Real Database Values */}
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-60 sm:h-64 overflow-visible select-none"
            role="img"
            aria-label="Real-Time SQLite Energy Telemetry Chart"
          >
            <defs>
              <linearGradient id="demandAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isCarbon ? '#7C3AED' : '#2563EB'}
                  stopOpacity={themeMode === 'dark' ? '0.32' : '0.22'}
                />
                <stop
                  offset="100%"
                  stopColor={isCarbon ? '#7C3AED' : '#2563EB'}
                  stopOpacity="0.0"
                />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y-Axis Labels */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke={themeMode === 'dark' ? '#1E293B' : '#E2E8F0'}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* X-Axis Labels */}
            {TELEMETRY_HOURS.map((lbl, idx) => {
              if (idx % 2 !== 0 && idx !== 8 && idx !== TELEMETRY_HOURS.length - 1) return null;
              const x = getX(idx);
              const shortLbl = idx === 8 ? '2:30 PM' : lbl.replace(' (High)', '');
              return (
                <text
                  key={`${lbl}-${idx}`}
                  x={x}
                  y={svgH - 6}
                  textAnchor="middle"
                  className={`text-[9.5px] font-mono ${
                    idx === scrubberIndex
                      ? 'fill-royalBlue dark:fill-blue-400 font-bold'
                      : 'fill-slate-400 dark:fill-slate-500'
                  }`}
                >
                  {shortLbl}
                </text>
              );
            })}

            {chartVisualMode === 'stacked' && !isCarbon ? (
              /* Real SQLite Subsystem Stacked Bar Representation */
              <g>
                {actualPoints.map((pt, idx) => {
                  const barW = 24;
                  const bx = pt.x - barW / 2;
                  const hKw = hvacSeries[idx] ?? 0;
                  const lKw = lightingSeries[idx] ?? 0;
                  const eKw = equipmentSeries[idx] ?? 0;
                  const oKw = otherSeries[idx] ?? 0;

                  const baseLineY = padT + plotH;
                  const hH = (hKw / maxVal) * plotH;
                  const lH = (lKw / maxVal) * plotH;
                  const eH = (eKw / maxVal) * plotH;
                  const oH = (oKw / maxVal) * plotH;

                  const yHvac = baseLineY - hH;
                  const yLight = yHvac - lH;
                  const yEquip = yLight - eH;
                  const yOther = yEquip - oH;

                  const isSelected = idx === scrubberIndex;

                  return (
                    <g
                      key={`stack-${idx}`}
                      onClick={() => setScrubberIndex(idx)}
                      className="cursor-pointer"
                      opacity={isSelected ? 1 : 0.82}
                    >
                      <rect
                        x={bx}
                        y={yHvac}
                        width={barW}
                        height={Math.max(1, hH)}
                        fill="#2563EB"
                        rx="1.5"
                      />
                      <rect
                        x={bx}
                        y={yLight}
                        width={barW}
                        height={Math.max(1, lH)}
                        fill="#0D9488"
                        rx="1.5"
                      />
                      <rect
                        x={bx}
                        y={yEquip}
                        width={barW}
                        height={Math.max(1, eH)}
                        fill="#F59E0B"
                        rx="1.5"
                      />
                      <rect
                        x={bx}
                        y={yOther}
                        width={barW}
                        height={Math.max(1, oH)}
                        fill="#64748B"
                        rx="1.5"
                      />
                      {isSelected && (
                        <rect
                          x={bx - 2}
                          y={yOther - 2}
                          width={barW + 4}
                          height={baseLineY - yOther + 4}
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="1.5"
                          rx="3"
                        />
                      )}
                      <text
                        x={pt.x}
                        y={yOther - 5}
                        textAnchor="middle"
                        className="fill-slate-600 dark:fill-slate-300 text-[8.5px] font-mono font-bold"
                      >
                        {pt.v}
                      </text>
                    </g>
                  );
                })}
                {/* Expected Baseline Overlay Line */}
                <path
                  d={forecastPath}
                  fill="none"
                  stroke={themeMode === 'dark' ? '#CBD5E1' : '#334155'}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              </g>
            ) : (
              /* Real SQLite Demand Curve + Expected Baseline + Data Value Callouts */
              <g>
                {/* Area Fill */}
                <path d={areaPath} fill="url(#demandAreaGrad)" />

                {/* Forecast Dashed Curve */}
                <path
                  d={forecastPath}
                  fill="none"
                  stroke={themeMode === 'dark' ? '#94A3B8' : '#64748B'}
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />

                {/* Trend Analysis Overlay: Previous Week (Same Time Period) */}
                {trendAnalysisEnabled && (
                  <g>
                    <path
                      d={prevWeekPath}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2.25"
                      strokeDasharray="6 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1={activePoint.x}
                      x2={activePrevWeekPoint.x}
                      y1={activePoint.y}
                      y2={activePrevWeekPoint.y}
                      stroke="#F59E0B"
                      strokeWidth="1.5"
                      strokeDasharray="2 2"
                    />
                    {prevWeekPoints.map((pt) => (
                      <circle
                        key={`pw-${pt.idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={pt.idx === scrubberIndex ? 4.5 : 2.5}
                        fill={
                          pt.idx === scrubberIndex
                            ? '#F59E0B'
                            : themeMode === 'dark'
                            ? '#111827'
                            : '#FFFFFF'
                        }
                        stroke="#F59E0B"
                        strokeWidth="1.75"
                      />
                    ))}
                  </g>
                )}

                {/* Actual Metered Curve */}
                <path
                  d={actualPath}
                  fill="none"
                  stroke={isCarbon ? '#7C3AED' : '#2563EB'}
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Vertical Cursor Line for Active Scrubbed Timestamp */}
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={padT}
                  y2={padT + plotH}
                  stroke={themeMode === 'dark' ? '#60A5FA' : '#2563EB'}
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />

                {/* Clickable Real Data Nodes with Value Labels */}
                {actualPoints.map((pt) => {
                  const isSpike = isBldgA && pt.idx === 8 && !anomalyResolved;
                  const isSelected = pt.idx === scrubberIndex;
                  const showValueLabel = isSelected || isSpike || pt.idx % 3 === 0;
                  return (
                    <g
                      key={pt.idx}
                      onClick={() => setScrubberIndex(pt.idx)}
                      className="cursor-pointer"
                    >
                      <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                      {isSpike && (
                        <circle
                          cx={spikePoint.x}
                          cy={spikePoint.y}
                          r="9"
                          fill="#E11D48"
                          opacity="0.22"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected || isSpike ? 5.2 : 3.2}
                        fill={
                          isSpike
                            ? '#E11D48'
                            : isSelected
                            ? '#2563EB'
                            : themeMode === 'dark'
                            ? '#111827'
                            : '#FFFFFF'
                        }
                        stroke={isSpike ? '#FFFFFF' : isCarbon ? '#7C3AED' : '#2563EB'}
                        strokeWidth="2"
                      />
                      {showValueLabel && (
                        <text
                          x={pt.x}
                          y={pt.y - 8}
                          textAnchor="middle"
                          className={`text-[9px] font-mono font-bold ${
                            isSpike
                              ? 'fill-roseRed dark:fill-rose-400'
                              : isSelected
                              ? 'fill-royalBlue dark:fill-blue-400'
                              : 'fill-slate-500 dark:fill-slate-400'
                          }`}
                        >
                          {pt.v}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            )}
          </svg>

          {/* Floating 2:30 PM Alert Callout Card (Building A) */}
          {showFloatingTooltip && (
            <div className="mt-2 sm:mt-0 sm:absolute sm:top-2 sm:right-3 w-full sm:w-64 rounded-xl border border-rose-200 dark:border-rose-800 bg-white/95 dark:bg-nocCardElevated/95 backdrop-blur-md shadow-tooltip p-3 z-10">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-roseRed dark:text-rose-400">
                  <AlertTriangle className="w-3 h-3" />
                  2:30 PM HIGH POWER (+18%)
                </span>
                <span className="font-mono text-[10px] text-roseRed dark:text-rose-400">Alert</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                Building A Zone B cooling jumped to <strong>{currentVal} kW</strong> (expected{' '}
                {expectedVal} kW).
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => remediateAnomaly('Zone B Cooling')}
                  className="flex-1 bg-roseRed hover:bg-rose-700 text-white text-[10px] font-bold py-1.5 px-2 rounded-lg transition-colors cursor-pointer"
                >
                  Lower Cooling 12%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openZoneDrillDown({
                      zoneName: 'Zone B: Main Offices & Cooling',
                      kw: `${selectedHvacKw} kW`,
                      status: 'Needs Attention',
                      terminal: 'VAV-B-04',
                      temp: '24.2°C',
                      humidity: '58%',
                      airflow: '3,420 CFM',
                      valve: '88% (Stuck Open)',
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder text-[10px] font-semibold text-slateDark dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Details
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void askFacilityAnalyst(
                      'Why did Building A Zone B jump to 452 kW at 2:30 PM and how can we fix it?',
                      true
                    )
                  }
                  title="Ask AI Helper"
                  className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              {chartVisualMode === 'stacked' && !isCarbon ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-royalBlue" />
                    HVAC
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-tealAccent" />
                    Lighting
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amberAccent" />
                    Equipment
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-500" />
                    Other
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="w-3 h-0.5 rounded-full"
                      style={{
                        backgroundColor: isCarbon ? '#7C3AED' : '#2563EB',
                      }}
                    />
                    Actual Metered ({unit})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400" />
                    14-Day Baseline
                  </span>
                  {trendAnalysisEnabled && (
                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                      <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500" />
                      Last Week Same Period ({avgWowPct <= 0 ? `${avgWowPct}%` : `+${avgWowPct}%`}{' '}
                      avg)
                    </span>
                  )}
                </>
              )}
            </div>
            <span className="font-mono text-[10px]">
              Click any data point or bar to inspect real SQLite reading
            </span>
          </div>
        </div>
      </div>

      {/* Right: Where Power Is Used & Utility Meters (5 Cols) */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        {/* Power Breakdown with Interactive Donut & Rupee Cost Share */}
        <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors flex-1">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Where Power Is Used
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeBuildingMeta.shortName} · Total {totalDistKwh.toLocaleString()} kWh (
                {activeHorizon === 'Now' ? '24h rolling' : activeHorizon})
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-royalBlue dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 rounded-full">
              ₹{Math.round(totalDistKwh * 8.5).toLocaleString('en-IN')}
            </span>
          </div>

          {/* Radial Donut + Bars Layout */}
          <div className="flex flex-col sm:flex-row items-center gap-4 mb-3">
            <div className="relative w-24 h-24 shrink-0">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke={themeMode === 'dark' ? '#1E293B' : '#F1F5F9'}
                  strokeWidth="10"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="10"
                  strokeDasharray={`${hvacArc} ${donutCirc}`}
                  strokeDashoffset={0}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="10"
                  strokeDasharray={`${lightArc} ${donutCirc}`}
                  strokeDashoffset={-hvacArc}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="10"
                  strokeDasharray={`${equipArc} ${donutCirc}`}
                  strokeDashoffset={-(hvacArc + lightArc)}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="10"
                  strokeDasharray={`${otherArc} ${donutCirc}`}
                  strokeDashoffset={-(hvacArc + lightArc + equipArc)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xs font-bold text-slateDark dark:text-white tabular-nums">
                  {hvacPct}%
                </span>
                <span className="text-[9px] text-slate-400">HVAC</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {[
                {
                  label: 'Heating & Cooling (AC)',
                  pct: hvacPct,
                  kwh: `${hvacKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(hvacKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-royalBlue',
                  dot: 'bg-royalBlue',
                },
                {
                  label: 'Lights',
                  pct: lightingPct,
                  kwh: `${lightingKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(lightingKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-tealAccent',
                  dot: 'bg-tealAccent',
                },
                {
                  label: 'Computers & Wall Plugs',
                  pct: equipPct,
                  kwh: `${equipKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(equipKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-amberAccent',
                  dot: 'bg-amberAccent',
                },
                {
                  label: 'Other Equipment',
                  pct: otherPct,
                  kwh: `${otherKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(otherKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-slate-400 dark:bg-slate-500',
                  dot: 'bg-slate-400',
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-medium text-slateDark dark:text-slate-200">
                      <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                      {item.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      <strong>{item.pct}%</strong> · {item.kwh} ({item.inr})
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${item.bar} rounded-full transition-all duration-500`}
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Building Utility Meters */}
        <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display font-bold text-sm text-slateDark dark:text-white">
                Building Utility Meters
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeBuildingMeta.meterBoxName}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
              {freshnessLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Electricity Used (24h)</span>
                <Zap className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
              </div>
              <div className="mt-1 font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                {liveElectricityKwh.toLocaleString()} kWh
              </div>
              <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                ₹{Math.round(liveElectricityKwh * 8.5).toLocaleString('en-IN')} / 24h
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Peak Power Today</span>
                <Gauge className="w-3.5 h-3.5 text-tealAccent dark:text-teal-400" />
              </div>
              <div className="mt-1 font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                {livePeakKw} kW
              </div>
              <div
                className={`text-[10px] font-mono mt-0.5 ${
                  isBldgA && !anomalyResolved
                    ? 'text-amberAccent dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {isBldgA && !anomalyResolved
                  ? '2:30 PM High Alert (+18%)'
                  : 'Normal Afternoon Peak'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
