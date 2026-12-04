import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  FileText,
  Mail,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  AssetFleetGrid,
  AssetHealthDistribution,
  AssetInspectionModal,
  DegradationTrendChart,
  FailureRiskTimeline,
  MaintenanceKpiCards,
  PredictivePipelineCard,
  WorkOrderTable,
} from '../components/maintenance';
import { FacilityFloorPlan } from '../components/floorplan/FacilityFloorPlan';
import { BUILDING_PROFILES, useEnergyDashboard } from '../context/EnergyDashboardContext';
import type {
  AssetDiagnosticReport,
  FleetSummaryResponse,
  HealthTier,
  PredictiveHealthResponse,
  WorkOrderRecord,
  WorkOrderSeverity,
  WorkOrderStatus,
} from '../types/maintenance';

export function MaintenanceDashboardView() {
  const {
    activeSubView,
    maintenanceBuildingId,
    notificationLogs,
    showToast,
    escalateViaEmail,
    askFacilityAnalyst,
    openDeptDirectory,
    setReportModalOpen,
  } = useEnergyDashboard();

  const isAllBuildings = maintenanceBuildingId === 'ALL';
  const scopeShortName = isAllBuildings
    ? 'All Buildings'
    : BUILDING_PROFILES[maintenanceBuildingId].shortName;
  const scopeFullLabel = isAllBuildings
    ? 'All Buildings (Building A, Building B, Building C)'
    : BUILDING_PROFILES[maintenanceBuildingId].label;

  const [fleet, setFleet] = useState<FleetSummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTier, setSelectedTier] = useState<'ALL' | HealthTier>('ALL');
  const [trendAssetId, setTrendAssetId] = useState<string>('');
  const [inspectAssetId, setInspectAssetId] = useState<string | null>(null);

  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isRetraining, setIsRetraining] = useState<boolean>(false);
  const [dispatchingNo, setDispatchingNo] = useState<string | null>(null);
  const [emailingNo, setEmailingNo] = useState<string | null>(null);
  const [emailingSummary, setEmailingSummary] = useState<boolean>(false);
  const [logSearchQuery, setLogSearchQuery] = useState<string>('');

  const maintenanceEmailLogs = useMemo(() => {
    const base = notificationLogs.filter(
      (l) =>
        l.department_type === 'MAINTENANCE' ||
        l.payload_type === 'MAINTENANCE_TICKET'
    );
    const q = logSearchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((l) =>
      `${l.subject} ${l.recipient_name} ${l.recipient_email} ${l.payload_type} ${l.sent_at}`
        .toLowerCase()
        .includes(q)
    );
  }, [notificationLogs, logSearchQuery]);

  const loadFleet = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/m2/fleet?facility_id=${encodeURIComponent(maintenanceBuildingId)}`
        );
        if (!res.ok) {
          throw new Error('Failed to load predictive maintenance fleet data.');
        }
        const data = (await res.json()) as FleetSummaryResponse;
        setFleet(data);
        setTrendAssetId((prev) => {
          if (prev && data.assets.some((a) => a.asset_id === prev)) {
            return prev;
          }
          const prioritized = [...data.assets].sort(
            (a, b) => a.health_score - b.health_score
          );
          return prioritized[0]?.asset_id || '';
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to fetch fleet summary');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [maintenanceBuildingId]
  );

  useEffect(() => {
    setSelectedTier('ALL');
    setInspectAssetId(null);
    void loadFleet(false);
  }, [maintenanceBuildingId, loadFleet]);

  const handleRefreshHealth = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/m2/refresh-health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: maintenanceBuildingId }),
      });
      if (!res.ok) throw new Error('Health refresh failed');
      await loadFleet(true);
      showToast(`Re-scored all equipment health & ISO 10816 baselines for ${scopeShortName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refresh failed', true);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSimulateTelemetry = async () => {
    setIsSimulating(true);
    try {
      const res = await fetch('/api/m2/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: maintenanceBuildingId, days: 14 }),
      });
      if (!res.ok) throw new Error('Simulation failed');
      const data = (await res.json()) as { readings_stored?: number };
      await loadFleet(true);
      showToast(
        `Simulated 14-day vibration & thermal telemetry (${(
          data.readings_stored || 0
        ).toLocaleString('en-IN')} readings) for ${scopeShortName}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed', true);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleRetrainModel = async () => {
    setIsRetraining(true);
    try {
      const res = await fetch('/api/m2/retrain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: maintenanceBuildingId }),
      });
      if (!res.ok) throw new Error('Retrain failed');
      await loadFleet(true);
      showToast(`Retrained degradation baseline & ISO 10816 anomaly thresholds (${scopeShortName}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retrain failed', true);
    } finally {
      setIsRetraining(false);
    }
  };

  const handleDispatchWorkOrder = async (
    workOrderNo: string,
    newStatus: WorkOrderStatus,
    assignedTechnician?: string
  ) => {
    setDispatchingNo(workOrderNo);
    try {
      const res = await fetch('/api/m2/work-orders/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          work_order_no: workOrderNo,
          new_status: newStatus,
          assigned_technician: assignedTechnician,
        }),
      });
      if (!res.ok) throw new Error('Failed to update work order');
      await loadFleet(true);
      showToast(
        newStatus === 'Resolved'
          ? `${workOrderNo} marked Resolved — equipment health restored to nominal.`
          : `${workOrderNo} dispatched (${newStatus}) to ${assignedTechnician || 'Engineer'}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Dispatch failed', true);
    } finally {
      setDispatchingNo(null);
    }
  };

  const handleEmailWorkOrder = async (wo: WorkOrderRecord) => {
    setEmailingNo(wo.work_order_no);
    const woBuildingName =
      BUILDING_PROFILES[wo.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      wo.facility_id;
    try {
      await escalateViaEmail({
        facilityId: wo.facility_id,
        departmentType: 'MAINTENANCE',
        payloadType: 'MAINTENANCE_TICKET',
        severity: wo.severity,
        subject: `Maintenance Ticket ${wo.work_order_no}: ${wo.asset_name} (${wo.severity}) — ${woBuildingName}`,
        summaryText: `Predictive maintenance work order ${wo.work_order_no} requires attention for ${wo.asset_name} (${wo.asset_id}). Predicted issue: ${wo.issue_type}. Target maintenance date: ${wo.maintenance_date}.`,
        kpis: [
          { label: 'Ticket No', value: wo.work_order_no },
          { label: 'Failure Window', value: wo.predicted_failure_window },
          {
            label: 'Est. Repair Cost',
            value: `₹${(wo.estimated_cost_inr || 0).toLocaleString('en-IN')}`,
          },
          { label: 'Downtime Saved', value: `${wo.downtime_avoided_hours} hrs` },
        ],
        recommendations: [
          `Assign ${wo.assigned_technician || 'Lead Maintenance Engineer'} to inspect ${wo.asset_name} before ${wo.maintenance_date}.`,
          `Verify ISO 10816 vibration and bearing temperatures post-intervention to prevent unplanned outage.`,
        ],
        maintenanceDetails: {
          asset_id: wo.asset_id,
          asset_name: wo.asset_name,
          issue_type: wo.issue_type,
          maintenance_date: wo.maintenance_date,
          severity: wo.severity,
          work_order_no: wo.work_order_no,
        },
        toastPrefix: `Ticket ${wo.work_order_no}`,
      });
    } finally {
      setEmailingNo(null);
    }
  };

  const handleCreateWorkOrder = async (payload: {
    asset_id: string;
    issue_type: string;
    severity: WorkOrderSeverity;
    maintenance_date: string;
    assigned_technician: string;
    estimated_cost_inr: number;
    alsoEmailManager: boolean;
  }): Promise<boolean> => {
    try {
      const res = await fetch('/api/m2/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset_id: payload.asset_id,
          issue_type: payload.issue_type,
          severity: payload.severity,
          maintenance_date: payload.maintenance_date,
          assigned_technician: payload.assigned_technician,
          estimated_cost_inr: payload.estimated_cost_inr,
        }),
      });
      const data = (await res.json()) as {
        work_order?: WorkOrderRecord;
        error?: string;
      };
      if (!res.ok || !data.work_order) {
        throw new Error(data.error || 'Work order creation failed');
      }
      await loadFleet(true);
      showToast(
        `Created work order ${data.work_order.work_order_no} for ${data.work_order.asset_name}.`
      );
      if (payload.alsoEmailManager) {
        await handleEmailWorkOrder(data.work_order);
      }
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Create failed', true);
      return false;
    }
  };

  const handleAskAiDiagnostics = (report: AssetDiagnosticReport) => {
    setInspectAssetId(null);
    const assetBuildingLabel =
      BUILDING_PROFILES[report.asset.facility_id as keyof typeof BUILDING_PROFILES]?.label ||
      scopeFullLabel;
    const prompt = [
      `Perform a predictive maintenance root-cause & repair plan analysis for ${report.asset.name} (${report.asset.asset_id}) in ${assetBuildingLabel}:`,
      `- Asset Type: ${report.asset.asset_type} | Location: ${report.asset.location}`,
      `- Health Score: ${report.health.health_score}/100 (${report.health.health_tier}) | Urgency: ${report.urgency}`,
      `- Vibration: ${report.asset.vibration_mm_s.toFixed(2)} mm/s RMS (ISO 10816 Zone: ${report.vibration_zone})`,
      `- Bearing Temperature: ${report.asset.temp_c.toFixed(1)}°C (Status: ${report.temp_status}) | Pressure: ${report.asset.pressure_psi.toFixed(1)} PSI`,
      `- Runtime: ${report.asset.runtime_hours} hrs | Predicted RUL: ${report.health.rul_hours} hrs`,
      `- Active Work Order: ${report.asset.active_work_order_no || 'None'}`,
      `- Detected Diagnostics: ${report.health.diagnostics.join('; ') || 'Nominal'}`,
      `Give a concise root-cause hypothesis, step-by-step field inspection checklist, and whether immediate dispatch or scheduled maintenance is warranted.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleEmailFleetSummary = async () => {
    if (!fleet) return;
    setEmailingSummary(true);
    try {
      let forecastData: PredictiveHealthResponse | null = null;
      try {
        const res = await fetch(
          `/api/m2/predictive-health?facility_id=${encodeURIComponent(maintenanceBuildingId)}`
        );
        if (res.ok) {
          forecastData = (await res.json()) as PredictiveHealthResponse;
        }
      } catch {
        // Fallback cleanly to fleet summary if predictive-health fetch fails
      }

      const topForecast = forecastData?.forecasts[0];
      const topTasks = forecastData?.preventative_tasks.slice(0, 3) || [];
      const activeOrders = fleet.work_orders.filter((w) => w.status !== 'Resolved');
      const criticalCount = fleet.kpis.health_distribution.critical_count;
      const warningCount = fleet.kpis.health_distribution.warning_count;
      const fallbackAvgScore =
        fleet.assets.length > 0
          ? Math.round(
              fleet.assets.reduce((acc, a) => acc + a.health_score, 0) / fleet.assets.length
            )
          : 100;
      const score = forecastData?.composite_score ?? fallbackAvgScore;
      const tier = forecastData?.health_tier ?? (score >= 80 ? 'Good' : score >= 60 ? 'Warning' : 'Critical');

      await escalateViaEmail({
        facilityId: maintenanceBuildingId,
        departmentType: 'MAINTENANCE',
        payloadType: 'ALERT',
        severity: criticalCount > 0 ? 'CRITICAL' : warningCount > 0 ? 'HIGH' : 'INFO',
        subject: `Predictive Maintenance Summary: Health ${score}/100 (${tier}) — ${scopeShortName}`,
        summaryText: topForecast
          ? `${scopeFullLabel} holds a Predictive Health Score of ${score}/100 across ${fleet.kpis.assets_monitored} machines (${criticalCount} critical, ${warningCount} warning, ${activeOrders.length} open work orders). Highest risk asset is ${topForecast.asset_name} (${topForecast.failure_probability_7d}% 7d risk, RUL ${topForecast.predicted_rul_hours}h — ${topForecast.primary_risk_driver}).`
          : `${scopeFullLabel} holds a Predictive Health Score of ${score}/100 across ${fleet.kpis.assets_monitored} monitored machines with ${activeOrders.length} active work orders.`,
        kpis: [
          { label: 'Health Score', value: `${score}/100 (${tier})` },
          {
            label: 'At-Risk Units',
            value: `${criticalCount} Critical · ${warningCount} Warning`,
          },
          { label: 'Open Work Orders', value: `${activeOrders.length} Active` },
          {
            label: 'Monthly Savings',
            value: `₹${fleet.kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}`,
          },
        ],
        recommendations:
          topTasks.length > 0
            ? topTasks.map(
                (t) =>
                  `[${t.priority}] ${t.asset_name}: ${t.title} (${t.recommended_window}; avoids ${t.downtime_avoided_hours}h downtime).`
              )
            : [
                `Inspect ${criticalCount + warningCount} flagged assets and verify ISO 10816 vibration thresholds.`,
                'Generate a full Predictive Maintenance PDF report for shift handoff records.',
              ],
        toastPrefix: 'Predictive Summary',
      });
    } finally {
      setEmailingSummary(false);
    }
  };

  if (loading && !fleet) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] animate-pulse" />
      </div>
    );
  }

  if (error || !fleet) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-8 text-center space-y-3">
        <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
          {error || 'Unable to load Predictive Maintenance workspace.'}
        </p>
        <button
          type="button"
          onClick={() => void loadFleet(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {activeSubView === 'charts' ? (
        <>
          {/* Row 3: 14-Day Asset Degradation Trend + RUL Failure Risk Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-start">
            <div className="lg:col-span-8">
              <DegradationTrendChart
                assets={fleet.assets}
                selectedAssetId={trendAssetId}
                onSelectAssetId={setTrendAssetId}
                onInspectAsset={(id) => setInspectAssetId(id)}
                showBuildingLabel={isAllBuildings}
              />
            </div>
            <div className="lg:col-span-4">
              <FailureRiskTimeline
                assets={fleet.assets}
                onInspectAsset={(id) => setInspectAssetId(id)}
                showBuildingLabel={isAllBuildings}
              />
            </div>
          </div>

          {/* Interactive Facility Floor Plan & Zone Overlays */}
          <FacilityFloorPlan
            defaultOverlay="maintenance"
            assets={fleet.assets}
            buildingScope={maintenanceBuildingId}
            onInspectAsset={(id) => setInspectAssetId(id)}
          />
        </>
      ) : activeSubView === 'fleet' ? (
        <AssetFleetGrid
          assets={fleet.assets}
          selectedTier={selectedTier}
          onSelectTier={setSelectedTier}
          onInspectAsset={(id) => setInspectAssetId(id)}
          showBuildingLabel={isAllBuildings}
        />
      ) : activeSubView === 'logs' ? (
        <>
          <WorkOrderTable
            workOrders={fleet.work_orders}
            dispatchingNo={dispatchingNo}
            emailingNo={emailingNo}
            onDispatch={(no, status, tech) =>
              void handleDispatchWorkOrder(no, status, tech)
            }
            onEmailManager={(wo) => void handleEmailWorkOrder(wo)}
            onInspectAsset={(id) => setInspectAssetId(id)}
            showBuildingLabel={isAllBuildings}
          />

          {/* Maintenance Email & Dispatch Audit Log */}
          <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                    Maintenance Dispatch &amp; Email History ({maintenanceEmailLogs.length})
                  </h3>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Audit trail of repair tickets, fleet summaries, and escalations sent to Maintenance Managers
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={logSearchQuery}
                    onChange={(e) => setLogSearchQuery(e.target.value)}
                    placeholder="Search dispatch logs..."
                    aria-label="Search maintenance dispatch logs"
                    className="h-8 pl-8 pr-7 w-48 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
                  />
                  {logSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setLogSearchQuery('')}
                      aria-label="Clear dispatch log search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openDeptDirectory('logs')}
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  <span>Full Email Audit</span>
                </button>
              </div>
            </div>

            {maintenanceEmailLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                No maintenance dispatch emails logged yet. Send any work order or fleet summary to log entries here.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <th className="py-2.5 px-3 font-medium">Sent At</th>
                      <th className="py-2.5 px-3 font-medium">Recipient</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium">Subject</th>
                      <th className="py-2.5 px-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {maintenanceEmailLogs.slice(0, 15).map((log) => (
                      <tr
                        key={log.log_id}
                        className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                          {log.sent_at.slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-neutral-900 dark:text-neutral-100">
                            {log.recipient_name}
                          </div>
                          <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                            {log.recipient_email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                          {log.payload_type}
                        </td>
                        <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-200 max-w-md truncate">
                          {log.subject}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {log.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Reporting & Manager Mail Action Bar */}
          <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                {scopeFullLabel} · Predictive Reports &amp; Manager Mails
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Generate PDF, Word, or Markdown health reports and send maintenance alerts to your team
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={emailingSummary}
                onClick={() => void handleEmailFleetSummary()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 text-neutral-500" />
                <span>{emailingSummary ? 'Preparing...' : 'Email Fleet Summary'}</span>
              </button>
              <button
                type="button"
                onClick={() => openDeptDirectory('directory')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-neutral-500" />
                <span>Manager Mails</span>
              </button>
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Create Maintenance Report</span>
              </button>
            </div>
          </div>

          {/* Row 1: 4 Milestone 2 KPI Cards */}
          <MaintenanceKpiCards
            kpis={fleet.kpis}
            buildingName={scopeShortName}
          />

          {/* Row 2: Health Distribution + Predictive Pipeline */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5">
              <AssetHealthDistribution
                distribution={fleet.kpis.health_distribution}
                totalAssets={fleet.kpis.assets_monitored}
                selectedTier={selectedTier}
                onSelectTier={setSelectedTier}
              />
            </div>
            <div className="lg:col-span-7">
              <PredictivePipelineCard
                metrics={fleet.pipeline_metrics}
                isRefreshing={isRefreshing}
                isSimulating={isSimulating}
                isRetraining={isRetraining}
                onRefreshHealth={() => void handleRefreshHealth()}
                onSimulateTelemetry={() => void handleSimulateTelemetry()}
                onRetrainModel={() => void handleRetrainModel()}
              />
            </div>
          </div>
        </>
      )}

      {/* Asset Inspection & Work Order Creation Modal */}
      <AssetInspectionModal
        assetId={inspectAssetId}
        onClose={() => setInspectAssetId(null)}
        onCreateWorkOrder={handleCreateWorkOrder}
        onAskAiDiagnostics={handleAskAiDiagnostics}
      />
    </div>
  );
}
