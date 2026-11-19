import { useEffect, useMemo, useState } from 'react';
import { Activity, ExternalLink, Thermometer } from 'lucide-react';
import type { MaintenanceAsset, SensorReadingRecord } from '../../types/maintenance';

interface DegradationTrendChartProps {
  assets: MaintenanceAsset[];
  selectedAssetId: string;
  onSelectAssetId: (assetId: string) => void;
  onInspectAsset: (assetId: string) => void;
  showBuildingLabel?: boolean;
}

const BUILDING_SHORT_MAP: Record<string, string> = {
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

export function DegradationTrendChart({
  assets,
  selectedAssetId,
  onSelectAssetId,
  onInspectAsset,
  showBuildingLabel = false,
}: DegradationTrendChartProps) {
  const [readings, setReadings] = useState<SensorReadingRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [metric, setMetric] = useState<'vibration' | 'temperature'>('vibration');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeAsset = useMemo(
    () => assets.find((a) => a.asset_id === selectedAssetId) ?? assets[0] ?? null,
    [assets, selectedAssetId]
  );

  useEffect(() => {
    if (!activeAsset) {
      setReadings([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/m2/assets/${encodeURIComponent(activeAsset.asset_id)}/history?limit=336`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load history'))))
      .then((data: { readings?: SensorReadingRecord[] }) => {
        if (!cancelled) {
          setReadings(Array.isArray(data.readings) ? data.readings : []);
          setHoverIdx(null);
        }
      })
      .catch(() => {
        if (!cancelled) setReadings([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeAsset?.asset_id]);

  // Downsample 336 hourly points to ~56 clean points (every 6h) for crisp trend rendering
  const chartPoints = useMemo(() => {
    if (readings.length <= 60) return readings;
    const step = Math.ceil(readings.length / 56);
    const sampled: SensorReadingRecord[] = [];
    for (let i = 0; i < readings.length; i += step) {
      sampled.push(readings[i]);
    }
    if (sampled[sampled.length - 1] !== readings[readings.length - 1]) {
      sampled.push(readings[readings.length - 1]);
    }
    return sampled;
  }, [readings]);

  const width = 760;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const values = chartPoints.map((p) =>
    metric === 'vibration' ? p.vibration_mm_s : p.temp_c
  );
  const maxVal =
    metric === 'vibration'
      ? Math.max(5.4, ...values, 0)
      : Math.max(70, ...values, 0) * 1.1;
  const minVal = metric === 'vibration' ? 0 : Math.max(0, Math.min(...values, 10) - 5);
  const range = Math.max(1, maxVal - minVal);

  const getX = (idx: number) => {
    if (chartPoints.length <= 1) return pad.left + plotW / 2;
    return pad.left + (idx / (chartPoints.length - 1)) * plotW;
  };
  const getY = (val: number) =>
    pad.top + plotH - ((val - minVal) / range) * plotH;

  const polylinePoints = chartPoints
    .map((p, idx) => `${getX(idx).toFixed(1)},${getY(metric === 'vibration' ? p.vibration_mm_s : p.temp_c).toFixed(1)}`)
    .join(' ');

  const areaPath =
    chartPoints.length > 1
      ? `M ${getX(0).toFixed(1)},${(pad.top + plotH).toFixed(1)} L ${polylinePoints
          .split(' ')
          .join(' L ')} L ${getX(chartPoints.length - 1).toFixed(1)},${(
          pad.top + plotH
        ).toFixed(1)} Z`
      : '';

  const hoveredPoint =
    hoverIdx !== null && chartPoints[hoverIdx] ? chartPoints[hoverIdx] : null;

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
            14-Day Asset Degradation Trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeAsset
              ? `${
                  showBuildingLabel
                    ? `${BUILDING_SHORT_MAP[activeAsset.facility_id] || activeAsset.facility_id} · `
                    : ''
                }${activeAsset.name} · ${activeAsset.location} · Current Health ${activeAsset.health_score}/100`
              : 'Select an asset to view sensor progression'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select asset for degradation trend"
            value={activeAsset?.asset_id || ''}
            onChange={(e) => onSelectAssetId(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated px-2.5 py-1.5 text-xs font-semibold text-slateDark dark:text-white max-w-[260px]"
          >
            {assets.map((a) => (
              <option key={a.asset_id} value={a.asset_id}>
                {showBuildingLabel
                  ? `${BUILDING_SHORT_MAP[a.facility_id] || a.facility_id} · `
                  : ''}
                {a.name} ({a.health_score}/100)
              </option>
            ))}
          </select>

          <div className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-0.5 rounded-lg border border-slate-200/70 dark:border-nocBorder">
            <button
              type="button"
              onClick={() => setMetric('vibration')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                metric === 'vibration'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Vibration</span>
            </button>
            <button
              type="button"
              onClick={() => setMetric('temperature')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                metric === 'temperature'
                  ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Thermometer className="w-3.5 h-3.5" />
              <span>Thermal</span>
            </button>
          </div>

          {activeAsset && (
            <button
              type="button"
              onClick={() => onInspectAsset(activeAsset.asset_id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder hover:bg-slate-50 dark:hover:bg-nocCardElevated text-xs font-semibold text-royalBlue dark:text-blue-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Inspect</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-[240px] rounded-xl bg-slate-50 dark:bg-nocCardElevated/40 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          Loading 14-day telemetry stream...
        </div>
      ) : chartPoints.length === 0 ? (
        <div className="h-[240px] rounded-xl border border-dashed border-slate-200 dark:border-nocBorder flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          No telemetry readings available for this asset.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label="14-day asset sensor trend"
          >
            <defs>
              <linearGradient id="m2TrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={metric === 'vibration' ? '#2563EB' : '#F59E0B'}
                  stopOpacity="0.22"
                />
                <stop
                  offset="100%"
                  stopColor={metric === 'vibration' ? '#2563EB' : '#F59E0B'}
                  stopOpacity="0.01"
                />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const val = minVal + frac * range;
              const y = getY(val);
              return (
                <g key={frac}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                  >
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* ISO 10816 Warning / Critical threshold lines for Vibration */}
            {metric === 'vibration' && (
              <>
                <line
                  x1={pad.left}
                  y1={getY(2.8)}
                  x2={width - pad.right}
                  y2={getY(2.8)}
                  stroke="#F59E0B"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <text
                  x={width - pad.right - 4}
                  y={getY(2.8) - 4}
                  textAnchor="end"
                  className="fill-amber-600 dark:fill-amber-400 text-[10px] font-mono font-semibold"
                >
                  ISO Warning (2.8 mm/s)
                </text>

                <line
                  x1={pad.left}
                  y1={getY(4.5)}
                  x2={width - pad.right}
                  y2={getY(4.5)}
                  stroke="#E11D48"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <text
                  x={width - pad.right - 4}
                  y={getY(4.5) - 4}
                  textAnchor="end"
                  className="fill-roseRed dark:fill-rose-400 text-[10px] font-mono font-semibold"
                >
                  ISO Critical (4.5 mm/s)
                </text>
              </>
            )}

            {/* Area & Trend Line */}
            {areaPath && <path d={areaPath} fill="url(#m2TrendAreaGrad)" />}
            <polyline
              fill="none"
              stroke={metric === 'vibration' ? '#2563EB' : '#F59E0B'}
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />

            {/* Anomaly highlights & interactive hover columns */}
            {chartPoints.map((p, idx) => {
              const cx = getX(idx);
              const cy = getY(metric === 'vibration' ? p.vibration_mm_s : p.temp_c);
              const isAnomaly = p.is_anomaly === 1;
              return (
                <g key={p.reading_id || idx}>
                  {isAnomaly && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={3.5}
                      fill="#E11D48"
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    />
                  )}
                  {hoverIdx === idx && (
                    <>
                      <line
                        x1={cx}
                        y1={pad.top}
                        x2={cx}
                        y2={pad.top + plotH}
                        stroke="currentColor"
                        className="text-slate-400 dark:text-slate-500"
                        strokeDasharray="2 2"
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={5}
                        fill={metric === 'vibration' ? '#2563EB' : '#F59E0B'}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </>
                  )}
                  <rect
                    x={cx - plotW / Math.max(chartPoints.length, 1) / 2}
                    y={pad.top}
                    width={plotW / Math.max(chartPoints.length, 1)}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                  />
                </g>
              );
            })}

            {/* X-axis day markers */}
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const idx = Math.min(
                chartPoints.length - 1,
                Math.round(frac * (chartPoints.length - 1))
              );
              const pt = chartPoints[idx];
              if (!pt) return null;
              return (
                <text
                  key={frac}
                  x={getX(idx)}
                  y={height - 8}
                  textAnchor={frac === 0 ? 'start' : frac === 1 ? 'end' : 'middle'}
                  className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                >
                  {pt.timestamp.slice(5, 10)}
                </text>
              );
            })}
          </svg>

          {hoveredPoint && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-nocCardElevated border border-slate-200/80 dark:border-nocBorder px-3 py-1.5 text-[11px] font-mono">
              <span className="text-slate-600 dark:text-slate-300">
                {hoveredPoint.timestamp.slice(0, 16).replace('T', ' ')}
              </span>
              <span className="text-slateDark dark:text-white font-semibold tabular-nums">
                Vib: {hoveredPoint.vibration_mm_s.toFixed(2)} mm/s · Temp:{' '}
                {hoveredPoint.temp_c.toFixed(1)} °C · PSI: {hoveredPoint.pressure_psi.toFixed(1)}
              </span>
              {hoveredPoint.is_anomaly === 1 && (
                <span className="text-roseRed dark:text-rose-400 font-bold">
                  Anomaly: {hoveredPoint.anomaly_type || 'ISO Threshold Exceeded'}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
