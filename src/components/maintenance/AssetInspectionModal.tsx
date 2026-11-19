import { FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Gauge,
  Thermometer,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AssetDiagnosticReport,
  WorkOrderSeverity,
} from '../../types/maintenance';

interface AssetInspectionModalProps {
  assetId: string | null;
  onClose: () => void;
  onCreateWorkOrder: (payload: {
    asset_id: string;
    issue_type: string;
    severity: WorkOrderSeverity;
    maintenance_date: string;
    assigned_technician: string;
    estimated_cost_inr: number;
    alsoEmailManager: boolean;
  }) => Promise<boolean>;
  onAskAiDiagnostics: (report: AssetDiagnosticReport) => void;
}

export function AssetInspectionModal({
  assetId,
  onClose,
  onCreateWorkOrder,
  onAskAiDiagnostics,
}: AssetInspectionModalProps) {
  const [report, setReport] = useState<AssetDiagnosticReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [showOrderForm, setShowOrderForm] = useState<boolean>(false);
  const [issueType, setIssueType] = useState<string>('');
  const [severity, setSeverity] = useState<WorkOrderSeverity>('HIGH');
  const [maintenanceDate, setMaintenanceDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [technician, setTechnician] = useState<string>('Marcus Vance (Lead Tech)');
  const [estimatedCostInr, setEstimatedCostInr] = useState<number>(18500);
  const [alsoEmailManager, setAlsoEmailManager] = useState<boolean>(true);
  const [submittingOrder, setSubmittingOrder] = useState<boolean>(false);

  useEffect(() => {
    if (!assetId) {
      setReport(null);
      setShowOrderForm(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/m2/assets/${encodeURIComponent(assetId)}/diagnostics`)
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error('Failed to load asset diagnostics'))
      )
      .then((data: AssetDiagnosticReport) => {
        if (cancelled) return;
        setReport(data);
        const topDiagnostic =
          data.health.diagnostics[0] ||
          `Preventive ${data.asset.asset_type} Inspection & Bearing Check`;
        setIssueType(topDiagnostic);
        setSeverity(
          data.urgency === 'CRITICAL'
            ? 'CRITICAL'
            : data.urgency === 'HIGH'
            ? 'HIGH'
            : 'MEDIUM'
        );
        setEstimatedCostInr(
          data.urgency === 'CRITICAL' ? 28500 : data.urgency === 'HIGH' ? 16500 : 8500
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch diagnostics');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [assetId]);

  if (!assetId) return null;

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!report || !issueType.trim()) return;
    setSubmittingOrder(true);
    const ok = await onCreateWorkOrder({
      asset_id: report.asset.asset_id,
      issue_type: issueType.trim(),
      severity,
      maintenance_date: maintenanceDate,
      assigned_technician: technician,
      estimated_cost_inr: Number(estimatedCostInr) || 12000,
      alsoEmailManager,
    });
    setSubmittingOrder(false);
    if (ok) {
      setShowOrderForm(false);
      onClose();
    }
  };

  // Pure SVG 48h sparkline builder
  const history = report?.sensor_history_48h || [];
  const w = 520;
  const h = 110;
  const padX = 10;
  const padY = 12;
  const vibValues = history.map((r) => r.vibration_mm_s);
  const maxVib = Math.max(4.8, ...vibValues, 1);
  const vibPoints = history
    .map((r, idx) => {
      const x =
        history.length <= 1
          ? w / 2
          : padX + (idx / (history.length - 1)) * (w - padX * 2);
      const y = h - padY - (r.vibration_mm_s / maxVib) * (h - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Asset Diagnostics Inspection"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-nocBorder flex items-start justify-between gap-3 sticky top-0 bg-white/95 dark:bg-nocCard/95 backdrop-blur-xs z-10">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              {report ? report.asset.name : `Inspecting ${assetId}`}
            </h2>
            {report && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {report.asset.asset_id} · {report.asset.asset_type} · {report.asset.location}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading && (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Running ISO 10816 harmonic &amp; thermal diagnostics...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {report && !loading && (
            <>
              {/* Top Diagnostic KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Health Score
                  </span>
                  <span
                    className={`font-display font-bold text-xl tabular-nums ${
                      report.health.health_score < 50
                        ? 'text-roseRed dark:text-rose-400'
                        : report.health.health_score < 75
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {report.health.health_score}/100
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {report.health.health_tier}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Activity className="w-3 h-3" />
                    Vibration (RMS)
                  </span>
                  <span className="font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                    {report.asset.vibration_mm_s.toFixed(2)}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    Zone: {report.vibration_zone}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Thermometer className="w-3 h-3" />
                    Bearing Temp
                  </span>
                  <span className="font-mono font-bold text-lg text-slateDark dark:text-white tabular-nums">
                    {report.asset.temp_c.toFixed(1)} °C
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    Status: {report.temp_status}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/50 p-3">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3" />
                    Predicted RUL
                  </span>
                  <span className="font-mono font-bold text-lg text-royalBlue dark:text-blue-400 tabular-nums">
                    {report.health.rul_hours}h
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Runtime: {report.asset.runtime_hours.toLocaleString('en-IN')}h
                  </span>
                </div>
              </div>

              {/* 48-Hour Vibration Mini-Chart */}
              {history.length > 1 && (
                <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder p-3.5 bg-slate-50/50 dark:bg-nocCardElevated/30">
                  <div className="flex items-center justify-between text-[11px] mb-2">
                    <span className="font-semibold text-slateDark dark:text-white">
                      48-Hour Vibration Trajectory (mm/s RMS)
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      ISO Warning: 2.8 · Critical: 4.5
                    </span>
                  </div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-24 overflow-visible">
                    <line
                      x1={padX}
                      y1={h - padY - (2.8 / maxVib) * (h - padY * 2)}
                      x2={w - padX}
                      y2={h - padY - (2.8 / maxVib) * (h - padY * 2)}
                      stroke="#F59E0B"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={padX}
                      y1={h - padY - (4.5 / maxVib) * (h - padY * 2)}
                      x2={w - padX}
                      y2={h - padY - (4.5 / maxVib) * (h - padY * 2)}
                      stroke="#E11D48"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <polyline
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={vibPoints}
                    />
                  </svg>
                </div>
              )}

              {/* Recommendation & Diagnostics */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  report.urgency === 'CRITICAL'
                    ? 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30'
                    : report.urgency === 'HIGH'
                    ? 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/25'
                    : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-slateDark dark:text-white">
                  {report.urgency === 'ROUTINE' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        report.urgency === 'CRITICAL'
                          ? 'text-roseRed'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                  )}
                  <span>Engineering Recommendation ({report.urgency})</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  {report.recommendation}
                </p>
                {report.health.diagnostics.length > 0 && (
                  <ul className="list-disc pl-5 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 pt-1">
                    {report.health.diagnostics.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onAskAiDiagnostics(report)}
                  className="inline-flex items-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Bot className="w-4 h-4" />
                  <span>Ask AI Diagnostics</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOrderForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                  <span>{showOrderForm ? 'Hide Work Order Form' : 'Generate Work Order'}</span>
                </button>
              </div>

              {/* Inline Work Order Creation Form */}
              {showOrderForm && (
                <form
                  onSubmit={(e) => void handleSubmitOrder(e)}
                  className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3"
                >
                  <h3 className="text-xs font-bold text-slateDark dark:text-white">
                    Create Predictive Maintenance Work Order
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Issue / Fault Description
                      </label>
                      <input
                        type="text"
                        required
                        value={issueType}
                        onChange={(e) => setIssueType(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Severity
                      </label>
                      <select
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value as WorkOrderSeverity)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Target Maintenance Date
                      </label>
                      <input
                        type="date"
                        required
                        value={maintenanceDate}
                        onChange={(e) => setMaintenanceDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Assigned Engineer
                      </label>
                      <input
                        type="text"
                        required
                        value={technician}
                        onChange={(e) => setTechnician(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Estimated Repair Cost (₹ INR)
                      </label>
                      <input
                        type="number"
                        min={500}
                        step={500}
                        required
                        value={estimatedCostInr}
                        onChange={(e) => setEstimatedCostInr(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={alsoEmailManager}
                      onChange={(e) => setAlsoEmailManager(e.target.checked)}
                      className="rounded border-slate-300 text-royalBlue"
                    />
                    <span>Also email Maintenance Manager with ticket details</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOrderForm(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="px-4 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingOrder ? 'Creating Ticket...' : 'Submit Work Order'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
