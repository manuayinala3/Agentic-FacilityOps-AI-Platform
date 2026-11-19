import { CheckCircle2, ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import type { HealthDistributionStats, HealthTier } from '../../types/maintenance';

interface AssetHealthDistributionProps {
  distribution: HealthDistributionStats;
  totalAssets: number;
  selectedTier: 'ALL' | HealthTier;
  onSelectTier: (tier: 'ALL' | HealthTier) => void;
}

export function AssetHealthDistribution({
  distribution,
  totalAssets,
  selectedTier,
  onSelectTier,
}: AssetHealthDistributionProps) {
  const tiers: {
    tier: HealthTier;
    label: string;
    range: string;
    count: number;
    pct: number;
    barClass: string;
    textClass: string;
    icon: typeof CheckCircle2;
  }[] = [
    {
      tier: 'Excellent',
      label: 'Excellent',
      range: '90–100',
      count: distribution.excellent_count,
      pct: distribution.excellent_pct,
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      icon: ShieldCheck,
    },
    {
      tier: 'Good',
      label: 'Good',
      range: '75–89',
      count: distribution.good_count,
      pct: distribution.good_pct,
      barClass: 'bg-royalBlue',
      textClass: 'text-royalBlue dark:text-blue-400',
      icon: CheckCircle2,
    },
    {
      tier: 'Warning',
      label: 'Warning',
      range: '50–74',
      count: distribution.warning_count,
      pct: distribution.warning_pct,
      barClass: 'bg-amber-500',
      textClass: 'text-amber-600 dark:text-amber-400',
      icon: TriangleAlert,
    },
    {
      tier: 'Critical',
      label: 'Critical',
      range: '< 50',
      count: distribution.critical_count,
      pct: distribution.critical_pct,
      barClass: 'bg-roseRed',
      textClass: 'text-roseRed dark:text-rose-400',
      icon: ShieldAlert,
    },
  ];

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Fleet Health Tier Distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any tier below to filter the asset fleet grid ({totalAssets} units)
            </p>
          </div>
          {selectedTier !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectTier('ALL')}
              className="text-xs font-semibold text-royalBlue dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show All
            </button>
          )}
        </div>

        {/* Stacked Distribution Bar */}
        <div
          className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-nocCardElevated overflow-hidden flex my-4"
          role="img"
          aria-label="Asset health tier breakdown bar"
        >
          {tiers.map((item) =>
            item.pct > 0 ? (
              <button
                key={item.tier}
                type="button"
                title={`${item.label}: ${item.count} units (${item.pct}%)`}
                onClick={() =>
                  onSelectTier(selectedTier === item.tier ? 'ALL' : item.tier)
                }
                style={{ width: `${item.pct}%` }}
                className={`${item.barClass} h-full transition-opacity hover:opacity-85 cursor-pointer border-r border-white/40 dark:border-nocCard/50 last:border-r-0`}
              />
            ) : null
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-1">
        {tiers.map((item) => {
          const Icon = item.icon;
          const isSelected = selectedTier === item.tier;
          return (
            <button
              key={item.tier}
              type="button"
              onClick={() => onSelectTier(isSelected ? 'ALL' : item.tier)}
              className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                isSelected
                  ? 'border-royalBlue bg-blue-50/60 dark:bg-blue-950/30 dark:border-blue-500'
                  : 'border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 hover:bg-slate-100/80 dark:hover:bg-nocCardElevated'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${item.textClass}`}>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                  {item.range}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-display font-bold text-lg text-slateDark dark:text-white tabular-nums">
                  {item.count}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {item.pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
