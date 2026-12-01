import { ArrowDownRight, Clock3, ShieldAlert, ShieldCheck, UserCheck, Users } from 'lucide-react';
import type { OccupancySecurityKpis } from '../../types/occupancySecurity';

export type OccupancyKpiTarget = 'zones' | 'visitors' | 'security' | 'unauthorized';

interface OccupancyKpiCardsProps {
  kpis: OccupancySecurityKpis;
  buildingName: string;
  onSelectTarget?: (target: OccupancyKpiTarget) => void;
}

export function OccupancyKpiCards({
  kpis,
  buildingName,
  onSelectTarget,
}: OccupancyKpiCardsProps) {
  const cards: Array<{
    target: OccupancyKpiTarget;
    label: string;
    value: string;
    unit: string;
    detail: string;
    hint: string;
    icon: typeof Users;
    tone: string;
    iconBg: string;
  }> = [
    {
      target: 'zones',
      label: 'Occupancy Rate',
      value: `${kpis.occupancy_rate_pct}%`,
      unit: `${kpis.total_occupancy.toLocaleString('en-IN')} / ${kpis.total_capacity.toLocaleString('en-IN')}`,
      detail: `${buildingName} · ${kpis.overcrowded_zones_count} high-density ${
        kpis.overcrowded_zones_count === 1 ? 'zone' : 'zones'
      }`,
      hint: 'Jump to zones',
      icon: Users,
      tone: 'text-royalBlue dark:text-blue-400',
      iconBg: 'bg-blue-50 dark:bg-blue-950/60',
    },
    {
      target: 'visitors',
      label: 'Active Visitors',
      value: `${kpis.active_visitors}`,
      unit: 'Passes',
      detail: 'Checked-in, escorted & monitored on site',
      hint: 'View tracker',
      icon: UserCheck,
      tone: 'text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      target: 'security',
      label: 'Security Events',
      value: `${kpis.security_events_count}`,
      unit: `${kpis.open_security_events_count} open`,
      detail: 'Access control, CCTV & perimeter workflow',
      hint: 'Triage incidents',
      icon: ShieldCheck,
      tone:
        kpis.open_security_events_count > 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400',
      iconBg:
        kpis.open_security_events_count > 0
          ? 'bg-amber-50 dark:bg-amber-950/50'
          : 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      target: 'unauthorized',
      label: 'Unauthorized Access',
      value: `${kpis.unauthorized_access_count}`,
      unit: 'Incidents',
      detail: `Forecast accuracy ${kpis.forecast_accuracy_pct}% (Target ≥ 80%)`,
      hint: 'Filter alerts',
      icon: ShieldAlert,
      tone:
        kpis.unauthorized_access_count > 0
          ? 'text-roseRed dark:text-rose-400'
          : 'text-emerald-600 dark:text-emerald-400',
      iconBg:
        kpis.unauthorized_access_count > 0
          ? 'bg-rose-50 dark:bg-rose-950/50'
          : 'bg-emerald-50 dark:bg-emerald-950/50',
    },
  ];

  return (
    <section
      aria-label="Occupancy and Security Key Metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={() => onSelectTarget?.(card.target)}
            className="group text-left bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder hover:border-royalBlue/45 dark:hover:border-blue-500/50 shadow-card p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royalBlue"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                  {card.label}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1.5">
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

            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-nocBorder/80 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5 min-w-0">
                <Clock3 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                <span className="truncate">{card.detail}</span>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-royalBlue dark:text-blue-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0 whitespace-nowrap">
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
