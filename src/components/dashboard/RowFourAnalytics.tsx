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

  const allHeatmapVals = heatmapRows.flatMap((r) => r.hourly_consumption_kwh);
  const maxHeatKwh = Math.max(40, ...allHeatmapVals);
  const minHeatKwh = Math.min(5, ...allHeatmapVals);

  const getHeatCellClass = (kwh: number) => {
    const ratio = (kwh - minHeatKwh) / Math.max(1, maxHeatKwh - minHeatKwh);
    if (ratio >= 0.82) return 'bg-rose-600 text-white';
    if (ratio >= 0.62) return 'bg-amber-500 text-neutral-950';
    if (ratio >= 0.42) return 'bg-[#2B4C7E] text-white';
    if (ratio >= 0.22) return 'bg-slate-200 dark:bg-slate-700 text-neutral-800 dark:text-neutral-200';
    return 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-400';
  };

  return (
    <section>
      <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <span>168-Hour Power Intensity Heatmap ({activeBuildingMeta.shortName})</span>
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Weekday afternoon cooling peaks and nighttime baseline drift across weekly hours
            </p>
          </div>
          {hoveredCell ? (
            <span className="font-mono text-xs font-medium px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100">
              {hoveredCell.day.slice(0, 3)} {String(hoveredCell.hour).padStart(2, '0')}:00 ·{' '}
              {Math.round(hoveredCell.kwh * 4)} kW (₹
              {Math.round(hoveredCell.kwh * 4 * 8.5).toLocaleString('en-IN')}/hr)
            </span>
          ) : (
            <span className="font-mono text-[11px] text-neutral-400">
              Hover any cell to inspect load &amp; cost
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[600px] space-y-1.5">
            <div className="grid grid-cols-[72px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] font-mono text-neutral-400 pb-0.5">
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
                <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300 truncate">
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
                    className={`h-6 rounded-[3px] text-[8px] font-mono transition-opacity hover:opacity-80 cursor-pointer ${getHeatCellClass(
                      kwh
                    )}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-neutral-200 dark:bg-neutral-800" />
              Low Night Base
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-700" />
              Morning Ramp
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#2B4C7E]" />
              Workday Normal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
              Afternoon Peak
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
              High Alert Load
            </span>
          </div>
          <span className="font-mono text-[10px]">168 Weekly Hour Slots</span>
        </div>
      </div>
    </section>
  );
}
