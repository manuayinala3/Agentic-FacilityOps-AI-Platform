import { Activity, AlertTriangle, Clock3, IndianRupee, Wrench } from 'lucide-react';
import type { MaintenanceKpis } from '../../types/maintenance';

interface MaintenanceKpiCardsProps {
  kpis: MaintenanceKpis;
  buildingName: string;
}

export function MaintenanceKpiCards({ kpis, buildingName }: MaintenanceKpiCardsProps) {
  const cards = [
    {
      label: 'Assets Monitored',
      value: `${kpis.assets_monitored}`,
      unit: 'Units',
      detail: `${buildingName} · ${kpis.health_distribution.excellent_count + kpis.health_distribution.good_count} nominal`,
      icon: Activity,
      tone: 'text-royalBlue dark:text-blue-400',
      iconBg: 'bg-blue-50 dark:bg-blue-950/60',
    },
    {
      label: 'Active Work Orders',
      value: `${kpis.maintenance_tickets}`,
      unit: `of ${kpis.total_tickets} total`,
      detail:
        kpis.maintenance_tickets > 0
          ? 'Scheduled or awaiting field dispatch'
          : 'All tickets resolved',
      icon: Wrench,
      tone: 'text-amber-600 dark:text-amber-400',
      iconBg: 'bg-amber-50 dark:bg-amber-950/50',
    },
    {
      label: 'Predicted Failures (≤ 7d)',
      value: `${kpis.predicted_failures}`,
      unit: 'Assets',
      detail:
        kpis.predicted_failures > 0
          ? `${kpis.health_distribution.critical_count} Critical · ${kpis.health_distribution.warning_count} Warning`
          : 'Zero imminent failure risk',
      icon: AlertTriangle,
      tone:
        kpis.predicted_failures > 0
          ? 'text-roseRed dark:text-rose-400'
          : 'text-emeraldAccent dark:text-emerald-400',
      iconBg:
        kpis.predicted_failures > 0
          ? 'bg-rose-50 dark:bg-rose-950/50'
          : 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      label: 'Avoided Downtime & Savings',
      value: `₹${kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}`,
      unit: `/ mo`,
      detail: `${kpis.downtime_reduction_pct}% reduction · ${kpis.total_downtime_avoided_hours}h saved`,
      icon: IndianRupee,
      tone: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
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
            className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                  {card.label}
                </p>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-display font-bold text-2xl text-slateDark dark:text-white tabular-nums tracking-tight">
                    {card.value}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {card.unit}
                  </span>
                </div>
              </div>
              <span
                className={`w-9 h-9 rounded-xl ${card.iconBg} ${card.tone} flex items-center justify-center shrink-0`}
              >
                <Icon className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-nocBorder/80 flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <Clock3 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
              <span className="truncate">{card.detail}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
