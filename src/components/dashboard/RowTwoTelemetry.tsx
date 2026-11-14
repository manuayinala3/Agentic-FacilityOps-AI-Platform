import {
  AlertTriangle,
  Bot,
  Gauge,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  TrendingUp,
  Zap,
} from 'lucide-react';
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
    activeHorizon,
    secondsSinceUpdate,
    liveElectricityKwh,
    livePeakKw,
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

  const isCarbon = telemetryMetric === 'carbon';
  const actualSeries = isCarbon ? carbonActual : actualElectricity;
  const forecastSeries = isCarbon ? carbonForecast : forecastElectricity;
  const prevWeekSeries = isCarbon ? prevWeekCarbon : prevWeekElectricity;

  const unit = isCarbon ? 'kg CO₂/h' : 'kW';
  const maxVal = isCarbon ? 200 : 500;
  const minVal = 0;

  const currentVal = actualSeries[scrubberIndex];
  const prevWeekVal = prevWeekSeries[scrubberIndex];
  const wowDelta = currentVal - prevWeekVal;
  const wowDeltaPct = prevWeekVal > 0 ? Math.round((wowDelta / prevWeekVal) * 1000) / 10 : 0;

  const avgVal = Math.round(
    actualSeries.reduce((sum, v) => sum + v, 0) / actualSeries.length
  );
  const prevWeekAvgVal = Math.round(
    prevWeekSeries.reduce((sum, v) => sum + v, 0) / prevWeekSeries.length
  );
  const avgWowPct =
    prevWeekAvgVal > 0
      ? Math.round(((avgVal - prevWeekAvgVal) / prevWeekAvgVal) * 1000) / 10
      : 0;
  const nightBaseline = Math.min(...actualSeries.slice(0, 3));

  // SVG Chart Geometry
  const svgW = 680;
  const svgH = 240;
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

  const yTicks = isCarbon ? [0, 50, 100, 150, 200] : [0, 125, 250, 375, 500];

  const activePoint = actualPoints[scrubberIndex];
  const activePrevWeekPoint = prevWeekPoints[scrubberIndex];
  const spikePoint = actualPoints[8];
  const isBldgA = activeBuildingId === 'FAC-001';
  const showFloatingTooltip =
    isBldgA && scrubberIndex === 8 && !anomalyResolved && !tooltipHidden;

  // Dynamic building-specific Energy Distribution updating every 3 seconds
  const hvacPct =
    isBldgA && anomalyResolved
      ? Math.max(38, activeBuildingMeta.hvacPct - 3)
      : activeBuildingMeta.hvacPct;
  const lightingPct = activeBuildingMeta.lightingPct;
  const equipPct = activeBuildingMeta.equipPct;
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
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Energy Telemetry Stream — {activeBuildingMeta.shortName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeHorizon === 'Now'
                  ? `Live power readings for ${activeBuildingMeta.shortName} (auto-updates every 3s)`
                  : `Electricity used in ${activeBuildingMeta.shortName} compared to normal expected use`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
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

          {/* 24-Hour Replay Controls */}
          <div className="bg-slate-50 dark:bg-nocCardElevated/70 rounded-xl border border-slate-200/80 dark:border-nocBorder p-3 mb-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={togglePlayback}
                  className="inline-flex items-center gap-1.5 bg-royalBlue hover:bg-blue-700 text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play 24 Hours'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepPlayback(-1)}
                  title="Previous Hour"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => stepPlayback(1)}
                  title="Next Hour"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <span
                  className={`ml-1 font-mono text-[11px] font-semibold px-2.5 py-1 rounded-md border tabular-nums ${
                    isBldgA && scrubberIndex === 8 && !anomalyResolved
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-roseRed dark:text-rose-300'
                      : 'bg-white dark:bg-nocCard border-slate-200 dark:border-nocBorder text-slateDark dark:text-slate-100'
                  }`}
                >
                  {TELEMETRY_HOURS[scrubberIndex]} | {currentVal} {unit}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={jumpToAnomaly}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    isBldgA && !anomalyResolved
                      ? 'bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-rose-200 dark:border-rose-800 text-roseRed dark:text-rose-300'
                      : 'bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-nocBorder text-slateDark dark:text-slate-200'
                  }`}
                >
                  {isBldgA && !anomalyResolved
                    ? 'Jump to 2:30 PM Alert (+18%)'
                    : 'Jump to 2:30 PM Peak'}
                </button>
                <div className="flex items-center bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder rounded-lg p-0.5">
                  {([1, 5, 10] as const).map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => setPlaybackSpeed(speed)}
                      className={
                        playbackSpeed === speed
                          ? 'px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 dark:bg-royalBlue text-white cursor-pointer'
                          : 'px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white cursor-pointer'
                      }
                    >
                      {speed}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">12 AM</span>
              <input
                type="range"
                min={0}
                max={TELEMETRY_HOURS.length - 1}
                value={scrubberIndex}
                onChange={(e) => setScrubberIndex(Number(e.target.value))}
                aria-label="24-Hour Time Slider"
                className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer"
              />
              <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">12 AM</span>
            </div>
          </div>

          {/* Quick Stat Tiles */}
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
                <span>Using Right Now</span>
              </div>
              <div className="font-mono font-bold text-sm text-slateDark dark:text-white tabular-nums mt-0.5">
                {currentVal} {unit}
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Daily Average
              </div>
              <div className="font-mono font-bold text-sm text-slateDark dark:text-white tabular-nums mt-0.5">
                {avgVal} {unit}
              </div>
            </div>
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40 px-3 py-2">
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {trendAnalysisEnabled ? 'Same Hour Last Week' : 'Nighttime Low'}
              </div>
              {trendAnalysisEnabled ? (
                <div className="font-mono font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 flex items-center gap-1.5 flex-wrap">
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
                <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                  {nightBaseline} {unit}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SVG Chart Container with Optional Floating Anomaly Card */}
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-56 sm:h-60 overflow-visible select-none"
            role="img"
            aria-label="Real-Time Energy Demand Curve"
          >
            <defs>
              <linearGradient id="demandAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isCarbon ? '#7C3AED' : '#2563EB'}
                  stopOpacity={themeMode === 'dark' ? '0.32' : '0.20'}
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

            {/* X-Axis Labels (every 2 steps + 2:30 PM) */}
            {TELEMETRY_HOURS.map((lbl, idx) => {
              if (idx % 2 !== 0 && idx !== 8 && idx !== TELEMETRY_HOURS.length - 1) return null;
              const x = getX(idx);
              const shortLbl = idx === 8 ? '2:30 PM' : lbl;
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
                    fill={pt.idx === scrubberIndex ? '#F59E0B' : themeMode === 'dark' ? '#111827' : '#FFFFFF'}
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

            {/* Clickable Data Nodes */}
            {actualPoints.map((pt) => {
              const isSpike = isBldgA && pt.idx === 8 && !anomalyResolved;
              const isSelected = pt.idx === scrubberIndex;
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
                    r={isSelected || isSpike ? 5.2 : 3}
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
                </g>
              );
            })}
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
                Building A Zone B cooling jumped to <strong>{currentVal} kW</strong> (expected 382
                kW).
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
                      kw: '118.6 kW',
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
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-0.5 rounded-full"
                  style={{
                    backgroundColor: isCarbon ? '#7C3AED' : '#2563EB',
                  }}
                />
                Actual Used ({unit})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400" />
                Expected Normal
              </span>
              {trendAnalysisEnabled && (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-500" />
                  Last Week Same Period ({avgWowPct <= 0 ? `${avgWowPct}%` : `+${avgWowPct}%`} avg)
                </span>
              )}
            </div>
            <span className="font-mono text-[10px]">
              Click any dot on the chart to check that hour
            </span>
          </div>
        </div>
      </div>

      {/* Right: Where Power Is Used & Utility Meters (5 Cols) */}
      <div className="lg:col-span-5 flex flex-col gap-5">
        {/* Power Breakdown */}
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
              {activeBuildingMeta.shortName}
            </span>
          </div>

          <div className="space-y-3.5">
            {[
              {
                label: 'Heating & Cooling (AC)',
                pct: hvacPct,
                kwh: `${hvacKwh.toLocaleString()} kWh`,
                bar: 'bg-royalBlue',
                dot: 'bg-royalBlue',
              },
              {
                label: 'Lights',
                pct: lightingPct,
                kwh: `${lightingKwh.toLocaleString()} kWh`,
                bar: 'bg-tealAccent',
                dot: 'bg-tealAccent',
              },
              {
                label: 'Computers & Wall Plugs',
                pct: equipPct,
                kwh: `${equipKwh.toLocaleString()} kWh`,
                bar: 'bg-amberAccent',
                dot: 'bg-amberAccent',
              },
              {
                label: 'Other Equipment',
                pct: otherPct,
                kwh: `${otherKwh.toLocaleString()} kWh`,
                bar: 'bg-slate-400 dark:bg-slate-500',
                dot: 'bg-slate-400',
              },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="flex items-center gap-2 font-medium text-slateDark dark:text-slate-200">
                    <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                    {item.label}
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                    <strong>{item.pct}%</strong> · {item.kwh}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.bar} rounded-full transition-all duration-500`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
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
                Normal Power Flow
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
