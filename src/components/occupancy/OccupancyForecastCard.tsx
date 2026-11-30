import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  LineChart,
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
}

export function OccupancyForecastCard({
  hourlyForecast,
  benchmark,
  insights,
  isSimulating,
  onRerunSimulation,
  onTriggerInsightAction,
}: OccupancyForecastCardProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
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
    const maxCap = Math.max(100, Math.ceil((peakOcc * 1.06) / 20) * 20);

    const stepX =
      hourlyForecast.length > 1 ? plotW / (hourlyForecast.length - 1) : plotW;

    const points = hourlyForecast.map((p, idx) => {
      const x = padL + idx * stepX;
      const yActual = padT + plotH - (p.actual_occupancy / maxCap) * plotH;
      const yForecast = padT + plotH - (p.forecast_occupancy / maxCap) * plotH;
      return { x, yActual, yForecast, point: p };
    });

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
      actualPath,
      forecastPath,
      areaPath,
      points,
    };
  }, [hourlyForecast]);

  const isHovering = hoverIdx !== null && Boolean(chart.points[hoverIdx]);
  const activePoint =
    isHovering && hoverIdx !== null
      ? chart.points[hoverIdx]
      : chart.points[Math.min(13, Math.max(0, chart.points.length - 1))] || null;

  const handleSvgPointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (chart.points.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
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
    setHoverIdx(nearestIdx);
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Occupancy Analytics & Forecasting Chart */}
      <div className="lg:col-span-8 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-2.5 mb-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-royalBlue dark:text-blue-400" />
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Occupancy Analytics &amp; 24-Hour Forecasting
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Actual building headcount vs Occupancy Agent time-series forecast across 24 hours
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                benchmark.meets_milestone_criteria
                  ? 'text-emerald-600 dark:text-emerald-400'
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
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-nocCardElevated p-0.5 border border-slate-200/70 dark:border-nocBorder"
            >
              <button
                type="button"
                onClick={() => setChartMode('line')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  chartMode === 'line'
                    ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
                }`}
              >
                <LineChart className="w-3.5 h-3.5" />
                <span>Line</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode('bar')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  chartMode === 'bar'
                    ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSimulating ? 'animate-spin' : ''}`} />
              <span>{isSimulating ? 'Running...' : 'Re-run Agents & Benchmark'}</span>
            </button>
          </div>
        </div>

        {/* Benchmark Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-1.5 rounded-xl bg-slate-50/80 dark:bg-nocCardElevated/50 px-3 py-2">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Forecast Accuracy</div>
            <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {benchmark.accuracy_pct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">MAPE / MAE</div>
            <div className="font-mono font-bold text-sm text-slateDark dark:text-white tabular-nums mt-0.5">
              {benchmark.mape_pct}% · ±{benchmark.mae_people} ppl
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Model Fit (R²)</div>
            <div className="font-mono font-bold text-sm text-royalBlue dark:text-blue-400 tabular-nums mt-0.5">
              {benchmark.r2_score}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Telemetry Samples</div>
            <div className="font-mono font-bold text-sm text-slateDark dark:text-white tabular-nums mt-0.5">
              {benchmark.sample_points.toLocaleString('en-IN')} hrs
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
          >
            <defs>
              <linearGradient id="m3ActualFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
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
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chart.padL - 8}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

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
                    stroke="#1D4ED8"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Vertical crosshair guideline at active cursor point */}
                {activePoint && (
                  <line
                    x1={activePoint.x}
                    x2={activePoint.x}
                    y1={chart.padT}
                    y2={chart.height - chart.padB}
                    className={
                      isHovering
                        ? 'stroke-slate-400 dark:stroke-slate-500'
                        : 'stroke-slate-200 dark:stroke-slate-800'
                    }
                    strokeWidth={1.25}
                    strokeDasharray="3 3"
                  />
                )}

                {chart.points.map((pt, idx) => {
                  const showLabel = idx % 3 === 0 || idx === chart.points.length - 1;
                  const isSelected = activePoint?.point.hour_label === pt.point.hour_label;
                  return (
                    <g key={pt.point.hour_label}>
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chart.height - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isSelected && isHovering
                              ? 'fill-royalBlue dark:fill-blue-400 font-bold'
                              : 'fill-slate-400 dark:fill-slate-500'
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
                          className="fill-emerald-500 stroke-white dark:stroke-nocCard"
                          strokeWidth={1.75}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.yActual}
                        r={isSelected ? 4.5 : 2.5}
                        className={
                          isSelected
                            ? 'fill-royalBlue stroke-white dark:stroke-nocCard'
                            : 'fill-royalBlue/70'
                        }
                        strokeWidth={isSelected ? 2 : 0}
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
                      {isSelected && isHovering && (
                        <rect
                          x={pt.x - barW - gap / 2 - 3}
                          y={chart.padT}
                          width={barW * 2 + gap + 6}
                          height={baseLineY - chart.padT}
                          rx="4"
                          className="fill-slate-100/90 dark:fill-slate-800/60"
                        />
                      )}
                      <rect
                        x={pt.x - barW - gap / 2}
                        y={pt.yActual}
                        width={barW}
                        height={actualH}
                        rx="2"
                        fill={isSelected && isHovering ? '#1D4ED8' : '#2563EB'}
                        opacity={isSelected || !isHovering ? 1 : 0.78}
                      />
                      <rect
                        x={pt.x + gap / 2}
                        y={pt.yForecast}
                        width={barW}
                        height={forecastH}
                        rx="2"
                        fill="#10B981"
                        opacity={isSelected || !isHovering ? 0.92 : 0.68}
                      />
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chart.height - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isSelected && isHovering
                              ? 'fill-royalBlue dark:fill-blue-400 font-bold'
                              : 'fill-slate-400 dark:fill-slate-500'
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

          {/* Floating Cursor Details Tooltip */}
          {isHovering && activePoint && (() => {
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

            return (
              <div
                role="status"
                className="pointer-events-none absolute z-20 w-56 rounded-xl border border-slate-200/90 dark:border-nocBorder bg-white/95 dark:bg-nocCardElevated/95 backdrop-blur-sm px-3 py-2.5 shadow-tooltip transition-all duration-75"
                style={{
                  left: anchorRight ? undefined : `calc(${leftPct.toFixed(1)}% + 12px)`,
                  right: anchorRight ? `calc(${(100 - leftPct).toFixed(1)}% + 12px)` : undefined,
                  top: `${topPct.toFixed(1)}%`,
                }}
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-nocBorder/80 pb-1.5 mb-1.5">
                  <span className="font-mono text-xs font-bold text-slateDark dark:text-white">
                    {activePoint.point.hour_label}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {deltaLabel}
                  </span>
                </div>

                <div className="space-y-1 text-[11px] font-mono tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="w-2 h-2 rounded-full bg-royalBlue inline-block" />
                      Actual
                    </span>
                    <span className="font-bold text-slateDark dark:text-white">
                      {activePoint.point.actual_occupancy.toLocaleString('en-IN')} ({activePoint.point.actual_pct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                      Predicted
                    </span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {activePoint.point.forecast_occupancy.toLocaleString('en-IN')} ({activePoint.point.forecast_pct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-nocBorder/60 text-slate-500 dark:text-slate-400">
                    <span>Capacity / Visitors</span>
                    <span className="font-semibold text-slateDark dark:text-slate-200">
                      {activePoint.point.capacity.toLocaleString('en-IN')} · {activePoint.point.visitors} vis
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-slate-100 dark:border-nocBorder/80 pt-2">
            <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-royalBlue inline-block" />
                Actual Occupancy
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-emerald-500 inline-block" />
                Predicted Occupancy
              </span>
            </div>

            {activePoint && (
              <div className="font-mono text-[11px] text-slateDark dark:text-slate-200 tabular-nums">
                {activePoint.point.hour_label}: Actual{' '}
                <span className="font-bold">
                  {activePoint.point.actual_occupancy} ({activePoint.point.actual_pct}%)
                </span>{' '}
                · Forecast{' '}
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {activePoint.point.forecast_occupancy} ({activePoint.point.forecast_pct}%)
                </span>{' '}
                · {activePoint.point.visitors} visitors
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Autonomous Occupancy & Security Agent Insights */}
      <div className="lg:col-span-4 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Agent Recommendations
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live Occupancy &amp; Security Agent findings
            </p>
          </div>
          <Sparkles className="w-4 h-4 text-royalBlue dark:text-blue-400 shrink-0" />
        </div>

        <div className="flex-1 flex flex-col justify-between gap-2">
          {insights.map((insight) => {
            const priorityTone =
              insight.priority === 'High'
                ? 'text-roseRed dark:text-rose-400'
                : insight.priority === 'Medium'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400';
            return (
              <div
                key={insight.insight_id}
                className="rounded-xl bg-slate-50/80 dark:bg-nocCardElevated/50 p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="font-semibold text-royalBlue dark:text-blue-400">
                    {insight.agent}
                  </span>
                  <span className={`font-bold ${priorityTone}`}>{insight.priority} Priority</span>
                </div>
                <h3 className="font-display font-bold text-xs text-slateDark dark:text-white mt-0.5">
                  {insight.title}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-snug">
                  {insight.summary}
                </p>
                <button
                  type="button"
                  onClick={() => onTriggerInsightAction(insight)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <span>{insight.action_label} →</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
