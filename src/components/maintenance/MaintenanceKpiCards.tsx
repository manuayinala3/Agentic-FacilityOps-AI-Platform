import { Activity, AlertTriangle, Clock3, IndianRupee, Wrench } from 'lucide-react';
import type { MaintenanceKpis } from '../../types/maintenance';

interface MaintenanceKpiCardsProps {
  kpis: MaintenanceKpis;
  buildingName: string;
}

export function MaintenanceKpiCards({ kpis, buildingName }: MaintenanceKpiCardsProps) {
  const cards = [
    {
      label: 'Machines Watched',
      value: `${kpis.assets_monitored}`,
      unit: 'Machines',
      detail: `${buildingName} · ${kpis.health_distribution.excellent_count + kpis.health_distribution.good_count} running fine`,
      icon: Activity,
      tone: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
    },
    {
      label: 'Open Repair Tasks',
      value: `${kpis.maintenance_tickets}`,
      unit: `of ${kpis.total_tickets} total`,
      detail:
        kpis.maintenance_tickets > 0
          ? 'Planned or waiting for repair team'
          : 'All repair tasks finished',
      icon: Wrench,
      tone: 'text-neutral-600 dark:text-neutral-300',
    },
    {
      label: 'Likely Breakdowns (Next 7d)',
      value: `${kpis.predicted_failures}`,
      unit: 'Machines',
      detail:
        kpis.predicted_failures > 0
          ? `${kpis.health_distribution.critical_count} Urgent · ${kpis.health_distribution.warning_count} Watch`
          : 'No breakdown risk right now',
      icon: AlertTriangle,
      tone:
        kpis.predicted_failures > 0
          ? 'text-rose-700 dark:text-rose-400'
          : 'text-emerald-700 dark:text-emerald-400',
    },
    {
      label: 'Saved Downtime & Costs',
      value: `₹${kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}`,
      unit: `/ mo`,
      detail: `${kpis.downtime_reduction_pct}% less downtime · ${kpis.total_downtime_avoided_hours}h saved`,
      icon: IndianRupee,
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
  ];

  return (
    <section
      aria-label="Maintenance Key Metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {card.label}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display font-bold text-2xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                    {card.value}
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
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

            <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
              <Clock3 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="truncate">{card.detail}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
