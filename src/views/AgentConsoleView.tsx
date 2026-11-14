import {
  ArrowUp,
  Bot,
  Check,
  History,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { LangGraphTraceBar } from '../components/ai/LangGraphTraceBar';
import { QUICK_ANALYST_PROMPTS } from '../components/modals/AiAnalystDrawer';
import { useFacilitySimulation } from '../context/FacilitySimulationContext';
import { Subsystem } from '../types/facility';

export function AgentConsoleView() {
  const {
    filteredAgentActions,
    filteredAuditLog,
    sites,
    approveAgentAction,
    dismissAgentAction,
    setEditingActionId,
    revertAuditEntry,
    aiTurns,
    isAnalyzingAi,
    askFacilityAnalyst,
  } = useFacilitySimulation();

  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Resolved'>('All');
  const [subsystemFilter, setSubsystemFilter] = useState<'All' | Subsystem>('All');
  const [advisorInput, setAdvisorInput] = useState('');

  const latestAssistantTurn = [...aiTurns].reverse().find((t) => t.role === 'assistant');

  const handleAdvisorSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!advisorInput.trim() || isAnalyzingAi) return;
    const q = advisorInput;
    setAdvisorInput('');
    void askFacilityAnalyst(q);
  };

  const visibleActions = useMemo(() => {
    return filteredAgentActions.filter((a) => {
      if (statusFilter === 'Pending' && a.status !== 'Pending') return false;
      if (statusFilter === 'Resolved' && a.status === 'Pending') return false;
      if (subsystemFilter !== 'All' && a.subsystem !== subsystemFilter) return false;
      return true;
    });
  }, [filteredAgentActions, statusFilter, subsystemFilter]);

  const totalPendingKw = filteredAgentActions
    .filter((a) => a.status === 'Pending')
    .reduce((acc, a) => acc + a.projectedSavingsKw, 0);
  const totalAppliedKw = filteredAgentActions
    .filter((a) => a.status === 'Approved' || a.status === 'Modified')
    .reduce((acc, a) => acc + a.projectedSavingsKw, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Autonomous Agent Decision Queue
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Review reinforcement-learning setpoint proposals, customize safe bounds, or revert live BMS overrides
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 flex items-center gap-4 text-[12px]">
            <div>
              <span className="text-[#64748B]">Queued Savings: </span>
              <span className="font-mono font-semibold text-[#6D28D9] tabular-nums">
                -{totalPendingKw.toFixed(1)} kW
              </span>
            </div>
            <span className="text-[#E2E8F0]">|</span>
            <div>
              <span className="text-[#64748B]">Captured Today: </span>
              <span className="font-mono font-semibold text-[#065F46] tabular-nums">
                -{totalAppliedKw.toFixed(1)} kW
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E2E8F0]/60">
          {(['All', 'Pending', 'Resolved'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E2E8F0]/60">
          {(['All', 'HVAC', 'Electricity', 'Carbon'] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSubsystemFilter(sub)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                subsystemFilter === sub
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Agent Recommendation Cards */}
        <div className="xl:col-span-7 space-y-3.5">
          {visibleActions.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center">
              <div className="text-[14px] font-semibold text-[#0F172A]">
                No agent proposals match this filter
              </div>
              <p className="text-[12px] text-[#64748B] mt-1">
                Switch to All or another subsystem to inspect resolved and queued actions.
              </p>
            </div>
          ) : (
            visibleActions.map((action) => {
              const site = sites.find((s) => s.id === action.siteId);
              const isPending = action.status === 'Pending';

              return (
                <article
                  key={action.id}
                  className={`rounded-2xl border p-5 transition-colors ${
                    isPending
                      ? 'bg-[#FAF5FF] border-[#E9D5FF]'
                      : 'bg-white border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="font-mono text-[11px] font-medium text-[#6D28D9]">
                      {action.equipmentTag} · {site?.name} · {action.subsystem}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#434655] tabular-nums">
                        CONFIDENCE: {action.confidencePct}%
                      </span>
                      <span
                        className={`h-[22px] px-2 rounded-full inline-flex items-center font-mono text-[11px] font-medium ${
                          action.status === 'Pending'
                            ? 'bg-[#EDE9FE] text-[#5B21B6]'
                            : action.status === 'Approved'
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : action.status === 'Modified'
                            ? 'bg-[#EFF6FF] text-[#1E40AF]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {action.status}
                      </span>
                    </div>
                  </div>

                  <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
                    {action.title}
                  </h2>
                  <p className="mt-1.5 text-[13px] text-[#434655] leading-relaxed">
                    {action.rationale}
                  </p>

                  <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                      <div className="text-[11px] text-[#64748B]">Action Vector</div>
                      <div className="font-mono text-[12px] font-semibold text-[#0F172A] mt-0.5 truncate">
                        {action.proposedVector}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                      <div className="text-[11px] text-[#64748B]">Power & Financial</div>
                      <div className="font-mono text-[12px] font-semibold text-[#065F46] mt-0.5 tabular-nums">
                        -{action.projectedSavingsKw} kW · ${action.projectedCostUsdYr.toLocaleString()}/yr
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                      <div className="text-[11px] text-[#64748B]">Carbon Abatement</div>
                      <div className="font-mono text-[12px] font-semibold text-[#0F172A] mt-0.5 tabular-nums">
                        {action.projectedCarbonTco2Yr} tCO2e / yr
                      </div>
                    </div>
                  </div>

                  {isPending ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => approveAgentAction(action.id)}
                        className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Check className="w-4 h-4" />
                        <span>Approve Autonomous Action</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingActionId(action.id)}
                        className="h-9 px-3.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B]" />
                        <span>Modify Setpoint</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissAgentAction(action.id)}
                        className="h-9 px-3 rounded-lg text-[#64748B] hover:text-[#E11D48] hover:bg-white text-[12px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ml-auto"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-[12px] text-[#64748B]">
                      <span>
                        Resolved at <span className="font-mono">{action.resolvedAt}</span>
                      </span>
                      {action.appliedValue !== undefined && (
                        <span className="font-mono font-medium text-[#0F172A]">
                          Active Setpoint:{' '}
                          {typeof action.appliedValue === 'boolean'
                            ? action.appliedValue
                              ? 'Active'
                              : 'Off'
                            : `${action.appliedValue} ${action.unit}`}
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Decision Audit Log */}
        <section className="xl:col-span-5 surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#64748B]" />
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Autonomous Control Audit Log
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              {filteredAuditLog.length} events
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0] max-h-[640px] overflow-y-auto">
            {filteredAuditLog.map((entry) => {
              const site = sites.find((s) => s.id === entry.siteId);
              return (
                <div key={entry.id} className="p-4 space-y-1.5 hover:bg-[#F8FAFC] transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {entry.timestamp} · {site?.shortCode} · {entry.actor}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        entry.outcome === 'Overridden'
                          ? 'text-[#B45309]'
                          : entry.outcome === 'Reverted' || entry.outcome === 'Dismissed'
                          ? 'text-[#64748B]'
                          : 'text-[#065F46]'
                      }`}
                    >
                      {entry.outcome}
                    </span>
                  </div>

                  <div className="text-[13px] font-medium text-[#0F172A]">{entry.actionTitle}</div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-[11px] text-[#434655] bg-[#F8FAFC] border border-[#E2E8F0] rounded px-2 py-0.5">
                      {entry.equipmentTag} · {entry.registerDiff}
                    </span>

                    {entry.revertData && (
                      <button
                        type="button"
                        onClick={() => revertAuditEntry(entry.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:text-[#004AC6] whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Revert</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Embedded LangGraph Diagnostic Advisor */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#FAF5FF] border border-[#E9D5FF] flex items-center justify-center text-[#6D28D9]">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                LangGraph Read-Only Diagnostic Advisor
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Query live current utilization, chiller efficiency, and anomaly root causes across active campuses
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_ANALYST_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={isAnalyzingAi}
                onClick={() => void askFacilityAnalyst(p)}
                className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-[11px] font-medium text-[#434655] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3 text-[#6D28D9]" />
                <span>{p}</span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleAdvisorSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={advisorInput}
            onChange={(e) => setAdvisorInput(e.target.value)}
            disabled={isAnalyzingAi}
            placeholder="Ask the LangGraph agent a diagnostic question (e.g. Why is Austin drawing higher current?)..."
            className="flex-1 h-10 px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[13px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] focus:ring-[3px] focus:ring-[#2563EB]/15"
          />
          <button
            type="submit"
            disabled={!advisorInput.trim() || isAnalyzingAi}
            className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors shrink-0"
          >
            <ArrowUp className="w-4 h-4" />
            <span>Run Graph</span>
          </button>
        </form>

        {isAnalyzingAi && <LangGraphTraceBar isRunning />}

        {!isAnalyzingAi && latestAssistantTurn && (
          <div className="space-y-3 pt-1">
            {latestAssistantTurn.trace && (
              <LangGraphTraceBar trace={latestAssistantTurn.trace} />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div
                className={`lg:col-span-7 rounded-xl border p-4 text-[13px] leading-relaxed whitespace-pre-line ${
                  latestAssistantTurn.error
                    ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#881337]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]'
                }`}
              >
                <div className="font-mono text-[11px] text-[#64748B] mb-1.5">
                  LATEST DIAGNOSTIC RESPONSE · {latestAssistantTurn.timestamp}
                </div>
                {latestAssistantTurn.content}
              </div>

              <div className="lg:col-span-5 space-y-2.5">
                {latestAssistantTurn.suggestions &&
                  latestAssistantTurn.suggestions.map((sug) => (
                    <div
                      key={sug.id}
                      className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-[#6D28D9] truncate">
                          {sug.campus} · {sug.equipmentTag}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#065F46] tabular-nums shrink-0">
                          -{sug.estimatedSavingsKw} kW
                        </span>
                      </div>
                      <div className="text-[13px] font-semibold text-[#0F172A]">{sug.title}</div>
                      <p className="text-[12px] text-[#434655]">{sug.rationale}</p>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
