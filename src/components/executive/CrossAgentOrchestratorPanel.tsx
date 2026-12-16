import { useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  Play,
  Workflow,
} from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  M4AgentCode,
  M4OrchestrateResponse,
  M4OrchestrationEvent,
  M4ResourceAllocationItem,
} from '../../types/costExecutive';

interface CrossAgentOrchestratorPanelProps {
  orchestrationLogs: M4OrchestrationEvent[];
  resourceAllocationPlan: M4ResourceAllocationItem[];
  lastOrchestrationResult: M4OrchestrateResponse | null;
  isOrchestrating: boolean;
  onRunOrchestration: (triggerAgent: M4AgentCode, focus?: string) => Promise<void>;
}

const AGENT_OPTIONS: { code: M4AgentCode; label: string }[] = [
  { code: 'M4', label: 'Cost Optimization & Enterprise Deployment' },
  { code: 'M1', label: 'Energy Intelligence & Monitoring' },
  { code: 'M2', label: 'Predictive Maintenance System' },
  { code: 'M3', label: 'Occupancy & Security Intelligence' },
];

const AGENT_CODE_LABELS: Record<string, string> = {
  M1: 'Energy Intelligence & Monitoring',
  M2: 'Predictive Maintenance System',
  M3: 'Occupancy & Security Intelligence',
  M4: 'Cost Optimization & Enterprise Deployment',
};

function formatCollaboratingAgents(raw: string): string {
  return raw.replace(/\b(M1|M2|M3|M4)\b/g, (code) => AGENT_CODE_LABELS[code] || code);
}

function formatUsd(n: number): string {
  const abs = Math.abs(Math.round(n)).toLocaleString('en-IN');
  return n < 0 ? `-₹${abs}` : `₹${abs}`;
}

export function CrossAgentOrchestratorPanel({
  orchestrationLogs,
  resourceAllocationPlan,
  lastOrchestrationResult,
  isOrchestrating,
  onRunOrchestration,
}: CrossAgentOrchestratorPanelProps) {
  const [triggerAgent, setTriggerAgent] = useState<M4AgentCode>('M4');
  const [focusInput, setFocusInput] = useState<string>('');

  const handleTrigger = async () => {
    await onRunOrchestration(triggerAgent, focusInput.trim() || undefined);
  };

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[#2B4C7E] dark:text-[#7BA6E0] flex items-center justify-center shrink-0">
            <Workflow className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Smart System Coordination &amp; Budget Shifts
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Check Energy, Repairs, Rooms, and Budget together to spot savings and balance spending
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Start from system"
            value={triggerAgent}
            onChange={(e) => setTriggerAgent(e.target.value as M4AgentCode)}
            className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200"
          >
            {AGENT_OPTIONS.map((a) => (
              <option key={a.code} value={a.code}>
                Start From: {a.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={focusInput}
            onChange={(e) => setFocusInput(e.target.value)}
            placeholder="Optional focus (e.g. afternoon AC cost & vendors)"
            className="h-8 w-64 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-3 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
          />

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={() => void handleTrigger()}
            className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isOrchestrating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>
              {isOrchestrating ? 'Running Check...' : 'Run Smart Check'}
            </span>
          </button>
        </div>
      </div>

      {/* Latest Live 5-Step System Check Trace */}
      {lastOrchestrationResult && lastOrchestrationResult.trace.length > 0 && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                Latest Check: {lastOrchestrationResult.orchestration_event.playbook_name}
              </span>
            </span>
            <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 tabular-nums">
              {formatCollaboratingAgents(lastOrchestrationResult.orchestration_event.collaborating_agents)} ·{' '}
              {formatUsd(
                lastOrchestrationResult.orchestration_event.savings_realized_usd
              )}
              /mo saved
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            {lastOrchestrationResult.trace.map((step, idx) => (
              <div
                key={step.nodeId}
                className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2.5 py-2 text-[11px]"
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[10px] text-[#2B4C7E] dark:text-[#7BA6E0]">
                  <span className="truncate font-semibold">
                    0{idx + 1}. {step.label}
                  </span>
                  <span className="shrink-0 tabular-nums">{step.durationMs}ms</span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2 leading-snug">
                  {step.summary}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lower Split: Recent Automated Fixes + Suggested Budget Shifts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        {/* Recent Automated Fixes */}
        <div className="lg:col-span-6 space-y-2">
          <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            Recent Automated Fixes ({orchestrationLogs.length})
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-64 overflow-y-auto pr-1">
            {orchestrationLogs.map((ev) => (
              <div key={ev.event_id} className="py-2.5 first:pt-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] truncate">
                    {AGENT_CODE_LABELS[ev.trigger_agent] || ev.trigger_agent} · {formatBuildingName(ev.facility_id)} · {ev.playbook_name}
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatUsd(ev.savings_realized_usd)}/mo
                  </span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
                  {ev.action_summary}
                </p>
                <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 dark:text-neutral-500">
                  <span>Systems: {formatCollaboratingAgents(ev.collaborating_agents)}</span>
                  <span className="tabular-nums">
                    {ev.created_at.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Suggested Budget Shifts */}
        <div className="lg:col-span-6 space-y-2 lg:border-l lg:border-neutral-100 lg:dark:border-neutral-800 lg:pl-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <span>Suggested Budget Shifts</span>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-64 overflow-y-auto pr-1">
            {resourceAllocationPlan.map((item) => {
              const isSaving = item.delta_usd < 0;
              return (
                <div
                  key={`${item.facility_id}-${item.category}`}
                  className="py-2.5 first:pt-0 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">
                      {item.category}{' '}
                      <span className="font-mono text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                        · {formatBuildingName(item.facility_id)} · {item.priority} Priority
                      </span>
                    </span>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                        isSaving
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {formatUsd(item.delta_usd)}/mo
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    <span>Now {formatUsd(item.current_allocation_usd)}</span>
                    <span>→</span>
                    <span className="text-neutral-900 dark:text-neutral-200 font-semibold">
                      Suggested {formatUsd(item.recommended_allocation_usd)}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">
                    {item.rationale}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
