import {
  AlertTriangle,
  BarChart3,
  Bot,
  Gauge,
  LineChart,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  TELEMETRY_HOURS,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';

export function RowTwoTelemetry() {
  const {
    themeMode,
    activeBuildingId,
    activeBuildingMeta,
    activeHorizon,
    secondsSinceUpdate,
    liveElectricityKwh,
    livePeakKw,
    scrubberIndex,
    setScrubberIndex,
    actualElectricity,
    forecastElectricity,
    hvacSeries,
    lightingSeries,
    equipmentSeries,
    otherSeries,
    realTelemetryPoints,
    anomalyResolved,
    tooltipHidden,
    remediateAnomaly,
    openZoneDrillDown,
    askFacilityAnalyst,
  } = useEnergyDashboard();

  const [chartVisualMode, setChartVisualMode] = useState<'curve' | 'stacked'>('curve');

  const actualSeries = actualElectricity;
  const forecastSeries = forecastElectricity;

  const unit = 'kW';
  const dynamicMax = Math.max(...actualSeries, ...forecastSeries, 100);
  const maxVal = Math.max(400, Math.ceil((dynamicMax + 30) / 100) * 100);
  const minVal = 0;

  const currentVal = actualSeries[scrubberIndex] ?? actualSeries[0] ?? 0;
  const expectedVal = forecastSeries[scrubberIndex] ?? forecastSeries[0] ?? 0;

  const avgVal = Math.round(
    actualSeries.reduce((sum, v) => sum + v, 0) / Math.max(1, actualSeries.length)
  );
  const nightBaseline = Math.min(...actualSeries.slice(0, 3));

  const selectedDbPoint = realTelemetryPoints[scrubberIndex];
  const selectedHvacKw = hvacSeries[scrubberIndex] ?? 0;
  const selectedLightingKw = lightingSeries[scrubberIndex] ?? 0;
  const selectedEquipKw = equipmentSeries[scrubberIndex] ?? 0;
  const selectedOtherKw = otherSeries[scrubberIndex] ?? 0;
  const selectedHourCostInr = Math.round((actualElectricity[scrubberIndex] ?? 0) * 8.5);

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

  const buildPolyline = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const actualPath = buildPolyline(actualPoints);
  const forecastPath = buildPolyline(forecastPoints);
  const areaPath = `${actualPath} L ${actualPoints[actualPoints.length - 1].x.toFixed(1)} ${(
    padT + plotH
  ).toFixed(1)} L ${actualPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const stepTick = Math.round(maxVal / 4);
  const yTicks = [0, stepTick, stepTick * 2, stepTick * 3, maxVal];

  const activePoint = actualPoints[scrubberIndex] || actualPoints[0];
  const spikePoint = actualPoints[8] || actualPoints[0];
  const isBldgA = activeBuildingId === 'FAC-001';
  const showFloatingTooltip =
    isBldgA && scrubberIndex === 8 && !anomalyResolved && !tooltipHidden;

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

  const donutCirc = 226.2;
  const hvacArc = (hvacPct / 100) * donutCirc;
  const lightArc = (lightingPct / 100) * donutCirc;
  const equipArc = (equipPct / 100) * donutCirc;
  const otherArc = Math.max(0, donutCirc - hvacArc - lightArc - equipArc);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 lg:items-start gap-5">
      {/* Left: Energy Telemetry Stream Chart Container (7 Cols) */}
      <div
        id="energy-telemetry-stream-card"
        className="lg:col-span-7 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Energy Telemetry Stream — {activeBuildingMeta.shortName}
            </h2>

            <div
              className="flex items-center bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800 shrink-0"
              role="group"
              aria-label="Chart Representation Type"
            >
              <button
                type="button"
                onClick={() => setChartVisualMode('curve')}
                className={
                  chartVisualMode === 'curve'
                    ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 cursor-pointer'
                    : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer'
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
                    ? 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 cursor-pointer'
                    : 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer'
                }
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>System Stack</span>
              </button>
            </div>
          </div>

          {/* Quick Stat Tiles */}
          <div className="grid grid-cols-3 gap-3 mb-3">
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-3 py-2.5">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-between gap-1">
                <span>Using Now</span>
                <span className="font-mono text-[10px] text-neutral-400">
                  {TELEMETRY_HOURS[scrubberIndex]}
                </span>
              </div>
              <div className="font-mono font-semibold text-base text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5 flex items-baseline justify-between gap-1">
                <span>
                  {currentVal} {unit}
                </span>
                <span className="text-[10px] font-normal text-neutral-500 dark:text-neutral-400">
                  Exp: {expectedVal}
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-3 py-2.5">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
                <span>Daily Average</span>
                <span className="font-mono text-[10px] text-neutral-600 dark:text-neutral-300">
                  ₹{selectedHourCostInr.toLocaleString('en-IN')}/hr
                </span>
              </div>
              <div className="font-mono font-semibold text-base text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
                {avgVal} {unit}
              </div>
            </div>
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-3 py-2.5">
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Nighttime Low
              </div>
              <div className="font-mono font-semibold text-base text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {nightBaseline} {unit}
              </div>
            </div>
          </div>

          {/* Live Point Breakdown Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-3 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono">
            <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-300">
              <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                {selectedDbPoint?.energy_id || `ENG-${activeBuildingId.replace('FAC-', '')}`}
              </span>
              <span>·</span>
              <span>{TELEMETRY_HOURS[scrubberIndex]}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums text-neutral-700 dark:text-neutral-300">
              <span>HVAC: {selectedHvacKw} kW</span>
              <span>Lights: {selectedLightingKw} kW</span>
              <span>Equip: {selectedEquipKw} kW</span>
              <span className="text-neutral-500">Other: {selectedOtherKw} kW</span>
            </div>
          </div>
        </div>

        {/* SVG Chart Container */}
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-60 sm:h-64 overflow-visible select-none"
            role="img"
            aria-label="Real-Time Energy Telemetry Chart"
          >
            <defs>
              <linearGradient id="demandAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor="#2B4C7E"
                  stopOpacity={themeMode === 'dark' ? '0.24' : '0.14'}
                />
                <stop offset="100%" stopColor="#2B4C7E" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke={themeMode === 'dark' ? '#273040' : '#E5E7EB'}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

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
                      ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0] font-semibold'
                      : 'fill-neutral-400 dark:fill-neutral-500'
                  }`}
                >
                  {shortLbl}
                </text>
              );
            })}

            {chartVisualMode === 'stacked' ? (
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
                      opacity={isSelected ? 1 : 0.85}
                    >
                      <rect x={bx} y={yHvac} width={barW} height={Math.max(1, hH)} fill="#2B4C7E" rx="1" />
                      <rect x={bx} y={yLight} width={barW} height={Math.max(1, lH)} fill="#52719E" rx="1" />
                      <rect x={bx} y={yEquip} width={barW} height={Math.max(1, eH)} fill="#94A3B8" rx="1" />
                      <rect x={bx} y={yOther} width={barW} height={Math.max(1, oH)} fill="#CBD5E1" rx="1" />
                      {isSelected && (
                        <rect
                          x={bx - 2}
                          y={yOther - 2}
                          width={barW + 4}
                          height={baseLineY - yOther + 4}
                          fill="none"
                          stroke="#2B4C7E"
                          strokeWidth="1.5"
                          rx="2"
                        />
                      )}
                      <text
                        x={pt.x}
                        y={yOther - 5}
                        textAnchor="middle"
                        className="fill-neutral-600 dark:fill-neutral-300 text-[8.5px] font-mono font-semibold"
                      >
                        {pt.v}
                      </text>
                    </g>
                  );
                })}
                <path
                  d={forecastPath}
                  fill="none"
                  stroke={themeMode === 'dark' ? '#CBD5E1' : '#374151'}
                  strokeWidth="1.75"
                  strokeDasharray="5 4"
                />
              </g>
            ) : (
              <g>
                <path d={areaPath} fill="url(#demandAreaGrad)" />

                <path
                  d={forecastPath}
                  fill="none"
                  stroke={themeMode === 'dark' ? '#6B7280' : '#9CA3AF'}
                  strokeWidth="1.75"
                  strokeDasharray="5 5"
                />

                <path
                  d={actualPath}
                  fill="none"
                  stroke="#2B4C7E"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={padT}
                  y2={padT + plotH}
                  stroke={themeMode === 'dark' ? '#7BA6E0' : '#2B4C7E'}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />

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
                          r="8.5"
                          fill="#BE123C"
                          opacity="0.18"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected || isSpike ? 4.8 : 3}
                        fill={
                          isSpike
                            ? '#BE123C'
                            : isSelected
                            ? '#2B4C7E'
                            : themeMode === 'dark'
                            ? '#141923'
                            : '#FFFFFF'
                        }
                        stroke={isSpike ? '#FFFFFF' : '#2B4C7E'}
                        strokeWidth="1.8"
                      />
                      {showValueLabel && (
                        <text
                          x={pt.x}
                          y={pt.y - 8}
                          textAnchor="middle"
                          className={`text-[9px] font-mono font-semibold ${
                            isSpike
                              ? 'fill-rose-700 dark:fill-rose-400'
                              : isSelected
                              ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0]'
                              : 'fill-neutral-500 dark:fill-neutral-400'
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
            <div className="mt-2 sm:mt-0 sm:absolute sm:top-2 sm:right-3 w-full sm:w-64 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#1C2331] shadow-elevated p-3 z-10">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="w-3 h-3" />
                  2:30 PM HIGH POWER (+18%)
                </span>
                <span className="font-mono text-[10px] text-rose-600 dark:text-rose-400">Alert</span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-1 leading-snug">
                Building A Zone B cooling reached <strong>{currentVal} kW</strong> (expected{' '}
                {expectedVal} kW).
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => remediateAnomaly('Zone B Cooling')}
                  className="flex-1 bg-rose-700 hover:bg-rose-800 text-white text-[10px] font-medium py-1.5 px-2 rounded-md transition-colors cursor-pointer"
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
                  className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-[10px] font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer"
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
                  className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
            <div className="flex flex-wrap items-center gap-4">
              {chartVisualMode === 'stacked' ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#2B4C7E]" />
                    HVAC
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#52719E]" />
                    Lighting
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" />
                    Equipment
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" />
                    Other
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 rounded-full bg-[#2B4C7E]" />
                    Actual Metered ({unit})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-t-2 border-dashed border-neutral-400" />
                    14-Day Baseline
                  </span>
                </>
              )}
            </div>
            <span className="font-mono text-[10px]">
              Click any point or bar to inspect
            </span>
          </div>
        </div>
      </div>

      {/* Right: Where Power Is Used & Utility Meters (5 Cols) */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Where Power Is Used
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {activeBuildingMeta.shortName} · Total {totalDistKwh.toLocaleString()} kWh (
                {activeHorizon === 'Now' ? '24h rolling' : activeHorizon})
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
              ₹{Math.round(totalDistKwh * 8.5).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 mb-2">
            <div className="relative w-24 h-24 shrink-0">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke={themeMode === 'dark' ? '#1F2937' : '#F3F4F6'}
                  strokeWidth="10"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#2B4C7E"
                  strokeWidth="10"
                  strokeDasharray={`${hvacArc} ${donutCirc}`}
                  strokeDashoffset={0}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#52719E"
                  strokeWidth="10"
                  strokeDasharray={`${lightArc} ${donutCirc}`}
                  strokeDashoffset={-hvacArc}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="10"
                  strokeDasharray={`${equipArc} ${donutCirc}`}
                  strokeDashoffset={-(hvacArc + lightArc)}
                />
                <circle
                  cx="44"
                  cy="44"
                  r="36"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="10"
                  strokeDasharray={`${otherArc} ${donutCirc}`}
                  strokeDashoffset={-(hvacArc + lightArc + equipArc)}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {hvacPct}%
                </span>
                <span className="text-[9px] text-neutral-400">HVAC</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {[
                {
                  label: 'Heating & Cooling (AC)',
                  pct: hvacPct,
                  kwh: `${hvacKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(hvacKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-[#2B4C7E]',
                  dot: 'bg-[#2B4C7E]',
                },
                {
                  label: 'Lights',
                  pct: lightingPct,
                  kwh: `${lightingKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(lightingKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-[#52719E]',
                  dot: 'bg-[#52719E]',
                },
                {
                  label: 'Computers & Wall Plugs',
                  pct: equipPct,
                  kwh: `${equipKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(equipKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-slate-400',
                  dot: 'bg-slate-400',
                },
                {
                  label: 'Other Equipment',
                  pct: otherPct,
                  kwh: `${otherKwh.toLocaleString()} kWh`,
                  inr: `₹${Math.round(otherKwh * 8.5).toLocaleString('en-IN')}`,
                  bar: 'bg-slate-300 dark:bg-slate-600',
                  dot: 'bg-slate-300 dark:bg-slate-600',
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="flex items-center gap-1.5 font-medium text-neutral-800 dark:text-neutral-200">
                      <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                      {item.label}
                    </span>
                    <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                      <strong className="text-neutral-900 dark:text-neutral-100">{item.pct}%</strong> ·{' '}
                      {item.kwh} ({item.inr})
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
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
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Building Utility Meters
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {activeBuildingMeta.meterBoxName}
              </p>
            </div>
            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              {freshnessLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
              <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>Electricity Used (24h)</span>
                <Zap className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              </div>
              <div className="mt-1 font-mono font-semibold text-lg text-neutral-900 dark:text-neutral-100 tabular-nums">
                {liveElectricityKwh.toLocaleString()} kWh
              </div>
              <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                ₹{Math.round(liveElectricityKwh * 8.5).toLocaleString('en-IN')} / 24h
              </div>
            </div>

            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
              <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>Peak Power Today</span>
                <Gauge className="w-3.5 h-3.5 text-neutral-500" />
              </div>
              <div className="mt-1 font-mono font-semibold text-lg text-neutral-900 dark:text-neutral-100 tabular-nums">
                {livePeakKw} kW
              </div>
              <div
                className={`text-[11px] font-mono mt-0.5 ${
                  isBldgA && !anomalyResolved
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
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
