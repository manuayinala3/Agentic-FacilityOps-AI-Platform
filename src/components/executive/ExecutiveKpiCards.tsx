import {
  ArrowDownRight,
  BadgeDollarSign,
  Building2,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { M4OverviewKpis } from '../../types/costExecutive';

export type ExecutiveKpiTarget =
  | 'recommendations'
  | 'opex'
  | 'crossAgent'
  | 'vendors';

interface ExecutiveKpiCardsProps {
  kpis: M4OverviewKpis;
  buildingName: string;
  onSelectTarget?: (target: ExecutiveKpiTarget) => void;
}

function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function ExecutiveKpiCards({
  kpis,
  buildingName,
  onSelectTarget,
}: ExecutiveKpiCardsProps) {
  const complianceTone =
    kpis.budget_compliance_status === 'Under Budget' ||
    kpis.budget_compliance_status === 'On Track'
      ? 'text-emerald-700 dark:text-emerald-400'
      : kpis.budget_compliance_status === 'At Risk'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  const cards: Array<{
    target: ExecutiveKpiTarget;
    label: string;
    value: string;
    unit: string;
    detail: string;
    hint: string;
    icon: typeof BadgeDollarSign;
    tone: string;
  }> = [
    {
      target: 'recommendations',
      label: 'Monthly OPEX Savings',
      value: formatUsd(kpis.total_monthly_savings_usd),
      unit: `${kpis.cost_reduction_pct}% cut`,
      detail: `${buildingName} · ${formatUsd(kpis.annualized_savings_usd)}/yr annualized`,
      hint: 'Execute savings',
      icon: BadgeDollarSign,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      target: 'opex',
      label: 'Projected EOM vs Budget',
      value: formatUsd(kpis.total_projected_eom_usd),
      unit: `/ ${formatUsd(kpis.total_monthly_budget_usd)}`,
      detail: `${kpis.budget_compliance_status} · Variance ${
        kpis.budget_variance_pct > 0 ? '+' : ''
      }${kpis.budget_variance_pct}%`,
      hint: 'Inspect ledger',
      icon: Wallet,
      tone: complianceTone,
    },
    {
      target: 'crossAgent',
      label: 'Cross-Agent ROI (M1–M4)',
      value: `${kpis.cross_agent_roi_pct}%`,
      unit: `${formatUsd(kpis.peak_tariff_avoided_usd)}/mo tariff`,
      detail: `Health Score ${kpis.composite_facility_health_score}/100 across active agents`,
      hint: 'View matrix',
      icon: TrendingUp,
      tone: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
    },
    {
      target: 'vendors',
      label: 'Reclaimable Vendor Spend',
      value: formatUsd(kpis.reclaimable_vendor_usd),
      unit: '/ month',
      detail: `Spent ${formatUsd(kpis.total_actual_spend_usd)} MTD · Contract governance`,
      hint: 'Review contracts',
      icon:
        kpis.reclaimable_vendor_usd > 0 ? Building2 : ShieldCheck,
      tone:
        kpis.reclaimable_vendor_usd > 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  return (
    <section
      aria-label="Executive Cost and ROI Key Metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={() => onSelectTarget?.(card.target)}
            className="group text-left bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 hover:border-[#2B4C7E]/50 dark:hover:border-[#7BA6E0]/50 p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4C7E]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {card.label}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1.5 flex-wrap">
                  <span className="font-display font-semibold text-2xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                    {card.value}
                  </span>
                  <span className="font-mono text-xs font-normal text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {card.unit}
                  </span>
                </div>
              </div>
              <span
                className={`w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 ${card.tone} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between gap-2 text-[11px] font-normal text-neutral-600 dark:text-neutral-400">
              <span className="truncate tabular-nums">{card.detail}</span>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0 whitespace-nowrap">
                <span>{card.hint}</span>
                <ArrowDownRight className="w-3 h-3" />
              </span>
            </div>
          </button>
        );
      })}
    </section>
  );
}
