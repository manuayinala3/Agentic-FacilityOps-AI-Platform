import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  CostRecommendationsPanel,
  CrossAgentHealthMatrix,
  CrossAgentOrchestratorPanel,
  ExecutiveKpiCards,
  type ExecutiveKpiTarget,
  ExecutiveLogsPanel,
  OpexBudgetChart,
  VendorOptimizationCard,
} from '../components/executive';
import {
  BUILDING_PROFILES,
  type BuildingId,
  useEnergyDashboard,
} from '../context/EnergyDashboardContext';
import type {
  M4AgentCode,
  M4CostRecommendation,
  M4ExecutiveAnalyticsResponse,
  M4OrchestrateResponse,
  M4OverviewResponse,
  M4RoiReportResponse,
  VendorActionTag,
} from '../types/costExecutive';

export function CostExecutiveView() {
  const {
    activeSubView,
    setActiveSubView,
    costBuildingId,
    setCostBuildingId,
    showToast,
    escalateViaEmail,
    askFacilityAnalyst,
  } = useEnergyDashboard();

  const isAllBuildings = costBuildingId === 'ALL';
  const scopeShortName = isAllBuildings
    ? 'All Buildings'
    : BUILDING_PROFILES[costBuildingId].shortName;

  const [overview, setOverview] = useState<M4OverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<M4ExecutiveAnalyticsResponse | null>(
    null
  );
  const [roiReport, setRoiReport] = useState<M4RoiReportResponse | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [executingRecId, setExecutingRecId] = useState<string | null>(null);
  const [optimizingVendorId, setOptimizingVendorId] = useState<string | null>(null);
  const [isOrchestrating, setIsOrchestrating] = useState<boolean>(false);
  const [lastOrchestrationResult, setLastOrchestrationResult] =
    useState<M4OrchestrateResponse | null>(null);

  const loadWorkspaceData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      const q = encodeURIComponent(costBuildingId);
      try {
        const [ovRes, anRes, roiRes] = await Promise.all([
          fetch(`/api/m4/overview?facility_id=${q}`),
          fetch(`/api/m4/analytics?facility_id=${q}`),
          fetch(`/api/m4/roi-report?facility_id=${q}`),
        ]);

        if (!ovRes.ok || !anRes.ok || !roiRes.ok) {
          throw new Error('Could not load the Cost & Executive page.');
        }

        const [ovJson, anJson, roiJson] = (await Promise.all([
          ovRes.json(),
          anRes.json(),
          roiRes.json(),
        ])) as [
          M4OverviewResponse,
          M4ExecutiveAnalyticsResponse,
          M4RoiReportResponse,
        ];

        setOverview(ovJson);
        setAnalytics(anJson);
        setRoiReport(roiJson);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load the Cost & Executive page right now.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [costBuildingId]
  );

  useEffect(() => {
    void loadWorkspaceData(false);
  }, [loadWorkspaceData]);

  const handleKpiSelect = (target: ExecutiveKpiTarget) => {
    if (target === 'opex' || target === 'crossAgent') {
      setActiveSubView('charts');
    } else if (target === 'vendors') {
      setActiveSubView('orchestration');
    } else {
      setActiveSubView('overview');
    }
  };

  const handleExecuteRecommendation = async (recId: string) => {
    setExecutingRecId(recId);
    try {
      const res = await fetch(
        `/api/m4/recommendations/${encodeURIComponent(recId)}/execute`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ executed_by: 'FacilityOps Executive' }),
        }
      );
      if (!res.ok) throw new Error('Could not apply this savings action.');
      const data = (await res.json()) as {
        status: string;
        recommendation: M4CostRecommendation;
      };
      await loadWorkspaceData(true);
      showToast(
        data.status === 'already_executed'
          ? `${data.recommendation.rec_id} was already applied.`
          : `Applied ${data.recommendation.rec_id}: saving ₹${Math.round(
              data.recommendation.monthly_savings_usd
            ).toLocaleString('en-IN')}/mo.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not apply savings',
        true
      );
    } finally {
      setExecutingRecId(null);
    }
  };

  const handleOptimizeVendor = async (
    vendorId: string,
    action: VendorActionTag
  ) => {
    setOptimizingVendorId(vendorId);
    try {
      const res = await fetch(
        `/api/m4/vendors/${encodeURIComponent(vendorId)}/optimize`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        }
      );
      if (!res.ok) throw new Error('Could not update vendor contract.');
      await loadWorkspaceData(true);
      const friendlyAction =
        action === 'Consolidate'
          ? 'Combine Contracts'
          : action === 'Renegotiate'
          ? 'Lower Rate'
          : action === 'Monitor'
          ? 'Keep Watching'
          : 'Looking Good';
      showToast(`Updated contract plan to "${friendlyAction}".`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not update contract',
        true
      );
    } finally {
      setOptimizingVendorId(null);
    }
  };

  const handleRunOrchestration = async (
    triggerAgent: M4AgentCode,
    focus?: string
  ) => {
    setIsOrchestrating(true);
    try {
      const res = await fetch('/api/m4/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facility_id: costBuildingId,
          trigger_agent: triggerAgent,
          focus,
        }),
      });
      if (!res.ok) throw new Error('Smart coordination check failed.');
      const data = (await res.json()) as M4OrchestrateResponse;
      setLastOrchestrationResult(data);
      await loadWorkspaceData(true);
      showToast(
        `Finished "${data.orchestration_event.playbook_name}" across your building systems.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Smart coordination failed',
        true
      );
    } finally {
      setIsOrchestrating(false);
    }
  };

  const handleAskAiRecommendation = (rec: M4CostRecommendation) => {
    const bName =
      rec.facility_id === 'ALL'
        ? 'All Buildings'
        : BUILDING_PROFILES[rec.facility_id as BuildingId]?.shortName || rec.facility_id;
    const prompt = [
      `Explain in simple everyday English how this savings idea works for ${bName}: ${rec.title} (${rec.rec_id})`,
      `- Area or Equipment: ${rec.target_asset_or_zone}`,
      `- Money Saved: ₹${rec.monthly_savings_usd.toLocaleString('en-IN')}/month (₹${rec.annual_savings_usd.toLocaleString('en-IN')}/year) | Work Level: ${rec.effort} | Pays back in ${rec.payback_months} months`,
      `- Status: ${rec.status === 'Executed' ? 'Already Done' : 'Ready to Apply'}`,
      `- Details: ${rec.description}`,
      `Give clear step-by-step actions, anything to watch out for (comfort, machines, or safety), and how much it helps our monthly budget.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleEmailRecommendation = (rec: M4CostRecommendation) => {
    const bName =
      rec.facility_id === 'ALL'
        ? 'All Buildings'
        : BUILDING_PROFILES[rec.facility_id as BuildingId]?.shortName || rec.facility_id;
    void escalateViaEmail({
      facilityId: rec.facility_id === 'ALL' ? 'FAC-001' : rec.facility_id,
      departmentType: 'EXECUTIVE_COST',
      payloadType: 'ALERT',
      severity: rec.effort === 'High' ? 'HIGH' : 'MEDIUM',
      subject: `Money-Saving Action (${bName}): ${rec.title} — Save ₹${Math.round(
        rec.monthly_savings_usd
      ).toLocaleString('en-IN')}/mo`,
      summaryText: `${rec.description} Area: ${rec.target_asset_or_zone}. Building: ${bName}. Status: ${rec.status === 'Executed' ? 'Done' : 'Ready to Apply'}.`,
      kpis: [
        {
          label: 'Monthly Savings',
          value: `₹${Math.round(rec.monthly_savings_usd).toLocaleString('en-IN')}`,
        },
        {
          label: 'Yearly Savings',
          value: `₹${Math.round(rec.annual_savings_usd).toLocaleString('en-IN')}`,
        },
        { label: 'Work Level', value: rec.effort },
        { label: 'Pays Back In', value: `${rec.payback_months} mo` },
      ],
      recommendations: [
        `Approve and apply ${rec.title} in ${bName} (${rec.target_asset_or_zone}).`,
        'Check next month’s utility and repair bills to confirm the savings.',
      ],
      toastPrefix: `Savings Action ${rec.rec_id}`,
    });
  };

  if (loading && !overview) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] animate-pulse" />
      </div>
    );
  }

  if (error || !overview || !analytics || !roiReport) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#141923] p-8 text-center space-y-3">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          {error || 'Could not load the Cost & Executive page right now.'}
        </p>
        <button
          type="button"
          onClick={() => void loadWorkspaceData(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {activeSubView === 'charts' ? (
        <>
          <OpexBudgetChart
            opexLedger={overview.opex_ledger}
            opexForecast30d={analytics.opex_forecast_30d}
            budgetAlerts={analytics.budget_alerts}
            roiSummary={roiReport.roi_summary}
            categoryRoiBreakdown={roiReport.category_roi_breakdown}
          />

          <CrossAgentHealthMatrix
            crossAgentMatrix={overview.cross_agent_matrix}
            correlations={analytics.cross_agent_correlations}
            buildingBenchmarks={overview.building_benchmarks}
            isOrchestrating={isOrchestrating}
            onRunPlaybook={(agent, focus) =>
              void handleRunOrchestration(agent, focus)
            }
            onSelectBuilding={(facilityId) => setCostBuildingId(facilityId)}
          />
        </>
      ) : activeSubView === 'orchestration' ? (
        <>
          <CrossAgentOrchestratorPanel
            orchestrationLogs={overview.orchestration_logs}
            resourceAllocationPlan={analytics.resource_allocation_plan}
            lastOrchestrationResult={lastOrchestrationResult}
            isOrchestrating={isOrchestrating}
            onRunOrchestration={handleRunOrchestration}
          />

          <VendorOptimizationCard
            vendors={overview.vendor_contracts}
            optimizingVendorId={optimizingVendorId}
            onOptimizeVendor={handleOptimizeVendor}
          />
        </>
      ) : activeSubView === 'logs' ? (
        <ExecutiveLogsPanel
          orchestrationLogs={overview.orchestration_logs}
          budgetAlerts={analytics.budget_alerts}
        />
      ) : (
        <>
          <ExecutiveKpiCards
            kpis={overview.kpis}
            buildingName={scopeShortName}
            onSelectTarget={handleKpiSelect}
          />

          <CostRecommendationsPanel
            recommendations={overview.recommendations}
            executingRecId={executingRecId}
            onExecuteRecommendation={handleExecuteRecommendation}
            onAskAiRecommendation={handleAskAiRecommendation}
            onEmailRecommendation={handleEmailRecommendation}
          />
        </>
      )}
    </div>
  );
}
