import { CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';
import { LangGraphTraceStep } from '../../types/facility';

interface LangGraphTraceBarProps {
  trace?: LangGraphTraceStep[];
  isRunning?: boolean;
}

const DEFAULT_NODES = [
  { nodeId: 'collectTelemetry', label: 'Telemetry Collector' },
  { nodeId: 'analyzeLoadAndAnomalies', label: 'Load & Anomaly Analyzer' },
  { nodeId: 'generateSuggestions', label: 'Optimization Recommender' },
];

export function LangGraphTraceBar({ trace, isRunning = false }: LangGraphTraceBarProps) {
  if (isRunning) {
    return (
      <div className="rounded-xl border border-purple-200 dark:border-purple-800/70 bg-purple-50/70 dark:bg-purple-950/30 p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-purple-700 dark:text-purple-300">
          <span>LANGGRAPH STATEGRAPH PIPELINE</span>
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>EXECUTING NODES</span>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {DEFAULT_NODES.map((node, idx) => (
            <div
              key={node.nodeId}
              className="rounded-lg border border-purple-200 dark:border-purple-800/60 bg-white dark:bg-nocCardElevated px-2.5 py-2 flex items-center gap-2"
            >
              <Loader2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 animate-spin shrink-0" />
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  NODE 0{idx + 1}
                </div>
                <div className="text-[11px] font-semibold text-slateDark dark:text-white truncate">
                  {node.label}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!trace || trace.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated p-3 space-y-2">
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
        <span>LANGGRAPH EXECUTION TRACE</span>
        <span className="tabular-nums">
          {trace.reduce((acc, step) => acc + step.durationMs, 0)} ms total
        </span>
      </div>
      <div className="flex flex-col sm:flex-row sm:items-stretch gap-1.5">
        {trace.map((step, idx) => (
          <div key={step.nodeId} className="flex items-center gap-1.5 flex-1 min-w-0">
            <div className="flex-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-2 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slateDark dark:text-white truncate">
                  <CheckCircle2 className="w-3 h-3 text-emeraldAccent shrink-0" />
                  <span className="truncate">{step.label}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {step.durationMs}ms
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                {step.summary}
              </p>
            </div>
            {idx < trace.length - 1 && (
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 hidden sm:block shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
