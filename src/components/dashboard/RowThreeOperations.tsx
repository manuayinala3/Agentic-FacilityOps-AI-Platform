import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Filter,
  Mail,
  Minus,
  Plus,
  Sparkles,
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
    hvacSetpoint,
    adjustSetpoint,
    lightingToggles,
    toggleLighting,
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

    // Map any additional backend anomalies not already covered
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
        { label: 'Room Target', value: `${hvacSetpoint.toFixed(1)}°C` },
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

  const severityStyles: Record<
    AnomalyAlertItem['severity'],
    { card: string; badge: string; text: string }
  > = {
    Critical: {
      card: 'border-rose-200/80 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/30',
      badge: 'bg-rose-100 dark:bg-rose-900/70 text-roseRed dark:text-rose-300',
      text: 'text-roseRed dark:text-rose-400',
    },
    High: {
      card: 'border-amber-200/80 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/30',
      badge: 'bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-300',
      text: 'text-amber-700 dark:text-amber-400',
    },
    Medium: {
      card: 'border-blue-200/80 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/30',
      badge: 'bg-blue-100 dark:bg-blue-900/70 text-royalBlue dark:text-blue-300',
      text: 'text-royalBlue dark:text-blue-400',
    },
    Low: {
      card: 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-nocCardElevated/40',
      badge: 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
      text: 'text-slate-600 dark:text-slate-400',
    },
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Col 1: Cooling & Lights Schedule */}
      <div className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Cooling &amp; Lights Schedule — {activeBuildingMeta.shortName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Set comfortable room temperatures and automatic light timers
              </p>
            </div>
            <span className="font-mono text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-200/70 dark:border-emerald-800">
              High Efficiency
            </span>
          </div>

          {/* Room Temperature Stepper */}
          <div className="rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/70 dark:bg-nocCardElevated/60 p-3.5 mb-4 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slateDark dark:text-white">
                Target Room Temperature
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeBuildingMeta.shortName} cooling setting
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => adjustSetpoint(-0.5)}
                aria-label="Lower Target Temperature"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slateDark dark:text-white cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono font-bold text-base text-royalBlue dark:text-blue-400 w-16 text-center tabular-nums">
                {hvacSetpoint.toFixed(1)}°C
              </span>
              <button
                type="button"
                onClick={() => adjustSetpoint(0.5)}
                aria-label="Raise Target Temperature"
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slateDark dark:text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 24-Hour Lights Plan */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              <span>24-Hour Lights Plan</span>
              <span className="font-mono text-[10px] text-slate-400">Auto Timer On</span>
            </div>
            <div className="w-full h-7 rounded-lg overflow-hidden flex text-[10px] font-mono font-semibold border border-slate-200 dark:border-nocBorder">
              <div className="w-1/4 bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 flex items-center justify-center">
                12–6 AM (Quiet)
              </div>
              <div className="w-1/2 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center justify-center border-x border-slate-200 dark:border-nocBorder">
                6 AM–7 PM (Busy Hours)
              </div>
              <div className="w-1/4 bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 flex items-center justify-center">
                7 PM–12 AM
              </div>
            </div>
          </div>

          {/* 3 Toggle Switches */}
          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'office',
                  label: 'Office Floors',
                  sub: 'Keep lights at 80% brightness when people are working',
                },
                {
                  key: 'corridors',
                  label: 'Hallways & Stairs',
                  sub: 'Dim lights to 25% when hallways are empty',
                },
                {
                  key: 'daylight',
                  label: 'Auto Sun-Light Dimming',
                  sub: 'Lower indoor lights near sunny windows',
                },
              ] as const
            ).map((item) => {
              const enabled = lightingToggles[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-nocCardElevated/40"
                >
                  <div>
                    <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{item.sub}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleLighting(item.key)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      enabled ? 'bg-royalBlue' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                        enabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Col 2: Active Anomaly Alerts & Power Tips */}
      <div
        id="active-anomaly-alerts-card"
        className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors"
      >
        <div>
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 mb-3">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white flex items-center gap-2">
                <span>Active Anomaly Alerts — {activeBuildingMeta.shortName}</span>
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-roseRed dark:text-rose-300 border border-rose-200/70 dark:border-rose-800">
                  {filteredAlerts.length} of {alertItems.length}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Filter alerts by severity and affected system or email your Energy Manager
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded-full shrink-0 self-start">
              <Sparkles className="w-3 h-3" />
              Auto Email Ready
            </span>
          </div>

          {/* Filter Dropdown Bar: Severity & Affected System */}
          <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-nocCardElevated/70 border border-slate-200/80 dark:border-nocBorder mb-3.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
              <Filter className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
              Filter:
            </span>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-medium">Severity</span>
              <select
                aria-label="Filter alerts by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as AlertSeverityFilter)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-nocCard text-xs font-semibold text-slateDark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-royalBlue cursor-pointer"
              >
                <option value="ALL">All Severities</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-medium">System</span>
              <select
                aria-label="Filter alerts by affected system"
                value={systemFilter}
                onChange={(e) => setSystemFilter(e.target.value as AlertSystemFilter)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-nocCard text-xs font-semibold text-slateDark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-royalBlue cursor-pointer"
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
                className="ml-auto text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Filtered Anomaly Alerts List */}
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {filteredAlerts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  No alerts match Severity "{severityFilter}" and System "{systemFilter}".
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSeverityFilter('ALL');
                    setSystemFilter('ALL');
                  }}
                  className="mt-2 px-3 py-1 rounded-lg bg-royalBlue text-white text-[11px] font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Show All Alerts
                </button>
              </div>
            ) : (
              filteredAlerts.map((item) => {
                const style = severityStyles[item.severity];
                const isItemResolved =
                  (item.kind === 'primary_spike' && isBldgA && anomalyResolved) ||
                  Boolean(resolvedAlertIds[item.id]);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${style.card}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded font-bold uppercase ${style.badge}`}>
                          {item.severity}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-nocCard text-slate-700 dark:text-slate-200 font-semibold border border-slate-200/60 dark:border-slate-700">
                          {item.system}
                        </span>
                        <span className={`font-bold ${style.text}`}>{item.title}</span>
                      </div>
                      <span className={`font-semibold ${style.text}`}>{item.metricBadge}</span>
                    </div>

                    <p className="text-xs font-medium text-slateDark dark:text-slate-100 mt-1.5">
                      {item.description}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {item.kind === 'power_tip' ? (
                        rec1Status === 'applied' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Applied &amp; Saving Money ✓
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={applyRec1}
                              className="bg-royalBlue hover:bg-blue-700 text-white text-[11px] font-semibold py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer"
                            >
                              Apply Tip
                            </button>
                            <button
                              type="button"
                              onClick={dismissRec1}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                            >
                              Hide
                            </button>
                          </>
                        )
                      ) : isItemResolved ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Adjusted · Normal Power ✓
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
                          className="inline-flex items-center justify-center gap-1 bg-roseRed hover:bg-rose-700 text-white text-[11px] font-semibold py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer"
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
                        className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800 text-slateDark dark:text-slate-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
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
          className="mt-4 w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slateDark dark:text-white transition-colors cursor-pointer"
        >
          <Bot className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>Run {activeBuildingMeta.shortName} Energy Checkup (AI)</span>
        </button>
      </div>
    </section>
  );
}

