import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  LineChart,
  Pin,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  OccupancyForecastBenchmark,
  OccupancyHourlyPoint,
  OccupancySecurityInsight,
} from '../../types/occupancySecurity';

interface OccupancyForecastCardProps {
  hourlyForecast: OccupancyHourlyPoint[];
  benchmark: OccupancyForecastBenchmark;
  insights: OccupancySecurityInsight[];
  isSimulating: boolean;
  onRerunSimulation: () => void;
  onTriggerInsightAction: (insight: OccupancySecurityInsight) => void;
  onFilterSecurityFromInsight?: (insight: OccupancySecurityInsight) => void;
}

export function OccupancyForecastCard({
  hourlyForecast,
  benchmark,
  insights,
  isSimulating,
  onRerunSimulation,
  onTriggerInsightAction,
  onFilterSecurityFromInsight,
}: OccupancyForecastCardProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const [chartMode, setChartMode] = useState<'line' | 'bar'>('line');

  const chart = useMemo(() => {
    const width = 760;
    const height = 370;
    const padL = 42;
    const padR = 16;
    const padT = 6;
    const padB = 20;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    if (hourlyForecast.length === 0) {
      return {
        width,
        height,
        padL,
        padR,
        padT,
        padB,
        maxCap: 100,
        ratedCap: 100,
        capacityLineY: null as number | null,
        peakIdx: -1,
        actualPath: '',
        forecastPath: '',
        areaPath: '',
        points: [] as {
          x: number;
          yActual: number;
          yForecast: number;
          point: OccupancyHourlyPoint;
        }[],
      };
    }

    const peakOcc = Math.max(
      100,
      ...hourlyForecast.map((p) => Math.max(p.actual_occupancy, p.forecast_occupancy))
    );
    const ratedCap = Math.max(
      100,
      Math.round(
        hourlyForecast.reduce((acc, p) => acc + p.capacity, 0) / hourlyForecast.length
      )
    );
    const maxCap = Math.max(100, Math.ceil((Math.max(peakOcc, ratedCap * 0.98) * 1.06) / 20) * 20);

    const stepX =
      hourlyForecast.length > 1 ? plotW / (hourlyForecast.length - 1) : plotW;

    let peakIdx = 0;
    let peakVal = -1;
    const points = hourlyForecast.map((p, idx) => {
      if (p.actual_occupancy > peakVal) {
        peakVal = p.actual_occupancy;
        peakIdx = idx;
      }
      const x = padL + idx * stepX;
      const yActual = padT + plotH - (p.actual_occupancy / maxCap) * plotH;
      const yForecast = padT + plotH - (p.forecast_occupancy / maxCap) * plotH;
      return { x, yActual, yForecast, point: p };
    });

    const capacityLineY =
      ratedCap <= maxCap ? padT + plotH - (ratedCap / maxCap) * plotH : null;

    const actualPath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.yActual.toFixed(1)}`)
      .join(' ');
    const forecastPath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.yForecast.toFixed(1)}`)
      .join(' ');
    const baseLineY = (padT + plotH).toFixed(1);
    const areaPath =
      points.length > 0
        ? `${actualPath} L${points[points.length - 1].x.toFixed(1)},${baseLineY} L${points[0].x.toFixed(1)},${baseLineY} Z`
        : '';

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      maxCap,
      ratedCap,
      capacityLineY,
      peakIdx,
      actualPath,
      forecastPath,
      areaPath,
      points,
    };
  }, [hourlyForecast]);

  const effectiveIdx =
    hoverIdx !== null && chart.points[hoverIdx]
      ? hoverIdx
      : pinnedIdx !== null && chart.points[pinnedIdx]
      ? pinnedIdx
      : null;
  const showInspectTooltip = effectiveIdx !== null;
  const activePoint =
    effectiveIdx !== null
      ? chart.points[effectiveIdx]
      : chart.points[chart.peakIdx >= 0 ? chart.peakIdx : Math.min(13, Math.max(0, chart.points.length - 1))] || null;
  const peakPoint = chart.peakIdx >= 0 ? chart.points[chart.peakIdx]?.point : null;

  const findNearestIndex = (e: React.MouseEvent<SVGSVGElement>): number | null => {
    if (chart.points.length === 0) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((e.clientX - rect.left) / rect.width) * chart.width;
    let nearestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < chart.points.length; i++) {
      const dist = Math.abs(chart.points[i].x - svgX);
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }
    return nearestIdx;
  };

  const handleSvgPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const idx = findNearestIndex(e);
    if (idx !== null) setHoverIdx(idx);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const idx = findNearestIndex(e);
    if (idx === null) return;
    setPinnedIdx((prev) => (prev === idx ? null : idx));
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Occupancy Analytics & Forecasting Chart */}
      <div className="lg:col-span-8 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-2.5 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Occupancy Analytics &amp; 24-Hour Forecasting
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Actual building headcount vs Occupancy Agent time-series forecast (click chart to pin hour)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                benchmark.meets_milestone_criteria
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">
                Accuracy {benchmark.accuracy_pct}% (Target ≥ {benchmark.target_accuracy_pct}%)
              </span>
            </span>

            <div
              role="group"
              aria-label="Forecast chart representation"
              className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800"
            >
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  chartMode === 'line'
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                <LineChart className="w-3.5 h-3.5" />
                <span>Line</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  chartMode === 'bar'
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Bar Chart</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isSimulating}
              onClick={onRerunSimulation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
              <span>{isSimulating ? 'Running...' : 'Re-run Agents & Benchmark'}</span>
            </button>
          </div>
        </div>

        {/* Benchmark Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-3.5 py-2.5">
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Forecast Accuracy</div>
            <div className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {benchmark.accuracy_pct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">MAPE / MAE</div>
            <div className="font-mono font-semibold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
              {benchmark.mape_pct}% · ±{benchmark.mae_people} ppl
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Peak Occupancy</div>
            <div className="font-mono font-semibold text-sm text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums mt-0.5">
              {peakPoint
                ? `${peakPoint.hour_label} · ${peakPoint.actual_occupancy.toLocaleString('en-IN')}`
                : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Model Fit / Samples</div>
            <div className="font-mono font-semibold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
              R² {benchmark.r2_score} · {benchmark.sample_points.toLocaleString('en-IN')}h
            </div>
          </div>
        </div>

        {/* Interactive SVG Chart */}
        <div className="relative flex-1 flex flex-col min-h-[300px]">
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            preserveAspectRatio="xMidYMin meet"
            className="w-full flex-1 min-h-[290px] overflow-visible select-none cursor-crosshair"
            role="img"
            aria-label="24-hour actual vs forecast occupancy chart"
            onMouseMove={handleSvgPointerMove}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={handleSvgClick}
          >
            <defs>
              <linearGradient id="m3ActualFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2B4C7E" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#2B4C7E" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = chart.padT + (chart.height - chart.padT - chart.padB) * (1 - ratio);
              const val = Math.round(chart.maxCap * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={chart.padL}
                    x2={chart.width - chart.padR}
                    y1={y}
                    y2={y}
                    className="stroke-neutral-200 dark:stroke-neutral-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chart.padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Rated Capacity Threshold Line */}
            {chart.capacityLineY !== null && (
              <g>
                <line
                  x1={chart.padL}
                  x2={chart.width - chart.padR}
                  y1={chart.capacityLineY}
                  y2={chart.capacityLineY}
                  stroke="#D97706"
                  strokeWidth="1.25"
                  strokeDasharray="6 4"
                  opacity="0.7"
                />
                <text
                  x={chart.width - chart.padR - 4}
                  y={Math.max(chart.padT + 10, chart.capacityLineY - 4)}
                  textAnchor="end"
                  className="fill-amber-700 dark:fill-amber-400 text-[9px] font-mono font-medium"
                >
                  Rated Cap {chart.ratedCap.toLocaleString('en-IN')}
                </text>
              </g>
            )}

            {chartMode === 'line' ? (
              <>
                {chart.areaPath && <path d={chart.areaPath} fill="url(#m3ActualFill)" />}
                {chart.forecastPath && (
                  <path
                    d={chart.forecastPath}
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                  />
                )}
                {chart.actualPath && (
                  <path
                    d={chart.actualPath}
                    fill="none"
                    stroke="#2B4C7E"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Vertical crosshair guideline at active cursor/pinned point */}
                {activePoint && (
                  <line
                    x1={activePoint.x}
                    x2={activePoint.x}
                    y1={chart.padT}
                    y2={chart.height - chart.padB}
                    className={
                      showInspectTooltip
                        ? 'stroke-neutral-400 dark:stroke-neutral-500'
                        : 'stroke-neutral-200 dark:stroke-neutral-800'
                    }
                    strokeWidth={1.25}
                    strokeDasharray="3 3"
                  />
                )}

                {chart.points.map((pt, idx) => {
                  const showLabel = idx % 3 === 0 || idx === chart.points.length - 1;
                  const isSelected = activePoint?.point.hour_label === pt.point.hour_label;
                  const isPeak = idx === chart.peakIdx;
                  return (
                    <g key={pt.point.hour_label}>
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chart.height - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isSelected && showInspectTooltip
                              ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0] font-semibold'
                              : 'fill-neutral-400 dark:fill-neutral-500'
                          }`}
                        >
                          {pt.point.hour_label}
                        </text>
                      )}
                      {isSelected && (
                        <circle
                          cx={pt.x}
                          cy={pt.yForecast}
                          r={4}
                          className="fill-emerald-500 stroke-white dark:stroke-[#141923]"
                          strokeWidth={1.75}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.yActual}
                        r={isSelected ? 4.5 : isPeak ? 3.5 : 2.5}
                        className={
                          isSelected
                            ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0] stroke-white dark:stroke-[#141923]'
                            : isPeak
                            ? 'fill-amber-500 stroke-white dark:stroke-[#141923]'
                            : 'fill-[#2B4C7E]/75 dark:fill-[#7BA6E0]/75'
                        }
                        strokeWidth={isSelected || isPeak ? 1.75 : 0}
                      />
                    </g>
                  );
                })}
              </>
            ) : (
              <>
                {chart.points.map((pt, idx) => {
                  const showLabel = idx % 3 === 0 || idx === chart.points.length - 1;
                  const isSelected = activePoint?.point.hour_label === pt.point.hour_label;
                  const baseLineY = chart.height - chart.padB;
                  const barW = 9;
                  const gap = 2;
                  const actualH = Math.max(2, baseLineY - pt.yActual);
                  const forecastH = Math.max(2, baseLineY - pt.yForecast);

                  return (
                    <g key={pt.point.hour_label}>
                      {isSelected && showInspectTooltip && (
                        <rect
                          x={pt.x - barW - gap / 2 - 3}
                          y={chart.padT}
                          width={barW * 2 + gap + 6}
                          height={baseLineY - chart.padT}
                          rx="4"
                          className="fill-neutral-100/90 dark:fill-neutral-800/60"
                        />
                      )}
                      <rect
                        x={pt.x - barW - gap / 2}
                        y={pt.yActual}
                        width={barW}
                        height={actualH}
                        rx="2"
                        fill={isSelected && showInspectTooltip ? '#223D66' : '#2B4C7E'}
                        opacity={isSelected || !showInspectTooltip ? 1 : 0.8}
                      />
                      <rect
                        x={pt.x + gap / 2}
                        y={pt.yForecast}
                        width={barW}
                        height={forecastH}
                        rx="2"
                        fill="#10B981"
                        opacity={isSelected || !showInspectTooltip ? 0.9 : 0.68}
                      />
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chart.height - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isSelected && showInspectTooltip
                              ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0] font-semibold'
                              : 'fill-neutral-400 dark:fill-neutral-500'
                          }`}
                        >
                          {pt.point.hour_label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            )}
          </svg>

          {/* Floating Cursor / Pinned Details Tooltip */}
          {showInspectTooltip && activePoint && (() => {
            const leftPct = (activePoint.x / chart.width) * 100;
            const anchorRight = leftPct > 65;
            const topPct = Math.max(
              4,
              Math.min(
                52,
                (Math.min(activePoint.yActual, activePoint.yForecast) / chart.height) * 100 - 8
              )
            );
            const delta =
              activePoint.point.actual_occupancy - activePoint.point.forecast_occupancy;
            const deltaLabel = delta >= 0 ? `+${delta} vs forecast` : `${delta} vs forecast`;
            const isPinned = pinnedIdx !== null && hoverIdx === null;

            return (
              <div
                role="status"
                className="pointer-events-none absolute z-20 w-56 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-3 py-2.5 shadow-tooltip transition-all duration-75"
                style={{
                  left: anchorRight ? undefined : `calc(${leftPct.toFixed(1)}% + 12px)`,
                  right: anchorRight ? `calc(${(100 - leftPct).toFixed(1)}% + 12px)` : undefined,
                  top: `${topPct.toFixed(1)}%`,
                }}
              >
                <div className="flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-1.5 mb-1.5">
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    {isPinned && <Pin className="w-3 h-3 text-[#2B4C7E] dark:text-[#7BA6E0]" />}
                    {activePoint.point.hour_label}
                  </span>
                  <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {deltaLabel}
                  </span>
                </div>

                <div className="space-y-1 text-[11px] font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                      <span className="w-2 h-2 rounded-full bg-[#2B4C7E] inline-block" />
                      Actual
                    </span>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {activePoint.point.actual_occupancy.toLocaleString('en-IN')} ({activePoint.point.actual_pct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                      Predicted
                    </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {activePoint.point.forecast_occupancy.toLocaleString('en-IN')} ({activePoint.point.forecast_pct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                    <span>Capacity / Visitors</span>
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">
                      {activePoint.point.capacity.toLocaleString('en-IN')} · {activePoint.point.visitors} vis
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-neutral-100 dark:border-neutral-800 pt-2.5">
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#2B4C7E] inline-block" />
                Actual Occupancy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-500 inline-block" />
                Predicted Occupancy
              </span>
              {chart.capacityLineY !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-600 inline-block" />
                  Rated Capacity
                </span>
              )}
              {pinnedIdx !== null && (
                <button
                  type="button"
                  onClick={() => setPinnedIdx(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
                >
                  <Pin className="w-3 h-3" />
                  <span>Unpin {chart.points[pinnedIdx]?.point.hour_label}</span>
                </button>
              )}
            </div>

            {activePoint && (
              <div className="font-mono text-[11px] text-neutral-700 dark:text-neutral-300 tabular-nums">
                {activePoint.point.hour_label}: Actual{' '}
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                  {activePoint.point.actual_occupancy} ({activePoint.point.actual_pct}%)
                </span>{' '}
                · Forecast{' '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {activePoint.point.forecast_occupancy} ({activePoint.point.forecast_pct}%)
                </span>{' '}
                · {activePoint.point.visitors} visitors
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Autonomous Occupancy & Security Agent Insights */}
      <div className="lg:col-span-4 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Agent Recommendations
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Live Occupancy &amp; Security Agent findings
            </p>
          </div>
          <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
          </span>
        </div>

        <div className="flex-1 flex flex-col justify-between gap-2.5">
          {insights.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              All zones and security rules are operating within nominal thresholds.
            </div>
          ) : (
            insights.map((insight) => {
              const priorityTone =
                insight.priority === 'High'
                  ? 'text-rose-600 dark:text-rose-400'
                  : insight.priority === 'Medium'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400';
              const isSecurityInsight = insight.agent === 'Security Agent';
              return (
                <div
                  key={insight.insight_id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                      {insight.agent}
                    </span>
                    <span className={`font-semibold ${priorityTone}`}>{insight.priority} Priority</span>
                  </div>
                  <h3 className="font-display font-semibold text-xs text-neutral-900 dark:text-neutral-100 mt-1">
                    {insight.title}
                  </h3>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                    {insight.summary}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTriggerInsightAction(insight)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
                    >
                      <span>{insight.action_label} →</span>
                    </button>
                    {isSecurityInsight && onFilterSecurityFromInsight && (
                      <button
                        type="button"
                        onClick={() => onFilterSecurityFromInsight(insight)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100 hover:underline cursor-pointer"
                      >
                        <span>Filter Workflow</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
