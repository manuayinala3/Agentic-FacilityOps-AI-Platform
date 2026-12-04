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
      barClass: 'bg-emerald-600',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      icon: ShieldCheck,
    },
    {
      tier: 'Good',
      label: 'Good',
      range: '75–89',
      count: distribution.good_count,
      pct: distribution.good_pct,
      barClass: 'bg-[#2B4C7E]',
      textClass: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
      icon: CheckCircle2,
    },
    {
      tier: 'Warning',
      label: 'Warning',
      range: '50–74',
      count: distribution.warning_count,
      pct: distribution.warning_pct,
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-400',
      icon: TriangleAlert,
    },
    {
      tier: 'Critical',
      label: 'Critical',
      range: '< 50',
      count: distribution.critical_count,
      pct: distribution.critical_pct,
      barClass: 'bg-rose-600',
      textClass: 'text-rose-700 dark:text-rose-400',
      icon: ShieldAlert,
    },
  ];

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Fleet Health Tier Distribution
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Click any tier below to filter the asset fleet ({totalAssets} units)
            </p>
          </div>
          {selectedTier !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectTier('ALL')}
              className="text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Show All
            </button>
          )}
        </div>

        <div
          className="h-2.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden flex my-4"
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
                className={`${item.barClass} h-full transition-opacity hover:opacity-85 cursor-pointer border-r border-white/60 dark:border-[#141923] last:border-r-0`}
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
              className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#2B4C7E] bg-[#2B4C7E]/[0.04] dark:bg-[#2B4C7E]/15'
                  : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 hover:border-neutral-300 dark:hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${item.textClass}`}>
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono text-[10px] text-neutral-400">
                  {item.range}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-display font-bold text-lg text-neutral-900 dark:text-neutral-100 tabular-nums">
                  {item.count}
                </span>
                <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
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
