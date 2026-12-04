import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Filter,
  Mail,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

type AlertSeverityFilter = 'ALL' | 'Critical' | 'High' | 'Medium' | 'Low';
type AlertSystemFilter = 'ALL' | 'HVAC' | 'Lighting' | 'Equipment' | 'Other';

interface AnomalyAlertItem {
  id: string;
  title: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  system: 'HVAC' | 'Lighting' | 'Equipment' | 'Other';
  metricBadge: string;
  description: string;
  timestamp: string;
  kind: 'primary_spike' | 'power_tip' | 'detected_anomaly';
}

export function RowThreeOperations() {
  const {
    activeBuildingId,
    activeBuildingMeta,
    livePeakKw,
    rec1Status,
    applyRec1,
    dismissRec1,
    anomalyResolved,
    remediateAnomaly,
    askFacilityAnalyst,
    showToast,
    escalateViaEmail,
  } = useEnergyDashboard();

  const [escalatingId, setEscalatingId] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<AlertSeverityFilter>('ALL');
  const [systemFilter, setSystemFilter] = useState<AlertSystemFilter>('ALL');
  const [resolvedAlertIds, setResolvedAlertIds] = useState<Record<string, boolean>>({});
  const [backendAnomalies, setBackendAnomalies] = useState<
    Array<{
      energy_id?: string;
      timestamp?: string;
      predicted_type?: string;
      severity?: string;
      explanation?: string;
      electricity_usage?: number;
    }>
  >([]);

  const isBldgA = activeBuildingId === 'FAC-001';
  const savingPerDay = activeBuildingMeta.chillerSavingPerDay;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/energy/anomalies?facility_id=${activeBuildingId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { anomalies?: typeof backendAnomalies } | null) => {
        if (!cancelled && data && Array.isArray(data.anomalies)) {
          setBackendAnomalies(data.anomalies.slice(0, 6));
        }
      })
      .catch(() => {
        // ignore transient error
      });
    return () => {
      cancelled = true;
    };
  }, [activeBuildingId]);

  const alertItems = useMemo<AnomalyAlertItem[]>(() => {
    const baseItems: AnomalyAlertItem[] = [];

    if (isBldgA) {
      baseItems.push({
        id: 'ALT-1042',
        title: 'Zone B Cooling Spike (2:30 PM)',
        severity: 'Critical',
        system: 'HVAC',
        metricBadge: anomalyResolved ? 'Resolved (382 kW)' : '452 kW (+18%)',
        description: anomalyResolved
          ? 'Zone B cooling (VAV-B-04) was lowered by 12% and power use is back to normal.'
          : 'Zone B cooling (VAV-B-04) jumped 18% above normal at 2:30 PM. Lowering cooling by 12% fixes it right away.',
        timestamp: '14:30',
        kind: 'primary_spike',
      });
    } else {
      baseItems.push({
        id: `ALT-${activeBuildingId}-HVAC`,
        title: `${activeBuildingMeta.shortName} Afternoon Chiller Watch`,
        severity: 'High',
        system: 'HVAC',
        metricBadge: `Peak ${livePeakKw} kW`,
        description: `${activeBuildingMeta.label} afternoon cooling load reached ${livePeakKw} kW (${activeBuildingMeta.hvacPct}% HVAC share).`,
        timestamp: '14:30',
        kind: 'primary_spike',
      });
    }

    if (rec1Status !== 'dismissed') {
      baseItems.push({
        id: 'REC-041',
        title: `Afternoon Chiller Power Saving Tip (${activeBuildingMeta.shortName})`,
        severity: 'Medium',
        system: 'HVAC',
        metricBadge: `Save ₹${savingPerDay.toLocaleString('en-IN')}/day`,
        description: `Lower ${activeBuildingMeta.shortName} cooling power by 12% from 2 PM to 4 PM when electricity costs the most.`,
        timestamp: '14:00–16:00',
        kind: 'power_tip',
      });
    }

    baseItems.push(
      {
        id: `ALT-${activeBuildingId}-LTG`,
        title: `${activeBuildingMeta.shortName} After-Hours Floor Lighting Drift`,
        severity: 'Medium',
        system: 'Lighting',
        metricBadge: `${activeBuildingMeta.lightingPct}% Share`,
        description:
          'Perimeter office lights stayed at 85% brightness after 7:00 PM. Auto-dimming reduces wasted evening lighting power.',
        timestamp: '19:15',
        kind: 'detected_anomaly',
      },
      {
        id: `ALT-${activeBuildingId}-EQP`,
        title: `${activeBuildingMeta.shortName} Lab & Server Plug Load Surge`,
        severity: 'High',
        system: 'Equipment',
        metricBadge: '+2.8σ Load Spike',
        description:
          'Afternoon equipment and bench power rose above normal weekday baseline between 1:30 PM and 3:15 PM.',
        timestamp: '15:00',
        kind: 'detected_anomaly',
      },
      {
        id: `ALT-${activeBuildingId}-OTH`,
        title: `${activeBuildingMeta.shortName} Auxiliary Roof Fan Standby Draw`,
        severity: 'Low',
        system: 'Other',
        metricBadge: `${activeBuildingMeta.otherPct}% Share`,
        description:
          'Backup ventilation and elevator lobby exhaust fans are running slightly above nighttime idle baseline.',
        timestamp: '04:15',
        kind: 'detected_anomaly',
      }
    );

    if (backendAnomalies.length > 0) {
      const sample = backendAnomalies[0];
      const rawType = sample.predicted_type || '';
      const mappedSystem: AlertSystemFilter =
        rawType.includes('HVAC')
          ? 'HVAC'
          : rawType.includes('LIGHT')
          ? 'Lighting'
          : rawType.includes('EQUIPMENT')
          ? 'Equipment'
          : 'Other';
      const rawSev = (sample.severity || 'MEDIUM').toUpperCase();
      const mappedSev: AnomalyAlertItem['severity'] =
        rawSev === 'CRITICAL'
          ? 'Critical'
          : rawSev === 'HIGH'
          ? 'High'
          : rawSev === 'LOW'
          ? 'Low'
          : 'Medium';

      baseItems.push({
        id: sample.energy_id || `ALT-DB-${activeBuildingId}`,
        title: `14-Day Telemetry Detector: ${rawType.replace(/_/g, ' ') || 'Power Drift'}`,
        severity: mappedSev,
        system: mappedSystem,
        metricBadge: `${sample.electricity_usage ?? 68} kWh / 15m`,
        description:
          sample.explanation ||
          'Detected by the 98.22% accuracy multivariate anomaly detector over the 1,345-row dataset.',
        timestamp: (sample.timestamp || 'Recent').slice(-8, -3) || 'Recent',
        kind: 'detected_anomaly',
      });
    }

    return baseItems;
  }, [
    activeBuildingId,
    activeBuildingMeta,
    anomalyResolved,
    backendAnomalies,
    isBldgA,
    livePeakKw,
    rec1Status,
    savingPerDay,
  ]);

  const filteredAlerts = useMemo(() => {
    return alertItems.filter((item) => {
      const matchSeverity = severityFilter === 'ALL' || item.severity === severityFilter;
      const matchSystem = systemFilter === 'ALL' || item.system === systemFilter;
      return matchSeverity && matchSystem;
    });
  }, [alertItems, severityFilter, systemFilter]);

  const handleEscalateEnergy = async () => {
    setEscalatingId('REC-041');
    await escalateViaEmail({
      facilityId: activeBuildingId,
      departmentType: 'ENERGY',
      payloadType: 'ALERT',
      severity: 'HIGH',
      subject: `Energy Saving Tip: Lower Cooling Power (-12%) — ${activeBuildingMeta.shortName}`,
      summaryText: `Lowering cooling power in ${activeBuildingMeta.label} by 12% between 2 PM and 4 PM (when electricity rates are highest) will save ₹${savingPerDay.toLocaleString('en-IN')} per day.`,
      kpis: [
        { label: 'Building', value: activeBuildingMeta.shortName },
        { label: 'Power Cut', value: '-12%' },
        { label: 'Daily Savings', value: `₹${savingPerDay.toLocaleString('en-IN')} / day` },
        { label: 'Peak Window', value: '2:00 PM – 4:00 PM' },
      ],
      recommendations: [
        `Approve the 2 PM to 4 PM power-saving schedule for ${activeBuildingMeta.shortName}.`,
        'Keep an eye on room comfort while cooling power is lowered.',
      ],
      toastPrefix: 'Energy saving tip',
    });
    setEscalatingId(null);
  };

  const handleEscalateBuildingAlert = async (alertItem?: AnomalyAlertItem) => {
    const targetId = alertItem?.id || 'ALT-BLDG';
    setEscalatingId(targetId);
    if (isBldgA && (!alertItem || alertItem.id === 'ALT-1042')) {
      await escalateViaEmail({
        facilityId: 'FAC-001',
        departmentType: 'ENERGY',
        payloadType: 'ALERT',
        severity: 'CRITICAL',
        subject: 'High Power Alert: Zone B Cooling Spike (452 kW / +18%) — Building A',
        summaryText:
          'Zone B cooling unit VAV-B-04 in Building A jumped to 452 kW at 2:30 PM (normal is 382 kW). Lowering cooling by 12% fixes it right away.',
        kpis: [
          { label: 'Highest Power', value: `${livePeakKw} kW` },
          { label: 'Above Normal', value: '+18.0%' },
          { label: 'Unit', value: 'VAV-B-04' },
          { label: 'Alert Level', value: 'Critical' },
        ],
        recommendations: [
          'Lower Zone B cooling (VAV-B-04) by 12% right away.',
          'Check the cooling valve on Floor 2 to make sure it is not stuck open.',
        ],
        toastPrefix: 'High Power Alert',
      });
    } else {
      await escalateViaEmail({
        facilityId: activeBuildingId,
        departmentType: 'ENERGY',
        payloadType: 'ALERT',
        severity:
          alertItem?.severity === 'Critical'
            ? 'CRITICAL'
            : alertItem?.severity === 'High'
            ? 'HIGH'
            : alertItem?.severity === 'Low'
            ? 'LOW'
            : 'MEDIUM',
        subject: `${alertItem?.title || `Afternoon Peak Summary (${livePeakKw} kW)`} — ${activeBuildingMeta.shortName}`,
        summaryText:
          alertItem?.description ||
          `${activeBuildingMeta.label} reached an afternoon peak of ${livePeakKw} kW and is running within normal limits.`,
        kpis: [
          { label: 'Building', value: activeBuildingMeta.shortName },
          { label: 'System', value: alertItem?.system || 'HVAC' },
          { label: 'Severity', value: alertItem?.severity || 'Medium' },
          { label: 'Reading', value: alertItem?.metricBadge || `${livePeakKw} kW` },
        ],
        recommendations: [
          `Review ${alertItem?.system || 'HVAC'} schedule in ${activeBuildingMeta.shortName}.`,
        ],
        toastPrefix: 'Anomaly alert email',
      });
    }
    setEscalatingId(null);
  };

  const severityTone: Record<
    AnomalyAlertItem['severity'],
    { tag: string; metric: string }
  > = {
    Critical: {
      tag: 'text-rose-700 dark:text-rose-400',
      metric: 'text-rose-700 dark:text-rose-400',
    },
    High: {
      tag: 'text-amber-700 dark:text-amber-400',
      metric: 'text-amber-700 dark:text-amber-400',
    },
    Medium: {
      tag: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
      metric: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
    },
    Low: {
      tag: 'text-neutral-500 dark:text-neutral-400',
      metric: 'text-neutral-600 dark:text-neutral-400',
    },
  };

  return (
    <section>
      <div
        id="active-anomaly-alerts-card"
        className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between"
      >
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3">
            <div>
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                <span>Active Anomaly Alerts — {activeBuildingMeta.shortName}</span>
                <span className="font-mono text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  ({filteredAlerts.length} of {alertItems.length})
                </span>
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Filter alerts by severity and affected system or email your Energy Manager
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200 dark:border-neutral-800 mb-3.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              <Filter className="w-3.5 h-3.5" />
              Filter
            </span>

            <label className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
              <span>Severity</span>
              <select
                aria-label="Filter alerts by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as AlertSeverityFilter)}
                className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
              >
                <option value="ALL">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300">
              <span>System</span>
              <select
                aria-label="Filter alerts by affected system"
                value={systemFilter}
                onChange={(e) => setSystemFilter(e.target.value as AlertSystemFilter)}
                className="px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
              >
                <option value="ALL">All Systems</option>
                <option value="HVAC">HVAC</option>
                <option value="Lighting">Lighting</option>
                <option value="Equipment">Equipment</option>
                <option value="Other">Other</option>
              </select>
            </label>

            {(severityFilter !== 'ALL' || systemFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSeverityFilter('ALL');
                  setSystemFilter('ALL');
                }}
                className="ml-auto text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Alerts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
            {filteredAlerts.length === 0 ? (
              <div className="md:col-span-2 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center">
                <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                  No alerts match Severity &ldquo;{severityFilter}&rdquo; and System &ldquo;{systemFilter}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSeverityFilter('ALL');
                    setSystemFilter('ALL');
                  }}
                  className="mt-2 px-3 py-1.5 rounded-md bg-[#2B4C7E] text-white text-xs font-medium hover:bg-[#223D66] transition-colors cursor-pointer"
                >
                  Show All Alerts
                </button>
              </div>
            ) : (
              filteredAlerts.map((item) => {
                const tone = severityTone[item.severity];
                const isItemResolved =
                  (item.kind === 'primary_spike' && isBldgA && anomalyResolved) ||
                  Boolean(resolvedAlertIds[item.id]);

                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 p-3.5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`font-semibold uppercase ${tone.tag}`}>
                            {item.severity}
                          </span>
                          <span className="text-neutral-300 dark:text-neutral-700">·</span>
                          <span className="text-neutral-500 dark:text-neutral-400">{item.system}</span>
                        </div>
                        <span className={`font-semibold ${tone.metric}`}>{item.metricBadge}</span>
                      </div>

                      <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mt-1.5">
                        {item.title}
                      </h3>

                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-2">
                      {item.kind === 'power_tip' ? (
                        rec1Status === 'applied' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Applied &amp; Saving
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={applyRec1}
                              className="bg-[#2B4C7E] hover:bg-[#223D66] text-white text-[11px] font-medium py-1.5 px-2.5 rounded-md transition-colors cursor-pointer"
                            >
                              Apply Tip
                            </button>
                            <button
                              type="button"
                              onClick={dismissRec1}
                              className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 cursor-pointer"
                            >
                              Hide
                            </button>
                          </>
                        )
                      ) : isItemResolved ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Adjusted · Normal
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.kind === 'primary_spike' && isBldgA) {
                              remediateAnomaly('Zone B Cooling');
                            } else {
                              setResolvedAlertIds((prev) => ({ ...prev, [item.id]: true }));
                              showToast(
                                `Adjusted ${item.system} schedule for ${activeBuildingMeta.shortName}: alert resolved.`
                              );
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1 bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-medium py-1.5 px-2.5 rounded-md transition-colors cursor-pointer"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>
                            {item.kind === 'primary_spike' && isBldgA
                              ? 'Lower Cooling 12%'
                              : `Fix ${item.system}`}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={escalatingId === item.id}
                        onClick={() =>
                          item.kind === 'power_tip'
                            ? void handleEscalateEnergy()
                            : void handleEscalateBuildingAlert(item)
                        }
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="w-3 h-3" />
                        <span>
                          {escalatingId === item.id ? 'Sending...' : 'Email Energy Manager'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            showToast(`Checking ${activeBuildingMeta.shortName} power and cooling with AI Helper...`);
            void askFacilityAnalyst(
              `Check ${activeBuildingMeta.label} electricity and cooling numbers and tell me the easiest ways to save power and money.`,
              true
            );
          }}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer"
        >
          <Bot className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
          <span>Run {activeBuildingMeta.shortName} Energy Checkup (AI)</span>
        </button>
      </div>
    </section>
  );
}
