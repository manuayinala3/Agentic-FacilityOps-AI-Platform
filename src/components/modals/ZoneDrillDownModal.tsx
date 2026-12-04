import { AlertTriangle, Bot, CheckCircle2, X } from 'lucide-react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

export function ZoneDrillDownModal() {
  const {
    drillDownZone,
    closeZoneDrillDown,
    remediateAnomaly,
    anomalyResolved,
    askFacilityAnalyst,
  } = useEnergyDashboard();

  if (!drillDownZone) return null;

  const isCritical =
    drillDownZone.terminal === 'VAV-B-04' && !anomalyResolved;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Room Cooling Details"
    >
      <div className="fixed inset-0" onClick={closeZoneDrillDown} />

      <div className="relative z-10 w-full max-w-lg rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] shadow-elevated overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                  isCritical
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isCritical
                  ? 'Needs Attention'
                  : anomalyResolved && drillDownZone.terminal === 'VAV-B-04'
                  ? 'Fixed'
                  : drillDownZone.status}
              </span>
              <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                Unit: {drillDownZone.terminal}
              </span>
            </div>
            <h2 className="mt-1 font-display font-semibold text-lg text-neutral-900 dark:text-neutral-100">
              {drillDownZone.zoneName}
            </h2>
          </div>

          <button
            type="button"
            onClick={closeZoneDrillDown}
            aria-label="Close window"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Metric Boxes */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Temperature', value: drillDownZone.temp },
              { label: 'Humidity', value: drillDownZone.humidity },
              { label: 'Air Flow', value: drillDownZone.airflow },
              { label: 'Cooling Valve', value: drillDownZone.valve },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3"
              >
                <div className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                  {m.label}
                </div>
                <div className="mt-1 font-mono font-semibold text-xs text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* What the System Found */}
          <div
            className={`rounded-lg border p-3.5 flex items-start gap-2.5 ${
              isCritical
                ? 'border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/25'
                : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20'
            }`}
          >
            {isCritical ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                What the System Found
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                {isCritical
                  ? 'The cooling valve in Zone B (VAV-B-04) is stuck 88% open, blowing too much cold air and wasting 18% extra power. Lowering the cooling by 12% will fix this right away.'
                  : `Unit ${drillDownZone.terminal} is running normally and keeping the area comfortable (${drillDownZone.kw}).`}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                closeZoneDrillDown();
                void askFacilityAnalyst(
                  `Check ${drillDownZone.zoneName} (${drillDownZone.terminal}, ${drillDownZone.kw}, valve ${drillDownZone.valve}) and suggest simple ways to save electricity.`,
                  true
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-neutral-800 dark:text-neutral-200 text-xs font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <span>Ask AI Helper</span>
            </button>

            <button
              type="button"
              onClick={() => {
                remediateAnomaly(drillDownZone.zoneName);
                closeZoneDrillDown();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <span>Lower Cooling 12%</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
