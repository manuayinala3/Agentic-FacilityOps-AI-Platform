import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Mail, RefreshCw, Search, X } from 'lucide-react';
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
    activeSubView,
    setActiveSubView,
    occupancyBuildingId,
    notificationLogs,
    openDeptDirectory,
    showToast,
    escalateViaEmail,
    askFacilityAnalyst,
  } = useEnergyDashboard();

  const isAllBuildings = occupancyBuildingId === 'ALL';
  const scopeShortName = isAllBuildings
    ? 'All Buildings'
    : BUILDING_PROFILES[occupancyBuildingId].shortName;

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
  const [securityLogSearch, setSecurityLogSearch] = useState<string>('');

  const securityEmailLogs = useMemo(() => {
    const base = notificationLogs.filter(
      (l) => l.department_type === 'SECURITY' || l.department_type === 'OCCUPANCY'
    );
    const q = securityLogSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((l) =>
      `${l.subject} ${l.recipient_name} ${l.recipient_email} ${l.payload_type} ${l.sent_at}`
        .toLowerCase()
        .includes(q)
    );
  }, [notificationLogs, securityLogSearch]);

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

  const handleKpiSelect = (target: OccupancyKpiTarget) => {
    if (target === 'zones') {
      setActiveSubView('overview');
      return;
    }
    if (target === 'visitors') {
      setVisitorExternalFilter({ status: 'ACTIVE_ONLY', nonce: Date.now() });
      setActiveSubView('visitors');
      return;
    }
    if (target === 'unauthorized') {
      setSecurityExternalFilter({
        status: 'ALL',
        category: 'Access Control',
        ruleCode: null,
        nonce: Date.now(),
      });
      setActiveSubView('logs');
      return;
    }
    setSecurityExternalFilter({
      status: 'ALL',
      category: 'ALL',
      ruleCode: null,
      nonce: Date.now(),
    });
    setActiveSubView('logs');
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
        `Updated people forecast and security checks for ${scopeShortName}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refresh failed', true);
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
      if (!res.ok) throw new Error('Room cooling adjustment failed.');
      const data = (await res.json()) as { zone?: OccupancyZoneRecord };
      await loadOverview(true);
      showToast(
        `Adjusted cooling and space balance for ${data.zone?.zone_name || zoneId}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Adjustment failed', true);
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
      if (!res.ok) throw new Error('Could not balance crowded rooms.');
      const data = (await res.json()) as { zones_optimized?: number };
      await loadOverview(true);
      showToast(
        `Balanced cooling and airflow in ${data.zones_optimized ?? 0} busy room(s).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Balance failed', true);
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
    const bName =
      BUILDING_PROFILES[ev.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      ev.facility_id;
    const prompt = [
      `Please explain Security Alert #${ev.sec_id} (${ev.event_type}) in ${ev.zone_name}, ${bName} using simple, everyday English:`,
      `- Type: ${ev.category} | Priority: ${ev.severity} | Status: ${ev.status}`,
      `- Camera or Badge: ${ev.camera_or_badge} | Officer: ${ev.assigned_officer}`,
      `- Details: ${ev.details}`,
      `- Notes so far: ${ev.investigation_notes || 'None yet'}`,
      `Tell us what happened, what to check on camera or badge logs, and what the security guard should do next.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleAskAiZone = (zone: OccupancyZoneRecord) => {
    const bName =
      BUILDING_PROFILES[zone.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      zone.facility_id;
    const prompt = [
      `Please explain in simple English how busy ${zone.zone_name} (${zone.floor_label}, ${zone.category}, ${bName}) is and how to adjust cooling:`,
      `- People Inside: ${zone.current_occupancy}/${zone.capacity} (${zone.utilization_pct}%) | Guests: ${zone.active_visitors}`,
      `- Crowd Status: ${zone.status} | Next 4 Hours: ${zone.forecast_next_4h_pct}% | Busiest Time: ${zone.peak_window}`,
      `- Cooling Mode: ${zone.hvac_sync_status} | Security: ${zone.camera_count} cameras, ${zone.door_status}`,
      `Give plain-English suggestions for balancing seating and saving cooling power.`,
    ].join('\n');
    void askFacilityAnalyst(prompt, true);
  };

  const handleTriggerInsightAction = (insight: OccupancySecurityInsight) => {
    if (insight.agent === 'Occupancy Agent' && insight.zone_id) {
      void handleOptimizeZone(insight.zone_id);
      return;
    }
    const bName =
      BUILDING_PROFILES[insight.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
      'All Buildings';
    const prompt = `Explain in simple words: ${insight.title} (${bName}) — ${insight.summary}. What simple next step should our team take?`;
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
    setActiveSubView('logs');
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

  if (error || !overview) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#141923] p-8 text-center space-y-3">
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          {error || 'Unable to load Occupancy & Security Intelligence workspace.'}
        </p>
        <button
          type="button"
          onClick={() => void loadOverview(false)}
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
        <OccupancyForecastCard
          hourlyForecast={overview.hourly_forecast}
          benchmark={overview.benchmark}
          insights={overview.insights}
          isSimulating={isSimulating}
          onRerunSimulation={() => void handleRerunSimulation()}
          onTriggerInsightAction={handleTriggerInsightAction}
          onFilterSecurityFromInsight={handleFilterSecurityFromInsight}
        />
      ) : activeSubView === 'logs' ? (
        <>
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

          <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                    Sent Security &amp; Crowd Alert Emails ({securityEmailLogs.length})
                  </h3>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  History of R1–R10 security alerts and flagged visitor emails sent to your security team
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={securityLogSearch}
                    onChange={(e) => setSecurityLogSearch(e.target.value)}
                    placeholder="Search sent emails..."
                    aria-label="Search security alert emails"
                    className="h-8 pl-8 pr-7 w-48 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
                  />
                  {securityLogSearch && (
                    <button
                      type="button"
                      onClick={() => setSecurityLogSearch('')}
                      aria-label="Clear security log search"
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
                  <span>All Sent Emails</span>
                </button>
              </div>
            </div>

            {securityEmailLogs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                No security or occupancy alert emails sent yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      <th className="py-2.5 px-3 font-medium">Sent At</th>
                      <th className="py-2.5 px-3 font-medium">Sent To</th>
                      <th className="py-2.5 px-3 font-medium">Subject</th>
                      <th className="py-2.5 px-3 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {securityEmailLogs.slice(0, 15).map((log) => (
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
      ) : activeSubView === 'visitors' ? (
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
      ) : (
        <>
          <OccupancyKpiCards
            kpis={overview.kpis}
            buildingName={scopeShortName}
            onSelectTarget={handleKpiSelect}
          />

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
        </>
      )}
    </div>
  );
}
