import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Mail,
  RefreshCw,
  Send,
  Users,
  XCircle,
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
    maintenanceBuildingId,
    showToast,
    escalateViaEmail,
    askFacilityAnalyst,
    notificationLogs,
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

  const recentMaintenanceLogs = notificationLogs
    .filter(
      (l) =>
        l.department_type === 'MAINTENANCE' || l.payload_type === 'MAINTENANCE_TICKET'
    )
    .slice(0, 6);

  if (loading && !fleet) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-2xl border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard animate-pulse" />
      </div>
    );
  }

  if (error || !fleet) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
          {error || 'Unable to load Predictive Maintenance workspace.'}
        </p>
        <button
          type="button"
          onClick={() => void loadFleet(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-royalBlue text-white text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Reporting & Manager Mail Action Bar */}
      <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slateDark dark:text-white truncate">
            {scopeFullLabel} · Predictive Reports &amp; Manager Mails
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Generate PDF, Word, or Markdown health reports and send maintenance alerts to your team
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={emailingSummary}
            onClick={() => void handleEmailFleetSummary()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
            <span>{emailingSummary ? 'Preparing...' : 'Email Fleet Summary'}</span>
          </button>
          <button
            type="button"
            onClick={() => openDeptDirectory('directory')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
            <span>Manager Mails</span>
          </button>
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Interactive Facility Floor Plan & Zone Overlays */}
      <FacilityFloorPlan
        defaultOverlay="maintenance"
        assets={fleet.assets}
        buildingScope={maintenanceBuildingId}
        onInspectAsset={(id) => setInspectAssetId(id)}
      />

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

      {/* Row 4: Predictive Work Orders & Autonomous Dispatch Table */}
      <WorkOrderTable
        workOrders={fleet.work_orders}
        dispatchingNo={dispatchingNo}
        emailingNo={emailingNo}
        onDispatch={(no, status, tech) => void handleDispatchWorkOrder(no, status, tech)}
        onEmailManager={(wo) => void handleEmailWorkOrder(wo)}
        onInspectAsset={(id) => setInspectAssetId(id)}
        showBuildingLabel={isAllBuildings}
      />

      {/* Row 5: Monitored Equipment Fleet Grid */}
      <AssetFleetGrid
        assets={fleet.assets}
        selectedTier={selectedTier}
        onSelectTier={setSelectedTier}
        onInspectAsset={(id) => setInspectAssetId(id)}
        showBuildingLabel={isAllBuildings}
      />

      {/* Row 6: Recent Sent Maintenance Emails, Reports & Repair Tickets */}
      <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Recent Sent Maintenance Emails, Reports &amp; Repair Tickets
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reports, escalations, and work orders emailed to your Maintenance Manager team
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Create &amp; Email Report</span>
            </button>
            <button
              type="button"
              onClick={() => openDeptDirectory('directory')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
              <span>Manager Mails</span>
            </button>
            <button
              type="button"
              onClick={() => openDeptDirectory('logs')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-royalBlue dark:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All Sent Emails</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentMaintenanceLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No maintenance emails sent yet. Click &ldquo;Email&rdquo; on any work order, send a Fleet Summary, or create a Maintenance Report to notify your Manager Mails contacts.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-semibold">Time Sent</th>
                  <th className="py-2 pr-4 font-semibold">Sent To</th>
                  <th className="py-2 pr-4 font-semibold">Type</th>
                  <th className="py-2 pr-4 font-semibold">Subject &amp; File</th>
                  <th className="py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentMaintenanceLogs.map((log) => (
                  <tr
                    key={log.log_id}
                    onClick={() => openDeptDirectory('logs')}
                    className="hover:bg-slate-50 dark:hover:bg-nocCardElevated/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {log.sent_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="font-semibold text-slateDark dark:text-white">
                        {log.recipient_name}
                      </span>
                      <span className="ml-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {log.recipient_email}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {log.payload_type === 'REPORT'
                        ? 'Report'
                        : log.payload_type === 'MAINTENANCE_TICKET'
                        ? 'Ticket'
                        : 'Alert'}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-200 max-w-md">
                      <div className="truncate">{log.subject}</div>
                      {log.attachment_name && (
                        <div className="font-mono text-[10px] text-royalBlue dark:text-blue-400 truncate">
                          File: {log.attachment_name}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          log.status === 'SENT'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-roseRed dark:text-rose-400'
                        }`}
                      >
                        {log.status === 'SENT' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {log.status === 'SENT' ? 'Sent' : 'Failed'} ·{' '}
                          {log.delivery_mode === 'SANDBOX' ? 'Test Mode' : 'Gmail SMTP'}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
