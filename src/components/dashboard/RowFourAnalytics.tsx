import {
  Calendar,
  Database,
  Layers,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

interface HeatmapRow {
  day: string;
  hourly_consumption_kwh: number[];
}

interface ForecastPoint {
  timestamp: string;
  predicted_electricity_kwh: number;
  predicted_hvac_kwh: number;
  confidence_lower_kwh: number;
  confidence_upper_kwh: number;
}

export function RowFourAnalytics() {
  const {
    themeMode,
    activeBuildingId,
    activeBuildingMeta,
  } = useEnergyDashboard();

  const [heatmapRows, setHeatmapRows] = useState<HeatmapRow[]>([]);
  const [forecastPoints, setForecastPoints] = useState<ForecastPoint[]>([]);
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: number;
    kwh: number;
  } | null>(null);
  const [selectedForecastIdx, setSelectedForecastIdx] = useState<number>(12);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`/api/energy/heatmap?facility_id=${activeBuildingId}`).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`/api/energy/forecast?facility_id=${activeBuildingId}&hours=24`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(
        ([hmData, fcData]: [
          { heatmap?: HeatmapRow[] } | null,
          { forecast?: ForecastPoint[] } | null,
        ]) => {
          if (cancelled) return;
          if (hmData && Array.isArray(hmData.heatmap)) {
            setHeatmapRows(hmData.heatmap);
          }
          if (fcData && Array.isArray(fcData.forecast)) {
            // Sample 24 hourly points from the 96 15-min forecast points
            const hourly = fcData.forecast.filter((_, i) => i % 4 === 0).slice(0, 24);
            setForecastPoints(hourly);
          }
        }
      )
      .catch(() => {
        // ignore transient error
      });

    return () => {
      cancelled = true;
    };
  }, [activeBuildingId]);

  // Heatmap color helper
  const allHeatmapVals = heatmapRows.flatMap((r) => r.hourly_consumption_kwh);
  const maxHeatKwh = Math.max(40, ...allHeatmapVals);
  const minHeatKwh = Math.min(5, ...allHeatmapVals);

  const getHeatCellClass = (kwh: number) => {
    const ratio = (kwh - minHeatKwh) / Math.max(1, maxHeatKwh - minHeatKwh);
    if (ratio >= 0.82) return 'bg-rose-500 dark:bg-rose-600 text-white';
    if (ratio >= 0.62) return 'bg-amber-400 dark:bg-amber-500 text-slate-950';
    if (ratio >= 0.42) return 'bg-blue-500 dark:bg-blue-600 text-white';
    if (ratio >= 0.22) return 'bg-sky-200 dark:bg-sky-900/70 text-slate-800 dark:text-sky-200';
    return 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300';
  };

  // Forecast SVG geometry
  const fcW = 620;
  const fcH = 210;
  const fcPadL = 40;
  const fcPadR = 14;
  const fcPadT = 16;
  const fcPadB = 26;
  const fcPlotW = fcW - fcPadL - fcPadR;
  const fcPlotH = fcH - fcPadT - fcPadB;

  const fcMax = Math.max(
    60,
    ...forecastPoints.map((p) => p.confidence_upper_kwh * 4)
  );
  const getFcX = (idx: number) =>
    fcPadL + (idx / Math.max(1, forecastPoints.length - 1)) * fcPlotW;
  const getFcY = (kwVal: number) =>
    fcPadT + fcPlotH - (kwVal / fcMax) * fcPlotH;

  const fcUpperPts = forecastPoints.map((p, idx) => ({
    x: getFcX(idx),
    y: getFcY(p.confidence_upper_kwh * 4),
  }));
  const fcLowerPts = forecastPoints.map((p, idx) => ({
    x: getFcX(idx),
    y: getFcY(p.confidence_lower_kwh * 4),
  }));
  const fcPredPts = forecastPoints.map((p, idx) => ({
    x: getFcX(idx),
    y: getFcY(p.predicted_electricity_kwh * 4),
    kw: Math.round(p.predicted_electricity_kwh * 4),
    hvacKw: Math.round(p.predicted_hvac_kwh * 4),
    lowKw: Math.round(p.confidence_lower_kwh * 4),
    highKw: Math.round(p.confidence_upper_kwh * 4),
    hourLabel: `${String(idx).padStart(2, '0')}:00`,
  }));

  const fcPredPath = fcPredPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const fcHvacPath = forecastPoints
    .map((p, i) => {
      const x = getFcX(i);
      const y = getFcY(p.predicted_hvac_kwh * 4);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  const fcBandPath =
    fcUpperPts.length > 1
      ? `${fcUpperPts
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')} ${[...fcLowerPts]
          .reverse()
          .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ')} Z`
      : '';

  const activeFcPoint = fcPredPts[selectedForecastIdx] || fcPredPts[0];

  return (
    <section className="space-y-6">
      {/* Row Header: Visual Analytics Guide */}
      <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-nocBorder">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-royalBlue dark:text-blue-400" />
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Multi-Dimensional Telemetry Graphics — {activeBuildingMeta.shortName}
              </h2>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-royalBlue dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-md">
                <Database className="w-3 h-3" />
                Real 14-Day SQLite Analytics
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Weekly load patterns and forward demand outlook: (1) 7-Day × 24-Hour Intensity Heatmap
              and (2) Next 24-Hour Forecast Confidence Band
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          {/* Graphic 1: 7-Day x 24-Hour Energy Intensity Heatmap Matrix (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="font-display font-bold text-sm text-slateDark dark:text-white flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-royalBlue dark:text-blue-400" />
                    <span>1. 7-Day × 24-Hour Power Intensity Heatmap ({activeBuildingMeta.shortName})</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Spots weekday afternoon cooling peaks and nighttime HVAC baseline drift across
                    all 168 weekly hours
                  </p>
                </div>
                {hoveredCell ? (
                  <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-nocCardElevated text-slateDark dark:text-white">
                    {hoveredCell.day.slice(0, 3)} {String(hoveredCell.hour).padStart(2, '0')}:00 ·{' '}
                    {Math.round(hoveredCell.kwh * 4)} kW (₹
                    {Math.round(hoveredCell.kwh * 4 * 8.5).toLocaleString('en-IN')}/hr)
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-slate-400">
                    Hover any hour cell to inspect load &amp; ₹ cost
                  </span>
                )}
              </div>

              {/* Heatmap Grid */}
              <div className="overflow-x-auto">
                <div className="min-w-[520px] space-y-1">
                  {/* Hour Header */}
                  <div className="grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-1 text-[9px] font-mono text-slate-400 pb-0.5">
                    <span>Day / Hr</span>
                    {Array.from({ length: 24 }, (_, h) => (
                      <span key={h} className="text-center">
                        {h % 3 === 0 ? String(h).padStart(2, '0') : ''}
                      </span>
                    ))}
                  </div>

                  {heatmapRows.map((row) => (
                    <div
                      key={row.day}
                      className="grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-1 items-center"
                    >
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        {row.day.slice(0, 3)}
                      </span>
                      {row.hourly_consumption_kwh.map((kwh, hIdx) => (
                        <button
                          key={`${row.day}-${hIdx}`}
                          type="button"
                          onMouseEnter={() =>
                            setHoveredCell({ day: row.day, hour: hIdx, kwh })
                          }
                          onClick={() =>
                            setHoveredCell({ day: row.day, hour: hIdx, kwh })
                          }
                          title={`${row.day} ${String(hIdx).padStart(2, '0')}:00 — ${Math.round(
                            kwh * 4
                          )} kW`}
                          className={`h-5 rounded-xs text-[8px] font-mono transition-transform hover:scale-110 cursor-pointer ${getHeatCellClass(
                            kwh
                          )}`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Heatmap Legend */}
            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-900" />
                  Low Night Base
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-300 dark:bg-sky-800" />
                  Morning Ramp
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
                  Workday Normal
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
                  Afternoon Peak
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                  High Alert Load
                </span>
              </div>
              <span className="font-mono">168 Weekly Hour Slots (SQLite)</span>
            </div>
          </div>

          {/* Graphic 2: 24-Hour AI Forecast with Confidence Interval Band (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-nocBorder pt-4 lg:pt-0 lg:pl-6">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-slateDark dark:text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    <span>2. Next 24-Hour Demand Forecast &amp; ±12% Band</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Predicted total kW and HVAC load with shaded confidence bounds
                  </p>
                </div>
                {activeFcPoint && (
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                    +{activeFcPoint.hourLabel}: {activeFcPoint.kw} kW
                  </span>
                )}
              </div>

              <svg
                viewBox={`0 0 ${fcW} ${fcH}`}
                className="w-full h-44 overflow-visible select-none"
                role="img"
                aria-label="24-Hour Energy Forecast with Confidence Band"
              >
                {[0, Math.round(fcMax / 2), Math.round(fcMax)].map((tick) => {
                  const y = getFcY(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={fcPadL}
                        x2={fcW - fcPadR}
                        y1={y}
                        y2={y}
                        stroke={themeMode === 'dark' ? '#1E293B' : '#E2E8F0'}
                        strokeDasharray="3 3"
                      />
                      <text
                        x={fcPadL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[9px] font-mono"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Confidence Interval Shaded Band */}
                {fcBandPath && (
                  <path
                    d={fcBandPath}
                    fill={themeMode === 'dark' ? 'rgba(124, 58, 237, 0.22)' : 'rgba(124, 58, 237, 0.14)'}
                  />
                )}

                {/* Predicted HVAC Sub-Curve */}
                {fcHvacPath && (
                  <path
                    d={fcHvacPath}
                    fill="none"
                    stroke="#0D9488"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                  />
                )}

                {/* Predicted Total Demand Curve */}
                {fcPredPath && (
                  <path
                    d={fcPredPath}
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}

                {fcPredPts.map((pt, idx) => (
                  <g
                    key={idx}
                    onClick={() => setSelectedForecastIdx(idx)}
                    className="cursor-pointer"
                  >
                    <circle cx={pt.x} cy={pt.y} r="7" fill="transparent" />
                    {(idx % 4 === 0 || idx === selectedForecastIdx) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={idx === selectedForecastIdx ? 4.5 : 2.5}
                        fill={idx === selectedForecastIdx ? '#7C3AED' : '#FFFFFF'}
                        stroke="#7C3AED"
                        strokeWidth="1.8"
                      />
                    )}
                    {idx % 6 === 0 && (
                      <text
                        x={pt.x}
                        y={fcH - 6}
                        textAnchor="middle"
                        className="fill-slate-400 text-[9px] font-mono"
                      >
                        +{idx}h
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </div>

            {activeFcPoint && (
              <div className="mt-2 pt-2.5 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                <span>
                  Range: {activeFcPoint.lowKw}–{activeFcPoint.highKw} kW
                </span>
                <span className="text-tealAccent dark:text-teal-400 font-semibold">
                  HVAC Forecast: {activeFcPoint.hvacKw} kW
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  Est: ₹{Math.round(activeFcPoint.kw * 8.5).toLocaleString('en-IN')}/hr
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
