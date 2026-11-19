import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import type { MaintenanceAsset } from '../../types/maintenance';

interface FailureRiskTimelineProps {
  assets: MaintenanceAsset[];
  onInspectAsset: (assetId: string) => void;
  showBuildingLabel?: boolean;
}

const BUILDING_SHORT_MAP: Record<string, string> = {
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

function formatRul(hours: number): string {
  if (hours < 48) return `${hours}h remaining`;
  const days = Math.round(hours / 24);
  if (days <= 90) return `${days}d (${hours}h)`;
  return `> 90 days`;
}

export function FailureRiskTimeline({
  assets,
  onInspectAsset,
  showBuildingLabel = false,
}: FailureRiskTimelineProps) {
  const sorted = [...assets]
    .sort((a, b) => a.predicted_failure_hours - b.predicted_failure_hours)
    .slice(0, 6);

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors flex flex-col">
      <div className="mb-3">
        <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
          Failure Risk &amp; RUL Horizon
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Equipment sorted by shortest Remaining Useful Life (RUL)
        </p>
      </div>

      {sorted.length === 0 ? (
        <div className="flex-1 rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-6 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          No assets found for this building.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {sorted.map((asset) => {
            const isCritical = asset.health_tier === 'Critical';
            const isWarning = asset.health_tier === 'Warning';
            const urgencyPct = Math.max(
              8,
              Math.min(100, Math.round((1 - Math.min(asset.predicted_failure_hours, 720) / 720) * 100))
            );

            return (
              <button
                key={asset.asset_id}
                type="button"
                onClick={() => onInspectAsset(asset.asset_id)}
                className="w-full py-2.5 text-left hover:bg-slate-50/80 dark:hover:bg-nocCardElevated/50 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    {isCritical ? (
                      <AlertTriangle className="w-4 h-4 text-roseRed shrink-0" />
                    ) : isWarning ? (
                      <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slateDark dark:text-white truncate">
                        {asset.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {showBuildingLabel
                          ? `${BUILDING_SHORT_MAP[asset.facility_id] || asset.facility_id} · `
                          : ''}
                        {asset.asset_type} · {asset.vibration_mm_s.toFixed(2)} mm/s ·{' '}
                        {asset.temp_c.toFixed(1)}°C
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        isCritical
                          ? 'text-roseRed dark:text-rose-400'
                          : isWarning
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatRul(asset.predicted_failure_hours)}
                    </span>
                    <div className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                      Health {asset.health_score}/100
                    </div>
                  </div>
                </div>

                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-nocCardElevated overflow-hidden">
                  <div
                    style={{ width: `${urgencyPct}%` }}
                    className={`h-full rounded-full ${
                      isCritical
                        ? 'bg-roseRed'
                        : isWarning
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
