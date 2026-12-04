import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  LineChart,
  Pin,
  Wallet,
} from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  M4BudgetAlert,
  M4OpexForecastPoint,
  M4OpexLedgerRow,
  M4RoiCategoryBreakdown,
  M4RoiSummary,
} from '../../types/costExecutive';

interface OpexBudgetChartProps {
  opexLedger: M4OpexLedgerRow[];
  opexForecast30d: M4OpexForecastPoint[];
  budgetAlerts: M4BudgetAlert[];
  roiSummary: M4RoiSummary;
  categoryRoiBreakdown: M4RoiCategoryBreakdown[];
}

function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function OpexBudgetChart({
  opexLedger,
  opexForecast30d,
  budgetAlerts,
  roiSummary,
  categoryRoiBreakdown,
}: OpexBudgetChartProps) {
  const [chartTab, setChartTab] = useState<'both' | 'categories' | 'forecast30d'>('both');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);

  const aggregatedCategories = useMemo(() => {
    const map = new Map<
      string,
      {
        category: string;
        monthly_budget_usd: number;
        actual_spend_usd: number;
        projected_eom_usd: number;
        ai_savings_usd: number;
      }
    >();
    for (const row of opexLedger) {
      const existing = map.get(row.category) || {
        category: row.category,
        monthly_budget_usd: 0,
        actual_spend_usd: 0,
        projected_eom_usd: 0,
        ai_savings_usd: 0,
      };
      existing.monthly_budget_usd += row.monthly_budget_usd;
      existing.actual_spend_usd += row.actual_spend_usd;
      existing.projected_eom_usd += row.projected_eom_usd;
      existing.ai_savings_usd += row.ai_savings_usd;
      map.set(row.category, existing);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.monthly_budget_usd - a.monthly_budget_usd
    );
  }, [opexLedger]);

  const maxCategoryValue = useMemo(() => {
    if (aggregatedCategories.length === 0) return 10000;
    const rawMax = Math.max(
      1000,
      ...aggregatedCategories.map((c) =>
        Math.max(c.monthly_budget_usd, c.projected_eom_usd, c.actual_spend_usd)
      )
    );
    return Math.ceil((rawMax * 1.08) / 1000) * 1000;
  }, [aggregatedCategories]);

  const forecastSvg = useMemo(() => {
    const width = 760;
    const height = chartTab === 'both' ? 215 : 270;
    const padL = 54;
    const padR = 16;
    const padT = 14;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    if (opexForecast30d.length === 0) {
      return {
        width,
        height,
        padL,
        padR,
        padT,
        padB,
        maxVal: 1000,
        baselinePath: '',
        optimizedPath: '',
        savingsAreaPath: '',
        points: [] as {
          x: number;
          yBase: number;
          yOpt: number;
          point: M4OpexForecastPoint;
        }[],
      };
    }

    const maxVal = Math.max(
      1000,
      Math.ceil(
        Math.max(
          ...opexForecast30d.map((p) =>
            Math.max(p.baseline_spend_usd, p.ai_optimized_spend_usd)
          )
        ) * 1.08
      )
    );
    const stepX =
      opexForecast30d.length > 1 ? plotW / (opexForecast30d.length - 1) : plotW;

    const points = opexForecast30d.map((p, idx) => {
      const x = padL + idx * stepX;
      const yBase = padT + plotH - (p.baseline_spend_usd / maxVal) * plotH;
      const yOpt = padT + plotH - (p.ai_optimized_spend_usd / maxVal) * plotH;
      return { x, yBase, yOpt, point: p };
    });

    const baselinePath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.yBase.toFixed(1)}`)
      .join(' ');
    const optimizedPath = points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.yOpt.toFixed(1)}`)
      .join(' ');
    const savingsAreaPath =
      points.length > 1
        ? `${baselinePath} ${[...points]
            .reverse()
            .map((pt) => `L${pt.x.toFixed(1)},${pt.yOpt.toFixed(1)}`)
            .join(' ')} Z`
        : '';

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      maxVal,
      baselinePath,
      optimizedPath,
      savingsAreaPath,
      points,
    };
  }, [opexForecast30d, chartTab]);

  const effectiveForecastIdx =
    hoverIdx !== null && forecastSvg.points[hoverIdx]
      ? hoverIdx
      : pinnedIdx !== null && forecastSvg.points[pinnedIdx]
      ? pinnedIdx
      : null;
  const activeForecastPt =
    effectiveForecastIdx !== null
      ? forecastSvg.points[effectiveForecastIdx]
      : forecastSvg.points[forecastSvg.points.length - 1] || null;
  const finalForecastPoint =
    opexForecast30d.length > 0 ? opexForecast30d[opexForecast30d.length - 1] : null;

  const findNearestForecastIdx = (
    e: React.MouseEvent<SVGSVGElement>
  ): number | null => {
    if (forecastSvg.points.length === 0) return null;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const svgX = ((e.clientX - rect.left) / rect.width) * forecastSvg.width;
    let nearest = 0;
    let minDist = Infinity;
    for (let i = 0; i < forecastSvg.points.length; i++) {
      const dist = Math.abs(forecastSvg.points[i].x - svgX);
      if (dist < minDist) {
        minDist = dist;
        nearest = i;
      }
    }
    return nearest;
  };

  const totals = useMemo(() => {
    return aggregatedCategories.reduce(
      (acc, c) => ({
        budget: acc.budget + c.monthly_budget_usd,
        actual: acc.actual + c.actual_spend_usd,
        projected: acc.projected + c.projected_eom_usd,
        savings: acc.savings + c.ai_savings_usd,
      }),
      { budget: 0, actual: 0, projected: 0, savings: 0 }
    );
  }, [aggregatedCategories]);

  const showBulletBars = chartTab === 'both' || chartTab === 'categories';
  const showSavingsGap = chartTab === 'both' || chartTab === 'forecast30d';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Left 8 Cols: Multi-layer Bullet Bars + Baseline-vs-AI Shaded Savings Gap Area Chart */}
      <div className="lg:col-span-8 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                OPEX Budget Compliance &amp; 30-Day Savings Forecast
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Multi-layer category bullet bars vs. budget target and Baseline-vs-AI shaded savings gap trajectory
            </p>
          </div>

          <div
            role="group"
            aria-label="OPEX visualization mode"
            className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800"
          >
            <button
              type="button"
              onClick={() => setChartTab('both')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chartTab === 'both'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <span>Combined View</span>
            </button>
            <button
              type="button"
              onClick={() => setChartTab('categories')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chartTab === 'categories'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Bullet Bars</span>
            </button>
            <button
              type="button"
              onClick={() => setChartTab('forecast30d')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                chartTab === 'forecast30d'
                  ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <LineChart className="w-3.5 h-3.5" />
              <span>30-Day Gap</span>
            </button>
          </div>
        </div>

        {/* Totals Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-3.5 py-2.5">
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Monthly Budget
            </div>
            <div className="font-mono font-semibold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums mt-0.5">
              {formatUsd(totals.budget)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Actual MTD Spend
            </div>
            <div className="font-mono font-semibold text-sm text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums mt-0.5">
              {formatUsd(totals.actual)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Projected EOM
            </div>
            <div
              className={`font-mono font-semibold text-sm tabular-nums mt-0.5 ${
                totals.projected <= totals.budget
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatUsd(totals.projected)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              AI Cost Savings
            </div>
            <div className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {formatUsd(totals.savings)}/mo
            </div>
          </div>
        </div>

        {/* Section 1: Multi-Layer Bullet Bars */}
        {showBulletBars && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Category OPEX Compliance · Multi-Layer Bullet Bars
              </span>
              <span className="font-mono text-[10px] text-neutral-400 dark:text-neutral-500 tabular-nums">
                Scale: $0 – {formatUsd(maxCategoryValue)}
              </span>
            </div>

            <div className="space-y-3">
              {aggregatedCategories.map((cat) => {
                const budgetPct = Math.min(
                  100,
                  (cat.monthly_budget_usd / maxCategoryValue) * 100
                );
                const projectedPct = Math.min(
                  100,
                  (cat.projected_eom_usd / maxCategoryValue) * 100
                );
                const actualPct = Math.min(
                  100,
                  (cat.actual_spend_usd / maxCategoryValue) * 100
                );
                const variancePct =
                  cat.monthly_budget_usd > 0
                    ? Math.round(
                        ((cat.projected_eom_usd - cat.monthly_budget_usd) /
                          cat.monthly_budget_usd) *
                          1000
                      ) / 10
                    : 0;
                const isOver = cat.projected_eom_usd > cat.monthly_budget_usd;

                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-neutral-900 dark:text-neutral-100">
                        {cat.category}
                      </span>
                      <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                        <span className="text-neutral-500 dark:text-neutral-400">
                          Actual {formatUsd(cat.actual_spend_usd)}
                        </span>
                        <span className="text-neutral-700 dark:text-neutral-300">
                          Proj {formatUsd(cat.projected_eom_usd)} / Target{' '}
                          {formatUsd(cat.monthly_budget_usd)}
                        </span>
                        <span
                          className={`font-semibold ${
                            isOver
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {variancePct > 0 ? `+${variancePct}%` : `${variancePct}%`}
                        </span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          −{formatUsd(cat.ai_savings_usd)} AI
                        </span>
                      </div>
                    </div>

                    {/* Multi-layer Bullet Bar Track */}
                    <div className="relative h-5 flex items-center">
                      {/* Layer 1: Qualitative Scale Range Bands */}
                      <div className="relative w-full h-3.5 rounded-sm bg-neutral-100 dark:bg-neutral-800/80 overflow-hidden border border-neutral-200/70 dark:border-neutral-700/60">
                        <div
                          className="absolute inset-y-0 left-0 bg-neutral-200/50 dark:bg-neutral-700/35"
                          style={{ width: `${(budgetPct * 0.75).toFixed(1)}%` }}
                        />
                        <div
                          className="absolute inset-y-0 left-0 bg-neutral-200/80 dark:bg-neutral-700/60"
                          style={{ width: `${budgetPct.toFixed(1)}%` }}
                        />
                        {/* Layer 2: Projected EOM Envelope */}
                        <div
                          className={`absolute inset-y-0.5 left-0 rounded-xs transition-all ${
                            isOver
                              ? 'bg-amber-500/45 dark:bg-amber-500/40'
                              : 'bg-[#52719E]/35 dark:bg-[#7BA6E0]/30'
                          }`}
                          style={{ width: `${projectedPct.toFixed(1)}%` }}
                          title={`Projected EOM: ${formatUsd(cat.projected_eom_usd)}`}
                        />
                        {/* Layer 3: Inner Actual MTD Feature Bar */}
                        <div
                          className="absolute top-1 bottom-1 left-0 bg-[#2B4C7E] dark:bg-[#7BA6E0] rounded-xs transition-all"
                          style={{ width: `${actualPct.toFixed(1)}%` }}
                          title={`Actual MTD: ${formatUsd(cat.actual_spend_usd)}`}
                        />
                      </div>

                      {/* Layer 4: Crisp Budget Target Tick Marker */}
                      <div
                        className="absolute top-0 bottom-0 w-[2.5px] -translate-x-1/2 bg-neutral-900 dark:bg-neutral-100 rounded-full z-10 pointer-events-none"
                        style={{ left: `${budgetPct.toFixed(1)}%` }}
                        title={`Monthly Budget Target: ${formatUsd(cat.monthly_budget_usd)}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bullet Scale Ticks + Legend */}
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-neutral-400 dark:text-neutral-500 tabular-nums">
              <span>$0</span>
              <span>{formatUsd(maxCategoryValue * 0.25)}</span>
              <span>{formatUsd(maxCategoryValue * 0.5)}</span>
              <span>{formatUsd(maxCategoryValue * 0.75)}</span>
              <span>{formatUsd(maxCategoryValue)}</span>
            </div>

            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-4 text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-1.5 rounded-xs bg-[#2B4C7E] dark:bg-[#7BA6E0] inline-block" />
                Actual MTD (Core)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-[#52719E]/40 inline-block" />
                Projected EOM (On Track)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-amber-500/45 inline-block" />
                Projected EOM (Over Target)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-[2.5px] h-3.5 bg-neutral-900 dark:bg-neutral-100 rounded-full inline-block" />
                Budget Target Marker
              </span>
            </div>
          </div>
        )}

        {/* Section 2: Baseline-vs-AI Shaded Savings Gap Area Chart */}
        {showSavingsGap && (
          <div
            className={`relative flex-1 flex flex-col min-h-[210px] ${
              showBulletBars
                ? 'pt-3.5 border-t border-neutral-200 dark:border-neutral-800'
                : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                30-Day Cumulative OPEX · Baseline vs. AI Shaded Savings Gap
              </span>
              {finalForecastPoint && (
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 tabular-nums">
                  30-Day Savings Gap: +{formatUsd(finalForecastPoint.cumulative_savings_usd)}
                </span>
              )}
            </div>

            <svg
              viewBox={`0 0 ${forecastSvg.width} ${forecastSvg.height}`}
              preserveAspectRatio="xMidYMin meet"
              className="w-full flex-1 min-h-[195px] overflow-visible select-none cursor-crosshair"
              role="img"
              aria-label="30-day baseline vs AI-optimized OPEX shaded savings gap area chart"
              onMouseMove={(e) => {
                const idx = findNearestForecastIdx(e);
                if (idx !== null) setHoverIdx(idx);
              }}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={(e) => {
                const idx = findNearestForecastIdx(e);
                if (idx !== null) {
                  setPinnedIdx((prev) => (prev === idx ? null : idx));
                }
              }}
            >
              <defs>
                <linearGradient id="m4SavingsBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.06" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y =
                  forecastSvg.padT +
                  (forecastSvg.height - forecastSvg.padT - forecastSvg.padB) *
                    (1 - ratio);
                const val = Math.round((forecastSvg.maxVal * ratio) / 1000);
                return (
                  <g key={ratio}>
                    <line
                      x1={forecastSvg.padL}
                      x2={forecastSvg.width - forecastSvg.padR}
                      y1={y}
                      y2={y}
                      className="stroke-neutral-200 dark:stroke-neutral-800"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={forecastSvg.padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono"
                    >
                      ${val}k
                    </text>
                  </g>
                );
              })}

              {forecastSvg.savingsAreaPath && (
                <path d={forecastSvg.savingsAreaPath} fill="url(#m4SavingsBand)" />
              )}
              {forecastSvg.baselinePath && (
                <path
                  d={forecastSvg.baselinePath}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              )}
              {forecastSvg.optimizedPath && (
                <path
                  d={forecastSvg.optimizedPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {activeForecastPt && (
                <>
                  <line
                    x1={activeForecastPt.x}
                    x2={activeForecastPt.x}
                    y1={forecastSvg.padT}
                    y2={forecastSvg.height - forecastSvg.padB}
                    className="stroke-neutral-300 dark:stroke-neutral-600"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                  {/* Highlight exact Savings Gap span between Baseline & Optimized */}
                  <line
                    x1={activeForecastPt.x}
                    x2={activeForecastPt.x}
                    y1={activeForecastPt.yBase}
                    y2={activeForecastPt.yOpt}
                    stroke="#10B981"
                    strokeWidth={2.5}
                  />
                </>
              )}

              {forecastSvg.points.map((pt, idx) => {
                const showLabel =
                  idx === 0 ||
                  idx === forecastSvg.points.length - 1 ||
                  idx % 5 === 0;
                const isSelected =
                  activeForecastPt?.point.day_offset === pt.point.day_offset;
                return (
                  <g key={pt.point.day_offset}>
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={forecastSvg.height - 6}
                        textAnchor="middle"
                        className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono"
                      >
                        {pt.point.date_label}
                      </text>
                    )}
                    {isSelected && (
                      <>
                        <circle
                          cx={pt.x}
                          cy={pt.yBase}
                          r={3.5}
                          className="fill-neutral-400 stroke-white dark:stroke-[#141923]"
                          strokeWidth={1.5}
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.yOpt}
                          r={4.5}
                          className="fill-emerald-500 stroke-white dark:stroke-[#141923]"
                          strokeWidth={1.75}
                        />
                      </>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-[11px]">
              <div className="flex flex-wrap items-center gap-4 text-neutral-600 dark:text-neutral-400 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-neutral-400 inline-block" />
                  Unoptimized Baseline
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-500 inline-block" />
                  AI-Optimized Trajectory
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-xs bg-emerald-500/25 border border-emerald-500/40 inline-block" />
                  Shaded Savings Gap
                </span>
                {pinnedIdx !== null && (
                  <button
                    type="button"
                    onClick={() => setPinnedIdx(null)}
                    className="inline-flex items-center gap-1 text-[#2B4C7E] dark:text-[#7BA6E0] font-medium hover:underline cursor-pointer"
                  >
                    <Pin className="w-3 h-3" />
                    <span>Unpin {forecastSvg.points[pinnedIdx]?.point.date_label}</span>
                  </button>
                )}
              </div>

              {activeForecastPt && (
                <div className="font-mono text-neutral-700 dark:text-neutral-300 tabular-nums">
                  {activeForecastPt.point.date_label}: Baseline{' '}
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {formatUsd(activeForecastPt.point.baseline_spend_usd)}
                  </span>{' '}
                  · Optimized{' '}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatUsd(activeForecastPt.point.ai_optimized_spend_usd)}
                  </span>{' '}
                  · Gap Saved{' '}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatUsd(activeForecastPt.point.cumulative_savings_usd)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right 4 Cols: ROI Summary + Budget Variance Alerts */}
      <div className="lg:col-span-4 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between gap-3.5">
        <div>
          <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
            ROI Breakdown &amp; Budget Alerts
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Realized vs. pending optimization potential and active variance thresholds
          </p>
        </div>

        {/* Realized vs Pending ROI Split */}
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">
              Realized Monthly Savings
            </span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatUsd(roiSummary.realized_savings_usd)}/mo
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-500 dark:text-neutral-400">
              Pending Pipeline Potential
            </span>
            <span className="font-mono font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums">
              {formatUsd(roiSummary.pending_potential_usd)}/mo
            </span>
          </div>
          <div className="flex items-center justify-between text-xs pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <span className="text-neutral-500 dark:text-neutral-400">
              Net Annualized ROI · Payback
            </span>
            <span className="font-mono font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
              {roiSummary.net_roi_pct}% · {roiSummary.avg_payback_months} mo
            </span>
          </div>

          {/* Per-agent Contribution List */}
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1.5">
            {categoryRoiBreakdown.map((item) => (
              <div
                key={item.source_agent}
                className="flex items-center justify-between text-[11px]"
              >
                <span className="text-neutral-600 dark:text-neutral-300 truncate pr-2">
                  <span className="font-mono font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] mr-1.5">
                    {item.source_agent}
                  </span>
                  {item.category}
                </span>
                <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums shrink-0">
                  {formatUsd(item.monthly_savings_usd)} ({item.share_pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Budget Alerts List */}
        <div className="space-y-2 flex-1">
          <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Budget Variance Alerts ({budgetAlerts.length})
          </div>
          {budgetAlerts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-3 text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All OPEX categories are operating within budget limits.</span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {budgetAlerts.slice(0, 4).map((alert) => (
                <div
                  key={alert.alert_id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/30 p-2.5 text-[11px] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-neutral-100">
                      <AlertTriangle
                        className={`w-3 h-3 shrink-0 ${
                          alert.severity === 'CRITICAL' || alert.severity === 'HIGH'
                            ? 'text-rose-600'
                            : 'text-amber-600'
                        }`}
                      />
                      <span>
                        {formatBuildingName(alert.facility_id)} · {alert.category}
                      </span>
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        alert.variance_pct > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {alert.variance_pct > 0
                        ? `+${alert.variance_pct}%`
                        : `${alert.variance_pct}%`}
                    </span>
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300 leading-snug">
                    {alert.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
