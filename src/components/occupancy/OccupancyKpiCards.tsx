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
      tone: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
    },
    {
      target: 'visitors',
      label: 'Active Visitors',
      value: `${kpis.active_visitors}`,
      unit: 'Passes',
      detail: 'Checked-in, escorted & monitored on site',
      hint: 'View tracker',
      icon: UserCheck,
      tone: 'text-emerald-700 dark:text-emerald-400',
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
          : 'text-emerald-700 dark:text-emerald-400',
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
          ? 'text-rose-600 dark:text-rose-400'
          : 'text-emerald-700 dark:text-emerald-400',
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
            className="group text-left bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 hover:border-[#2B4C7E]/50 dark:hover:border-[#7BA6E0]/50 p-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B4C7E]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                  {card.label}
                </p>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display font-semibold text-2xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                    {card.value}
                  </span>
                  <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400 tabular-nums">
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
              <div className="flex items-center gap-1.5 min-w-0">
                <Clock3 className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 shrink-0" />
                <span className="truncate">{card.detail}</span>
              </div>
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
