import { Activity, ArrowRight, Building2, GitMerge, ShieldAlert } from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  M4AgentCode,
  M4BuildingBenchmarkRow,
  M4CrossAgentCorrelation,
  M4CrossAgentMatrixRow,
} from '../../types/costExecutive';

interface CrossAgentHealthMatrixProps {
  crossAgentMatrix: M4CrossAgentMatrixRow[];
  correlations: M4CrossAgentCorrelation[];
  buildingBenchmarks: M4BuildingBenchmarkRow[];
  isOrchestrating: boolean;
  onRunPlaybook: (triggerAgent: M4AgentCode, playbookFocus: string) => void;
  onSelectBuilding?: (facilityId: 'FAC-001' | 'FAC-002' | 'FAC-003') => void;
}

function formatUsd(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

const AGENT_SHORT_NAMES: Record<string, string> = {
  M1: 'Energy Intelligence & Monitoring',
  M2: 'Predictive Maintenance System',
  M3: 'Occupancy & Security Intelligence',
  M4: 'Cost Optimization & Enterprise Deployment',
};

function formatAgentName(code: string): string {
  return AGENT_SHORT_NAMES[code] || code;
}

export function CrossAgentHealthMatrix({
  crossAgentMatrix,
  correlations,
  buildingBenchmarks,
  isOrchestrating,
  onRunPlaybook,
  onSelectBuilding,
}: CrossAgentHealthMatrixProps) {
  const compositeHealth =
    crossAgentMatrix.length > 0
      ? Math.round(
          crossAgentMatrix.reduce((acc, a) => acc + a.health_score, 0) /
            crossAgentMatrix.length
        )
      : 0;
  const totalAgentSavings = crossAgentMatrix.reduce(
    (acc, a) => acc + a.monthly_savings_usd,
    0
  );

  return (
    <section className="space-y-4">
      {/* Side-by-Side Cross-Agent Health Matrix (M1-M4) */}
      <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                All 4 Building Systems Health
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Side-by-side health scores for Power, Repairs, Rooms &amp; Security, and Budget
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            <span className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200">
              Combined Health: <strong className="text-neutral-900 dark:text-white">{compositeHealth}/100</strong>
            </span>
            <span className="px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 font-semibold">
              {formatUsd(totalAgentSavings)}/mo saved
            </span>
          </div>
        </div>

        {/* 4 Side-by-Side Health Score Gauge Tiles */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {crossAgentMatrix.map((agent, idx) => {
            const score = Math.min(100, Math.max(0, agent.health_score));
            const radius = 34;
            const circumference = 2 * Math.PI * radius;
            const dashOffset = circumference - (score / 100) * circumference;

            const strokeColor =
              score >= 85
                ? '#10B981'
                : score >= 70
                ? '#D97706'
                : '#E11D48';

            const statusBadge =
              agent.status === 'Optimal'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                : agent.status === 'Watch'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300';

            const statusDisplay =
              agent.status === 'Optimal'
                ? 'Healthy'
                : agent.status === 'Action Required'
                ? 'Needs Action'
                : 'Watch';

            return (
              <div
                key={agent.agent_code}
                className="relative rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-4 flex flex-col justify-between gap-3"
              >
                {/* Header Row: Code + Status */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] truncate">
                    {formatAgentName(agent.agent_code)}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border ${statusBadge}`}
                  >
                    {statusDisplay}
                  </span>
                </div>

                {/* Radial Health Gauge + Metric Side */}
                <div className="flex items-center gap-3.5">
                  <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                    <svg className="w-20 h-20 -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
                      <circle
                        cx="42"
                        cy="42"
                        r={radius}
                        fill="none"
                        strokeWidth="6.5"
                        className="stroke-neutral-200 dark:stroke-neutral-800"
                      />
                      <circle
                        cx="42"
                        cy="42"
                        r={radius}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="6.5"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-lg font-bold text-neutral-900 dark:text-neutral-100 leading-none tabular-nums">
                        {agent.health_score}
                      </span>
                      <span className="font-mono text-[9px] text-neutral-400 dark:text-neutral-500 mt-0.5">
                        / 100
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="font-display font-semibold text-xs text-neutral-900 dark:text-neutral-100 leading-snug">
                      {agent.agent_name}
                    </div>
                    <div className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatUsd(agent.monthly_savings_usd)}/mo
                    </div>
                    <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {agent.active_signals} active item{agent.active_signals === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>

                {/* Summary */}
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug line-clamp-2 pt-2 border-t border-neutral-200/80 dark:border-neutral-800">
                  {agent.summary}
                </p>
              </div>
            );
          })}
        </div>

        {/* Side-by-Side Synchronization Tie-In Strip */}
        {crossAgentMatrix.length > 0 && (
          <div className="mt-3.5 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2 font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
              <span className="text-neutral-400 dark:text-neutral-500 uppercase tracking-wider text-[10px] font-sans font-semibold">
                Connected Building Systems:
              </span>
              {crossAgentMatrix.map((a, idx) => (
                <span key={a.agent_code} className="inline-flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-semibold">
                    {formatAgentName(a.agent_code)}: {a.health_score}
                  </span>
                  {idx < crossAgentMatrix.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-neutral-400" />
                  )}
                </span>
              ))}
            </div>
            <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
              All 4 Systems Connected · Overall Avg {compositeHealth}/100
            </span>
          </div>
        )}
      </div>

      {/* Detected Linked Issues & Quick Fixes */}
      <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Linked Building Issues &amp; Quick Fixes
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              How energy, machine health, and room usage affect each other
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
          {correlations.length === 0 ? (
            <div className="md:col-span-2 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No linked issues found for this building right now.
            </div>
          ) : (
            correlations.map((corr) => {
              const sevTone =
                corr.severity === 'CRITICAL' || corr.severity === 'HIGH'
                  ? 'text-rose-600 dark:text-rose-400'
                  : corr.severity === 'MEDIUM'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400';

              return (
                <div
                  key={corr.correlation_id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                        {corr.source_agents.map(formatAgentName).join(' + ')} ·{' '}
                        {formatBuildingName(corr.facility_id)}
                      </span>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className={`inline-flex items-center gap-1 font-semibold ${sevTone}`}>
                          <ShieldAlert className="w-3 h-3" />
                          <span>{corr.severity}</span>
                        </span>
                        <span className="text-neutral-400">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatUsd(corr.estimated_monthly_impact_usd)}/mo savings
                        </span>
                      </div>
                    </div>

                    <h3 className="font-display font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                      {corr.title}
                    </h3>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">
                      {corr.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                      Suggested Fix: {corr.recommended_playbook}
                    </span>
                    <button
                      type="button"
                      disabled={isOrchestrating}
                      onClick={() =>
                        onRunPlaybook(
                          corr.source_agents[0] || 'M4',
                          `${corr.recommended_playbook}: ${corr.title}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <span>Run Fix</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Building Cost & Health Comparison Table */}
      <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            </span>
            <div>
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Building Cost &amp; Health Comparison
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Click any building row to focus cost numbers on that building
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                <th className="py-2 pr-4 font-medium">Building</th>
                <th className="py-2 pr-4 font-medium text-right">Health Score</th>
                <th className="py-2 pr-4 font-medium text-right">Monthly Budget</th>
                <th className="py-2 pr-4 font-medium text-right">Expected Spend</th>
                <th className="py-2 pr-4 font-medium text-right">Monthly Savings</th>
                <th className="py-2 pr-4 font-medium text-right">Power / Repairs / Rooms</th>
                <th className="py-2 text-right font-medium">Unused Vendor Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {buildingBenchmarks.map((row) => {
                const isOver = row.projected_eom_usd > row.monthly_budget_usd;
                const isClickable =
                  row.facility_id === 'FAC-001' ||
                  row.facility_id === 'FAC-002' ||
                  row.facility_id === 'FAC-003';
                return (
                  <tr
                    key={row.facility_id}
                    onClick={() => {
                      if (isClickable && onSelectBuilding) {
                        onSelectBuilding(
                          row.facility_id as 'FAC-001' | 'FAC-002' | 'FAC-003'
                        );
                      }
                    }}
                    className={`${
                      isClickable
                        ? 'hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer'
                        : ''
                    } transition-colors`}
                  >
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="font-medium text-neutral-900 dark:text-neutral-100">
                        {row.facility_name || formatBuildingName(row.facility_id, 'full')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {row.health_score}/100
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
                      {formatUsd(row.monthly_budget_usd)}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                        isOver
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatUsd(row.projected_eom_usd)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatUsd(row.monthly_savings_usd)}/mo
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-[11px] text-neutral-600 dark:text-neutral-300 tabular-nums whitespace-nowrap">
                      {row.efficiency_score_pct}% · {row.maintenance_score}/100 ·{' '}
                      {row.occupancy_rate_pct}%
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatUsd(row.reclaimable_vendor_usd)}/mo
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
