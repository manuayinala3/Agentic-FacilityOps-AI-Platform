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
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors flex flex-col justify-between">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
            Predictive Engine &amp; ISO 10816 Scoring Pipeline
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {metrics.iso_standard} · {metrics.samples_evaluated.toLocaleString('en-IN')} sensor samples evaluated
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onRefreshHealth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-royalBlue dark:text-blue-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Scoring...' : 'Refresh Health'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSimulateTelemetry}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Database className={`w-3.5 h-3.5 text-tealAccent ${isSimulating ? 'animate-pulse' : ''}`} />
            <span>{isSimulating ? 'Simulating...' : 'Simulate 14-Day Data'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onRetrainModel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isRetraining ? 'animate-spin' : ''}`} />
            <span>{isRetraining ? 'Retraining...' : 'Retrain Baseline'}</span>
          </button>
        </div>
      </div>

      {/* 3-Stage Flow */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 my-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              1. IoT Sensor Stream
            </p>
            <p className="text-xs font-bold text-slateDark dark:text-white mt-0.5">
              Vibration · Thermal · PSI
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              2. ISO 10816 &amp; RUL Engine
            </p>
            <p className="text-xs font-bold text-slateDark dark:text-white mt-0.5 flex items-center gap-1.5">
              <BrainCircuit className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400 shrink-0" />
              <span>Health &amp; Failure Horizon</span>
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            3. Autonomous Action
          </p>
          <p className="text-xs font-bold text-slateDark dark:text-white mt-0.5 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-emeraldAccent shrink-0" />
            <span>Work Orders &amp; Escalation</span>
          </p>
        </div>
      </div>

      {/* Benchmark Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-nocBorder/80 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
            Model Accuracy
          </span>
          <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
            {metrics.accuracy_pct}%
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
            Precision / Recall
          </span>
          <span className="font-mono font-bold text-sm text-slateDark dark:text-white tabular-nums">
            {metrics.precision_pct}% / {metrics.recall_pct}%
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
            Avg Warning Lead Time
          </span>
          <span className="font-mono font-bold text-sm text-royalBlue dark:text-blue-400 tabular-nums">
            {metrics.lead_time_hours} Hours
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
            Last Calibration
          </span>
          <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
            {metrics.retrained_at.slice(0, 16).replace('T', ' ')}
          </span>
        </div>
      </div>
    </section>
  );
}
