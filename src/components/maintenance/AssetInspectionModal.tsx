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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/35 dark:bg-black/70 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Asset Diagnostics Inspection"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] shadow-elevated">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3 sticky top-0 bg-white dark:bg-[#141923] z-10">
          <div>
            <h2 className="font-display font-semibold text-base text-neutral-900 dark:text-neutral-100">
              {report ? report.asset.name : `Inspecting ${assetId}`}
            </h2>
            {report && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {report.asset.asset_id} · {report.asset.asset_type} · {report.asset.location}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspection modal"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading && (
            <div className="py-12 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Running ISO 10816 harmonic &amp; thermal diagnostics...
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {report && !loading && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
                    Health Score
                  </span>
                  <span
                    className={`font-display font-bold text-xl tabular-nums ${
                      report.health.health_score < 50
                        ? 'text-rose-700 dark:text-rose-400'
                        : report.health.health_score < 75
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {report.health.health_score}/100
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                    {report.health.health_tier}
                  </span>
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Activity className="w-3 h-3" />
                    Vibration (RMS)
                  </span>
                  <span className="font-mono font-semibold text-lg text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {report.asset.vibration_mm_s.toFixed(2)}
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 capitalize">
                    Zone: {report.vibration_zone}
                  </span>
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Thermometer className="w-3 h-3" />
                    Bearing Temp
                  </span>
                  <span className="font-mono font-semibold text-lg text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {report.asset.temp_c.toFixed(1)} °C
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 capitalize">
                    Status: {report.temp_status}
                  </span>
                </div>

                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 p-3">
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Gauge className="w-3 h-3" />
                    Predicted RUL
                  </span>
                  <span className="font-mono font-semibold text-lg text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums">
                    {report.health.rul_hours}h
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    Runtime: {report.asset.runtime_hours.toLocaleString('en-IN')}h
                  </span>
                </div>
              </div>

              {history.length > 1 && (
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 p-3.5 bg-neutral-50/50 dark:bg-neutral-900/30">
                  <div className="flex items-center justify-between text-[11px] mb-2">
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">
                      48-Hour Vibration Trajectory (mm/s RMS)
                    </span>
                    <span className="font-mono text-neutral-500 dark:text-neutral-400">
                      ISO Warning: 2.8 · Critical: 4.5
                    </span>
                  </div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-24 overflow-visible">
                    <line
                      x1={padX}
                      y1={h - padY - (2.8 / maxVib) * (h - padY * 2)}
                      x2={w - padX}
                      y2={h - padY - (2.8 / maxVib) * (h - padY * 2)}
                      stroke="#D97706"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <line
                      x1={padX}
                      y1={h - padY - (4.5 / maxVib) * (h - padY * 2)}
                      x2={w - padX}
                      y2={h - padY - (4.5 / maxVib) * (h - padY * 2)}
                      stroke="#BE123C"
                      strokeWidth="1"
                      strokeDasharray="4 3"
                    />
                    <polyline
                      fill="none"
                      stroke="#2B4C7E"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={vibPoints}
                    />
                  </svg>
                </div>
              )}

              <div
                className={`rounded-lg border p-4 space-y-2 ${
                  report.urgency === 'CRITICAL'
                    ? 'border-rose-200 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30'
                    : report.urgency === 'HIGH'
                    ? 'border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/25'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  {report.urgency === 'ROUTINE' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        report.urgency === 'CRITICAL'
                          ? 'text-rose-600'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                  )}
                  <span>Engineering Recommendation ({report.urgency})</span>
                </div>
                <p className="text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                  {report.recommendation}
                </p>
                {report.health.diagnostics.length > 0 && (
                  <ul className="list-disc pl-5 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-0.5 pt-1">
                    {report.health.diagnostics.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onAskAiDiagnostics(report)}
                  className="inline-flex items-center gap-1.5 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-medium px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-neutral-500" />
                  <span>Ask AI Diagnostics</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowOrderForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                  <span>{showOrderForm ? 'Hide Work Order Form' : 'Generate Work Order'}</span>
                </button>
              </div>

              {showOrderForm && (
                <form
                  onSubmit={(e) => void handleSubmitOrder(e)}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 p-4 space-y-3"
                >
                  <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                    Create Predictive Maintenance Work Order
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                        Issue / Fault Description
                      </label>
                      <input
                        type="text"
                        required
                        value={issueType}
                        onChange={(e) => setIssueType(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                        Severity
                      </label>
                      <select
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value as WorkOrderSeverity)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                        Target Maintenance Date
                      </label>
                      <input
                        type="date"
                        required
                        value={maintenanceDate}
                        onChange={(e) => setMaintenanceDate(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                        Assigned Engineer
                      </label>
                      <input
                        type="text"
                        required
                        value={technician}
                        onChange={(e) => setTechnician(e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-300 mb-1">
                        Estimated Repair Cost (₹ INR)
                      </label>
                      <input
                        type="number"
                        min={500}
                        step={500}
                        required
                        value={estimatedCostInr}
                        onChange={(e) => setEstimatedCostInr(Number(e.target.value))}
                        className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={alsoEmailManager}
                      onChange={(e) => setAlsoEmailManager(e.target.checked)}
                      className="rounded border-neutral-300 text-[#2B4C7E]"
                    />
                    <span>Also email Maintenance Manager with ticket details</span>
                  </label>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOrderForm(false)}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="px-4 py-1.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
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
