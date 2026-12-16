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
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col">
      <div className="mb-3">
        <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
          Machines Most Likely to Need Repair
        </h2>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
          Sorted by shortest estimated time left before a breakdown
        </p>
      </div>

      {sorted.length === 0 ? (
        <div className="flex-1 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400">
          No machines found for this building.
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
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
                className="w-full py-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/40 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    {isCritical ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : isWarning ? (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        {asset.name}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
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
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        isCritical
                          ? 'text-rose-700 dark:text-rose-400'
                          : isWarning
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatRul(asset.predicted_failure_hours)}
                    </span>
                    <div className="font-mono text-[10px] text-neutral-400 tabular-nums">
                      Health {asset.health_score}/100
                    </div>
                  </div>
                </div>

                <div className="mt-1.5 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                  <div
                    style={{ width: `${urgencyPct}%` }}
                    className={`h-full rounded-full ${
                      isCritical
                        ? 'bg-rose-600'
                        : isWarning
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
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
