import { ArrowRight, BrainCircuit, Database, RefreshCw, Sparkles, Wrench } from 'lucide-react';
import type { PipelineBenchmarkMetrics } from '../../types/maintenance';

interface PredictivePipelineCardProps {
  metrics: PipelineBenchmarkMetrics;
  isRefreshing: boolean;
  isSimulating: boolean;
  isRetraining: boolean;
  onRefreshHealth: () => void;
  onSimulateTelemetry: () => void;
  onRetrainModel: () => void;
}

export function PredictivePipelineCard({
  metrics,
  isRefreshing,
  isSimulating,
  isRetraining,
  onRefreshHealth,
  onSimulateTelemetry,
  onRetrainModel,
}: PredictivePipelineCardProps) {
  const busy = isRefreshing || isSimulating || isRetraining;

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between h-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
            Predictive Engine &amp; ISO 10816 Scoring Pipeline
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {metrics.iso_standard} · {metrics.samples_evaluated.toLocaleString('en-IN')} sensor samples evaluated
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-neutral-500 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Scoring...' : 'Refresh Health'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSimulateTelemetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Database className={`w-3.5 h-3.5 text-neutral-500 ${isSimulating ? 'animate-pulse' : ''}`} />
            <span>{isSimulating ? 'Simulating...' : 'Simulate 14-Day Data'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onRetrainModel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isRetraining ? 'animate-spin' : ''}`} />
            <span>{isRetraining ? 'Retraining...' : 'Retrain Baseline'}</span>
          </button>
        </div>
      </div>

      {/* 3-Stage Flow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-4">
        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              1. IoT Sensor Stream
            </p>
            <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
              Vibration · Thermal · PSI
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-neutral-400 hidden md:block shrink-0" />
        </div>

        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              2. ISO 10816 &amp; RUL Engine
            </p>
            <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5 flex items-center gap-1.5">
              <BrainCircuit className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0] shrink-0" />
              <span>Health &amp; Failure Horizon</span>
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-neutral-400 hidden md:block shrink-0" />
        </div>

        <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            3. Autonomous Action
          </p>
          <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Work Orders &amp; Escalation</span>
          </p>
        </div>
      </div>

      {/* Benchmark Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs">
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">
            Model Accuracy
          </span>
          <span className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">
            {metrics.accuracy_pct}%
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">
            Precision / Recall
          </span>
          <span className="font-mono font-semibold text-sm text-neutral-900 dark:text-neutral-100 tabular-nums">
            {metrics.precision_pct}% / {metrics.recall_pct}%
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">
            Avg Warning Lead Time
          </span>
          <span className="font-mono font-semibold text-sm text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums">
            {metrics.lead_time_hours} Hours
          </span>
        </div>
        <div>
          <span className="text-neutral-500 dark:text-neutral-400 block text-[11px]">
            Last Calibration
          </span>
          <span className="font-mono text-xs font-medium text-neutral-700 dark:text-neutral-300 tabular-nums">
            {metrics.retrained_at.slice(0, 16).replace('T', ' ')}
          </span>
        </div>
      </div>
    </section>
  );
}
