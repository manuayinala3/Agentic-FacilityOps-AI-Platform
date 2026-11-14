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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Room Cooling Details"
    >
      <div className="fixed inset-0" onClick={closeZoneDrillDown} />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-nocBorder flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  isCritical
                    ? 'bg-rose-100 dark:bg-rose-950 text-roseRed dark:text-rose-300'
                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isCritical
                  ? 'Needs Attention'
                  : anomalyResolved && drillDownZone.terminal === 'VAV-B-04'
                  ? 'Fixed'
                  : drillDownZone.status}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                Unit: {drillDownZone.terminal}
              </span>
            </div>
            <h2 className="mt-1 font-display font-bold text-lg text-slateDark dark:text-white">
              {drillDownZone.zoneName}
            </h2>
          </div>

          <button
            type="button"
            onClick={closeZoneDrillDown}
            aria-label="Close window"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated cursor-pointer"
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
                className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated p-3"
              >
                <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {m.label}
                </div>
                <div className="mt-1 font-mono font-bold text-xs text-slateDark dark:text-white tabular-nums">
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* What the System Found */}
          <div
            className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${
              isCritical
                ? 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/35'
                : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30'
            }`}
          >
            {isCritical ? (
              <AlertTriangle className="w-4 h-4 text-roseRed dark:text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-xs font-bold text-slateDark dark:text-white">
                What the System Found
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-100 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Ask AI Helper</span>
            </button>

            <button
              type="button"
              onClick={() => {
                remediateAnomaly(drillDownZone.zoneName);
                closeZoneDrillDown();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <span>Lower Cooling 12%</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
