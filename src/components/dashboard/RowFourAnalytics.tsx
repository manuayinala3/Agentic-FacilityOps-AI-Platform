import { Calendar } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

interface HeatmapRow {
  day: string;
  hourly_consumption_kwh: number[];
}

export function RowFourAnalytics() {
  const { activeBuildingId, activeBuildingMeta } = useEnergyDashboard();

  const [heatmapRows, setHeatmapRows] = useState<HeatmapRow[]>([]);
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: number;
    kwh: number;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/energy/heatmap?facility_id=${activeBuildingId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((hmData: { heatmap?: HeatmapRow[] } | null) => {
        if (!cancelled && hmData && Array.isArray(hmData.heatmap)) {
          setHeatmapRows(hmData.heatmap);
        }
      })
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

  return (
    <section className="space-y-6">
      <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-royalBlue dark:text-blue-400" />
              <span>Hour Power Intensity Heatmap ({activeBuildingMeta.shortName})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Spots weekday afternoon cooling peaks and nighttime HVAC baseline drift across all 168
              weekly hours
            </p>
          </div>
          {hoveredCell ? (
            <span className="font-mono text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-nocCardElevated text-slateDark dark:text-white">
              {hoveredCell.day.slice(0, 3)} {String(hoveredCell.hour).padStart(2, '0')}:00 ·{' '}
              {Math.round(hoveredCell.kwh * 4)} kW (₹
              {Math.round(hoveredCell.kwh * 4 * 8.5).toLocaleString('en-IN')}/hr)
            </span>
          ) : (
            <span className="font-mono text-[11px] text-slate-400">
              Hover any hour cell to inspect load &amp; ₹ cost
            </span>
          )}
        </div>

        {/* Full-Width Heatmap Grid */}
        <div className="overflow-x-auto">
          <div className="min-w-[600px] space-y-1.5">
            {/* Hour Header */}
            <div className="grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] font-mono text-slate-400 pb-0.5">
              <span>Day / Hr</span>
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="text-center">
                  {h % 2 === 0 ? String(h).padStart(2, '0') : ''}
                </span>
              ))}
            </div>

            {heatmapRows.map((row) => (
              <div
                key={row.day}
                className="grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-1 items-center"
              >
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                  {row.day.slice(0, 3)}
                </span>
                {row.hourly_consumption_kwh.map((kwh, hIdx) => (
                  <button
                    key={`${row.day}-${hIdx}`}
                    type="button"
                    onMouseEnter={() => setHoveredCell({ day: row.day, hour: hIdx, kwh })}
                    onClick={() => setHoveredCell({ day: row.day, hour: hIdx, kwh })}
                    title={`${row.day} ${String(hIdx).padStart(2, '0')}:00 — ${Math.round(
                      kwh * 4
                    )} kW`}
                    className={`h-6 rounded-xs text-[8px] font-mono transition-transform hover:scale-110 cursor-pointer ${getHeatCellClass(
                      kwh
                    )}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Heatmap Legend */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-900" />
              Low Night Base
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-300 dark:bg-sky-800" />
              Morning Ramp
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-500" />
              Workday Normal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
              Afternoon Peak
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
              High Alert Load
            </span>
          </div>
          <span className="font-mono text-[10px]">168 Weekly Hour Slots</span>
        </div>
      </div>
    </section>
  );
}

