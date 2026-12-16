import { useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Mail,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  M4AgentCode,
  M4CostRecommendation,
} from '../../types/costExecutive';

interface CostRecommendationsPanelProps {
  recommendations: M4CostRecommendation[];
  executingRecId: string | null;
  onExecuteRecommendation: (recId: string) => Promise<void>;
  onAskAiRecommendation: (rec: M4CostRecommendation) => void;
  onEmailRecommendation: (rec: M4CostRecommendation) => void;
}

function formatUsd(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function CostRecommendationsPanel({
  recommendations,
  executingRecId,
  onExecuteRecommendation,
  onAskAiRecommendation,
  onEmailRecommendation,
}: CostRecommendationsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Executed'>('ALL');
  const [agentFilter, setAgentFilter] = useState<'ALL' | M4AgentCode>('ALL');
  const [query, setQuery] = useState<string>('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recommendations.filter((rec) => {
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      if (agentFilter !== 'ALL' && rec.source_agent !== agentFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.description.toLowerCase().includes(q) ||
        rec.target_asset_or_zone.toLowerCase().includes(q) ||
        rec.rec_id.toLowerCase().includes(q)
      );
    });
  }, [agentFilter, query, recommendations, statusFilter]);

  const pendingMonthly = useMemo(
    () =>
      recommendations
        .filter((r) => r.status === 'Pending')
        .reduce((s, r) => s + r.monthly_savings_usd, 0),
    [recommendations]
  );

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Smart Money-Saving Actions
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
            {recommendations.filter((r) => r.status === 'Pending').length} actions ready ·{' '}
            {formatUsd(pendingMonthly)}/mo in extra savings waiting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Segmented Control */}
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800">
            {(['ALL', 'Pending', 'Executed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === status
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                {status === 'ALL' ? 'All' : status === 'Pending' ? 'Ready' : 'Done'}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by building system"
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value as 'ALL' | M4AgentCode)}
            className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 text-xs text-neutral-800 dark:text-neutral-200"
          >
            <option value="ALL">All Agents &amp; Systems</option>
            <option value="M1">Energy Intelligence &amp; Monitoring</option>
            <option value="M2">Predictive Maintenance System</option>
            <option value="M3">Occupancy &amp; Security Intelligence</option>
            <option value="M4">Cost Optimization &amp; Enterprise Deployment</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search savings ideas..."
              className="h-8 pl-8 pr-3 w-48 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
          No savings actions match your filter.
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {filtered.map((rec) => {
            const isExecuting = executingRecId === rec.rec_id;
            const isExecuted = rec.status === 'Executed';
            return (
              <div
                key={rec.rec_id}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                      {rec.rec_id}
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span className="text-neutral-700 dark:text-neutral-300">
                      {rec.source_agent === 'M1'
                        ? 'Energy Intelligence & Monitoring'
                        : rec.source_agent === 'M2'
                        ? 'Predictive Maintenance System'
                        : rec.source_agent === 'M3'
                        ? 'Occupancy & Security Intelligence'
                        : 'Cost Optimization & Enterprise Deployment'}{' '}
                      · {formatBuildingName(rec.facility_id)}
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span className="text-neutral-500 dark:text-neutral-400">
                      {rec.target_asset_or_zone}
                    </span>
                    <span className="text-neutral-400">·</span>
                    <span
                      className={`font-semibold ${
                        isExecuted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isExecuted ? 'Done' : 'Ready'}
                    </span>
                  </div>

                  <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                    {rec.title}
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {rec.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <div className="text-right font-mono tabular-nums pr-2">
                    <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatUsd(rec.monthly_savings_usd)}/mo
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {formatUsd(rec.annual_savings_usd)}/yr · {rec.effort} Work ·{' '}
                      Pays back in {rec.payback_months} mo
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onAskAiRecommendation(rec)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Bot className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                    <span>Ask AI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEmailRecommendation(rec)}
                    className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                    <span>Email</span>
                  </button>

                  {isExecuted ? (
                    <span className="h-8 inline-flex items-center gap-1 px-3 rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isExecuting}
                      onClick={() => void onExecuteRecommendation(rec.rec_id)}
                      className="h-8 inline-flex items-center gap-1 px-3 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {isExecuting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>{isExecuting ? 'Applying...' : 'Apply Savings'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
