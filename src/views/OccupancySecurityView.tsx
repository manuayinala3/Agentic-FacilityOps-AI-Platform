import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Mail,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  OccupancyForecastCard,
  OccupancyKpiCards,
  type OccupancyKpiTarget,
  SecurityWorkflowPanel,
  type SecurityWorkflowExternalFilter,
  type VisitorExternalFilter,
  VisitorTrackerCard,
  ZoneDistributionAndHeatmap,
} from '../components/occupancy';
import { BUILDING_PROFILES, useEnergyDashboard } from '../context/EnergyDashboardContext';
import type {
  OccupancySecurityInsight,
  OccupancySecurityOverviewResponse,
  OccupancyZoneRecord,
  SecurityEventRecord,
  SecurityIncidentStatus,
  VisitorPassRecord,
  VisitorStatus,
} from '../types/occupancySecurity';

export function OccupancySecurityView() {
  const {
    occupancyBuildingId,
    showToast,
    escalateViaEmail,
    askFacilityAnalyst,
    notificationLogs,
    openDeptDirectory,
    setReportModalOpen,
  } = useEnergyDashboard();

  const isAllBuildings = occupancyBuildingId === 'ALL';
  const scopeShortName = isAllBuildings
    ? 'All Buildings'
    : BUILDING_PROFILES[occupancyBuildingId].shortName;

  const zonesSectionRef = useRef<HTMLDivElement | null>(null);
  const securitySectionRef = useRef<HTMLDivElement | null>(null);
  const visitorsSectionRef = useRef<HTMLDivElement | null>(null);

  const [overview, setOverview] = useState<OccupancySecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [optimizingZoneId, setOptimizingZoneId] = useState<string | null>(null);
  const [isBatchOptimizing, setIsBatchOptimizing] = useState<boolean>(false);
  const [updatingEventId, setUpdatingEventId] = useState<number | null>(null);
  const [emailingEventId, setEmailingEventId] = useState<number | null>(null);
  const [creatingVisitor, setCreatingVisitor] = useState<boolean>(false);
  const [updatingVisitorId, setUpdatingVisitorId] = useState<string | null>(null);

  const [securityExternalFilter, setSecurityExternalFilter] =
    useState<SecurityWorkflowExternalFilter | null>(null);
  const [visitorExternalFilter, setVisitorExternalFilter] =
    useState<VisitorExternalFilter | null>(null);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/m3/overview?facility_id=${encodeURIComponent(occupancyBuildingId)}`
        );
        if (!res.ok) {
          throw new Error('Failed to load Occupancy & Security Intelligence telemetry.');
        }
        const data = (await res.json()) as OccupancySecurityOverviewResponse;
        setOverview(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch Occupancy & Security overview'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [occupancyBuildingId]
  );

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const scrollToRef = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleKpiSelect = (target: OccupancyKpiTarget) => {
    if (target === 'zones') {
      scrollToRef(zonesSectionRef);
      return;
    }
    if (target === 'visitors') {
      setVisitorExternalFilter({ status: 'ACTIVE_ONLY', nonce: Date.now() });
      scrollToRef(visitorsSectionRef);
      return;
    }
    if (target === 'unauthorized') {
      setSecurityExternalFilter({
        status: 'ALL',
        category: 'Access Control',
        ruleCode: null,
        nonce: Date.now(),
      });
      scrollToRef(securitySectionRef);
      return;
    }
    setSecurityExternalFilter({
      status: 'ALL',
      category: 'ALL',
      ruleCode: null,
      nonce: Date.now(),
    });
    scrollToRef(securitySectionRef);
  };

  const handleRerunSimulation = async () => {
    setIsSimulating(true);
    try {
      const res = await fetch('/api/m3/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: occupancyBuildingId }),
      });
      if (!res.ok) throw new Error('Agent benchmark simulation failed.');
      await loadOverview(true);
      showToast(
        `Re-ran Occupancy & Security Agents and forecast benchmark for ${scopeShortName}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed', true);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleOptimizeZone = async (zoneId: string) => {
    setOptimizingZoneId(zoneId);
    try {
      const res = await fetch(`/api/m3/zones/${encodeURIComponent(zoneId)}/optimize`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Zone optimization failed.');
      const data = (await res.json()) as { zone?: OccupancyZoneRecord };
      await loadOverview(true);
      showToast(
        `Optimized workspace & HVAC sync for ${data.zone?.zone_name || zoneId}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Optimization failed', true);
    } finally {
      setOptimizingZoneId(null);
    }
  };

  const handleOptimizeCrowdedZones = async () => {
    setIsBatchOptimizing(true);
    try {
      const res = await fetch('/api/m3/zones/optimize-crowded', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facility_id: occupancyBuildingId }),
      });
      if (!res.ok) throw new Error('Batch zone rebalancing failed.');
      const data = (await res.json()) as { zones_optimized?: number };
      await loadOverview(true);
      showToast(
        `Rebalanced ${data.zones_optimized ?? 0} high-density zone(s) and activated VAV airflow boost.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Batch rebalancing failed', true);
    } finally {
      setIsBatchOptimizing(false);
    }
  };

  const handleUpdateSecurityEvent = async (
    secId: number,
    updates: {
      status?: SecurityIncidentStatus;
      assigned_officer?: string;
      investigation_notes?: string;
    }
  ) => {
    setUpdatingEventId(secId);
    try {
      const res = await fetch(`/api/m3/security-events/${secId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error('Could not update security incident.');
      await loadOverview(true);
      showToast(
        updates.status
          ? `Incident #${secId} updated to ${updates.status}.`
          : `Saved investigation notes for incident #${secId}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Incident update failed', true);
    } finally {
      setUpdatingEventId(null);
    }
  };

  const handleEmailSecurityEvent = async (ev: SecurityEventRecord) => {
    setEmailingEventId(ev.sec_id);
    const evBuilding =
      BUILDING_PROFILES[ev.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      ev.facility_id;
    try {
      await escalateViaEmail({
        facilityId: ev.facility_id,
        departmentType: 'SECURITY',
        payloadType: 'ALERT',
        severity: ev.severity,
        subject: `Security Alert [${ev.severity}]: ${ev.event_type} — ${ev.zone_name} (${evBuilding})`,
        summaryText: `${ev.details} Badge/Camera: ${ev.camera_or_badge}. Assigned Officer: ${ev.assigned_officer}. Current Status: ${ev.status}.`,
        kpis: [
          { label: 'Event Type', value: ev.event_type },
          { label: 'Severity', value: ev.severity },
          { label: 'Zone', value: ev.zone_name },
          { label: 'Camera / Badge', value: ev.camera_or_badge },
        ],
        recommendations: [
          ev.investigation_notes ||
            `Dispatch ${ev.assigned_officer} to verify ${ev.zone_name} immediately.`,
          'Review CCTV clip and badge access logs before closing incident.',
        ],
        toastPrefix: `Security Alert #${ev.sec_id}`,
      });
    } finally {
      setEmailingEventId(null);
    }
  };

  const handleEmailFlaggedVisitor = (visitor: VisitorPassRecord) => {
    const visBuilding =
      BUILDING_PROFILES[visitor.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      visitor.facility_id;
    void escalateViaEmail({
      facilityId: visitor.facility_id,
      departmentType: 'SECURITY',
      payloadType: 'ALERT',
      severity: 'HIGH',
      subject: `Flagged Visitor Alert: ${visitor.visitor_name} (${visitor.badge_id}) — ${visBuilding}`,
      summaryText: `Visitor ${visitor.visitor_name} (${visitor.company}) assigned to ${visitor.assigned_zone} with host ${visitor.host_name} has been flagged for immediate escort verification.`,
      kpis: [
        { label: 'Badge ID', value: visitor.badge_id },
        { label: 'Assigned Zone', value: visitor.assigned_zone },
        { label: 'Host', value: visitor.host_name },
        { label: 'Expected Out', value: visitor.expected_out_at },
      ],
      recommendations: [
        `Contact host ${visitor.host_name} to confirm ${visitor.visitor_name}'s location.`,
        `Dispatch nearest security officer to ${visitor.assigned_zone}.`,
      ],
      toastPrefix: `Visitor ${visitor.badge_id}`,
    });
  };

  const handleAskAiSecurityEvent = (ev: SecurityEventRecord) => {
    const prompt = [
      `Investigate Security Event #${ev.sec_id} (${ev.event_type}) in ${ev.zone_name} (${ev.facility_id}):`,
      `- Category: ${ev.category} | Severity: ${ev.severity} | Status: ${ev.status}`,
      `- Camera/Badge: ${ev.camera_or_badge} | Assigned Officer: ${ev.assigned_officer}`,
      `- Details: ${ev.details}`,
      `- Investigation Notes: ${ev.investigation_notes || 'None yet'}`,
      `Recommend immediate containment steps, CCTV/badge correlation checks, and whether to escalate to Security Operations.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleAskAiZone = (zone: OccupancyZoneRecord) => {
    const prompt = [
      `Analyze occupancy and HVAC synchronization for ${zone.zone_name} (${zone.floor_label}, ${zone.category}, ${zone.facility_id}):`,
      `- Occupancy: ${zone.current_occupancy}/${zone.capacity} (${zone.utilization_pct}%) | Active Visitors: ${zone.active_visitors}`,
      `- Status: ${zone.status} | +4h Forecast: ${zone.forecast_next_4h_pct}% | Peak Window: ${zone.peak_window}`,
      `- HVAC Sync: ${zone.hvac_sync_status} | Security: ${zone.camera_count} cameras, ${zone.door_status}`,
      `Provide workspace allocation and energy-saving ventilation adjustments.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleTriggerInsightAction = (insight: OccupancySecurityInsight) => {
    if (insight.agent === 'Occupancy Agent' && insight.zone_id) {
      void handleOptimizeZone(insight.zone_id);
      return;
    }
    const prompt = `[${insight.agent}] ${insight.title} (${insight.facility_id}): ${insight.summary}. Recommend next operational action.`;
    void askFacilityAnalyst(prompt, true);
  };

  const handleFilterSecurityFromInsight = (insight: OccupancySecurityInsight) => {
    const ruleMatch = insight.insight_id.match(/INS-PRED-(R\d+)/);
    setSecurityExternalFilter({
      status: 'ALL',
      category: 'ALL',
      ruleCode: ruleMatch ? ruleMatch[1] : null,
      nonce: Date.now(),
    });
    scrollToRef(securitySectionRef);
  };

  const handleCreateVisitor = async (payload: {
    facility_id: string;
    visitor_name: string;
    company: string;
    host_name: string;
    assigned_zone: string;
    expected_out_at?: string;
  }): Promise<boolean> => {
    setCreatingVisitor(true);
    try {
      const res = await fetch('/api/m3/visitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        visitor?: { badge_id: string; visitor_name: string };
        error?: string;
      };
      if (!res.ok || !data.visitor) {
        throw new Error(data.error || 'Visitor check-in failed.');
      }
      await loadOverview(true);
      showToast(
        `Checked in ${data.visitor.visitor_name} with badge ${data.visitor.badge_id}.`
      );
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Visitor check-in failed', true);
      return false;
    } finally {
      setCreatingVisitor(false);
    }
  };

  const handleUpdateVisitorStatus = async (visitorId: string, status: VisitorStatus) => {
    setUpdatingVisitorId(visitorId);
    try {
      const res = await fetch(`/api/m3/visitors/${encodeURIComponent(visitorId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Visitor status update failed.');
      await loadOverview(true);
      showToast(`Visitor ${visitorId} marked ${status}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Visitor update failed', true);
    } finally {
      setUpdatingVisitorId(null);
    }
  };

  const recentSecurityLogs = notificationLogs
    .filter(
      (l) =>
        l.department_type === 'SECURITY' ||
        l.subject.toLowerCase().includes('security') ||
        l.subject.toLowerCase().includes('occupancy')
    )
    .slice(0, 6);

  if (loading && !overview) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-2xl border border-slate-200/80 dark:border-nocBorder bg-white dark:bg-nocCard animate-pulse" />
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 p-8 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
          {error || 'Unable to load Occupancy & Security Intelligence workspace.'}
        </p>
        <button
          type="button"
          onClick={() => void loadOverview(false)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-royalBlue text-white text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Loading</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Row 1: 4 Milestone 3 KPI Cards */}
      <OccupancyKpiCards
        kpis={overview.kpis}
        buildingName={scopeShortName}
        onSelectTarget={handleKpiSelect}
      />

      {/* Row 2: 24-Hour Occupancy Analytics & Forecasting (>= 80% Benchmark) + Agent Insights */}
      <OccupancyForecastCard
        hourlyForecast={overview.hourly_forecast}
        benchmark={overview.benchmark}
        insights={overview.insights}
        isSimulating={isSimulating}
        onRerunSimulation={() => void handleRerunSimulation()}
        onTriggerInsightAction={handleTriggerInsightAction}
        onFilterSecurityFromInsight={handleFilterSecurityFromInsight}
      />

      {/* Row 3: Zone Distribution + Occupancy Heatmap & HVAC Optimization */}
      <div ref={zonesSectionRef} className="scroll-mt-20">
        <ZoneDistributionAndHeatmap
          distribution={overview.category_distribution}
          zones={overview.zones}
          showBuildingLabel={isAllBuildings}
          optimizingZoneId={optimizingZoneId}
          isBatchOptimizing={isBatchOptimizing}
          onOptimizeZone={(zoneId) => void handleOptimizeZone(zoneId)}
          onOptimizeCrowded={() => void handleOptimizeCrowdedZones()}
          onAskAiZone={handleAskAiZone}
        />
      </div>

      {/* Row 4: Security Incident & Investigation Workflow */}
      <div ref={securitySectionRef} className="scroll-mt-20">
        <SecurityWorkflowPanel
          securityEvents={overview.security_events}
          securityRules={overview.security_rules}
          showBuildingLabel={isAllBuildings}
          updatingEventId={updatingEventId}
          emailingEventId={emailingEventId}
          externalFilter={securityExternalFilter}
          onUpdateEvent={handleUpdateSecurityEvent}
          onEmailSecurityEvent={(ev) => void handleEmailSecurityEvent(ev)}
          onAskAiSecurityEvent={handleAskAiSecurityEvent}
        />
      </div>

      {/* Row 5: Active Visitor Check-In & Movement Tracker */}
      <div ref={visitorsSectionRef} className="scroll-mt-20">
        <VisitorTrackerCard
          visitors={overview.visitors}
          zones={overview.zones}
          activeFacilityScope={occupancyBuildingId}
          showBuildingLabel={isAllBuildings}
          creatingVisitor={creatingVisitor}
          updatingVisitorId={updatingVisitorId}
          externalFilter={visitorExternalFilter}
          onCreateVisitor={handleCreateVisitor}
          onUpdateVisitorStatus={handleUpdateVisitorStatus}
          onEmailFlaggedVisitor={handleEmailFlaggedVisitor}
        />
      </div>

      {/* Row 6: Recent Sent Security & Occupancy Emails */}
      <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Recent Sent Security &amp; Occupancy Emails
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Security incident escalations and occupancy audit reports emailed to Manager Mails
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
              onClick={() => openDeptDirectory('logs')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-royalBlue dark:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All Sent Emails</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {recentSecurityLogs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-4 text-center text-xs text-slate-500 dark:text-slate-400">
            No security or occupancy emails sent yet. Click &ldquo;Email&rdquo; on any security incident or generate a Security &amp; Occupancy Report.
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
                {recentSecurityLogs.map((log) => (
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
                      {log.payload_type === 'REPORT' ? 'Report' : 'Security Alert'}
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
    </div>
  );
}
