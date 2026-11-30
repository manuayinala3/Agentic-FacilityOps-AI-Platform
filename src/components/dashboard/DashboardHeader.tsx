import {
  AlertTriangle,
  Bot,
  Building2,
  FileSpreadsheet,
  FileText,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_LIST,
  TimeHorizon,
  useEnergyDashboard,
  ZoneContextName,
} from '../../context/EnergyDashboardContext';

const ZONES: ZoneContextName[] = [
  'All Areas',
  'Floor 1',
  'Floor 2',
  'Cooling Plant',
  'Power Meters',
];

const HORIZONS: TimeHorizon[] = ['Now', '24 Hours', '7 Days', '30-Day Plan'];

export function DashboardHeader() {
  const {
    activeMilestone,
    setActiveMilestone,
    maintenanceBuildingId,
    setMaintenanceBuildingId,
    occupancyBuildingId,
    setOccupancyBuildingId,
    themeMode,
    setThemeMode,
    activeBuildingId,
    setActiveBuildingId,
    activeBuildingMeta,
    activeZone,
    setActiveZone,
    activeHorizon,
    setActiveHorizon,
    scrubberIndex,
    anomalyResolved,
    bannerDismissed,
    dismissAnomalyBanner,
    remediateAnomaly,
    openReportModal,
    setAiDrawerOpen,
    openDeptDirectory,
    escalateViaEmail,
  } = useEnergyDashboard();

  const showAnomalyBanner =
    activeMilestone === 'M1' &&
    activeBuildingId === 'FAC-001' &&
    scrubberIndex === 8 &&
    !anomalyResolved &&
    !bannerDismissed;

  return (
    <>
      {showAnomalyBanner && (
        <div className="bg-rose-600 dark:bg-rose-700 text-white px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 transition-all">
          <div className="flex items-center gap-2 max-w-[1440px] mx-auto w-full justify-between flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-2 w-2 rounded-full bg-white animate-ping shrink-0" />
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>HIGH POWER ALERT (Building A):</strong> Zone B cooling used too much
                electricity at <strong>2:30 PM (452 kW — 18% higher than normal)</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void escalateViaEmail({
                    facilityId: 'FAC-001',
                    departmentType: 'ENERGY',
                    payloadType: 'ALERT',
                    severity: 'CRITICAL',
                    subject: 'High Power Alert: Zone B Cooling Spike (452 kW / +18%) — Building A',
                    summaryText:
                      'Zone B cooling unit VAV-B-04 jumped to 452 kW at 2:30 PM (normal is 382 kW). Lowering cooling by 12% is recommended.',
                    kpis: [
                      { label: 'Highest Power', value: '452 kW' },
                      { label: 'Above Normal', value: '+18.0%' },
                      { label: 'Unit', value: 'VAV-B-04' },
                      { label: 'Alert Level', value: 'Urgent' },
                    ],
                    recommendations: [
                      'Lower Zone B cooling (VAV-B-04) by 12% right away.',
                      'Check the cooling valve on Floor 2 to make sure it is not stuck open.',
                    ],
                    toastPrefix: 'High Power Alert',
                  })
                }
                className="inline-flex items-center gap-1 bg-rose-800/70 hover:bg-rose-900 text-white border border-rose-300/40 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3 h-3" />
                <span>Email Energy Manager</span>
              </button>
              <button
                type="button"
                onClick={() => remediateAnomaly('Zone B Cooling')}
                className="bg-white text-rose-700 hover:bg-rose-50 px-3 py-1 rounded-md text-[11px] font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Lower Cooling by 12%
              </button>
              <button
                type="button"
                onClick={dismissAnomalyBanner}
                aria-label="Hide alert banner"
                className="text-rose-200 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="bg-white/95 dark:bg-nocCard/95 backdrop-blur-md border-b border-slate-200 dark:border-nocBorder sticky top-0 z-30 transition-colors">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 space-y-2.5">
          {/* Top Row: Platform Branding, Milestone Switcher, and Primary Actions */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
            {/* Branding + Active Building Context */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-royalBlue to-tealAccent flex items-center justify-center text-white shadow-sm shrink-0">
                  {activeMilestone === 'M1' ? (
                    <Zap className="w-5 h-5" />
                  ) : activeMilestone === 'M2' ? (
                    <Wrench className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h1 className="font-display font-bold text-lg text-slateDark dark:text-white tracking-tight leading-none whitespace-nowrap">
                    Agentic FacilityOps AI Platform
                  </h1>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 whitespace-nowrap">
                    {activeMilestone === 'M1'
                      ? `${activeBuildingMeta.label} (${activeBuildingId}) · ${activeZone}`
                      : activeMilestone === 'M2'
                      ? maintenanceBuildingId === 'ALL'
                        ? 'All Buildings (FAC-001 – FAC-003) · Predictive Asset & Vibration Monitoring'
                        : `${activeBuildingMeta.label} (${activeBuildingId}) · Predictive Asset & Vibration Monitoring`
                      : occupancyBuildingId === 'ALL'
                      ? 'All Buildings (FAC-001 – FAC-003) · Occupancy & Security Intelligence'
                      : `${activeBuildingMeta.label} (${activeBuildingId}) · Occupancy & Security Intelligence`}
                  </p>
                </div>
              </div>

              {/* Milestone Switcher Tabs */}
              <nav
                aria-label="Platform Modules"
                className="flex items-center bg-slate-100/90 dark:bg-nocCardElevated p-1 rounded-xl border border-slate-200/80 dark:border-nocBorder shrink-0 overflow-x-auto"
              >
                <button
                  type="button"
                  onClick={() => setActiveMilestone('M1')}
                  className={
                    activeMilestone === 'M1'
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/70 dark:border-slate-700 whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                  }
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>Energy Intelligence</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMilestone('M2')}
                  className={
                    activeMilestone === 'M2'
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/70 dark:border-slate-700 whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                  }
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>Predictive Maintenance</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMilestone('M3')}
                  className={
                    activeMilestone === 'M3'
                      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/70 dark:border-slate-700 whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                  }
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Occupancy &amp; Security</span>
                </button>
              </nav>
            </div>

            {/* Theme Switcher, Team Emails, Ask AI Helper & Reports */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Light / Dark Mode Switcher */}
              <div
                className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-1 rounded-lg border border-slate-200/70 dark:border-nocBorder"
                title="Switch Light or Dark Mode"
              >
                <button
                  type="button"
                  onClick={() => setThemeMode('light')}
                  className={
                    themeMode === 'light'
                      ? 'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-white text-slateDark shadow-sm whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      : 'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                  }
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThemeMode('dark')}
                  className={
                    themeMode === 'dark'
                      ? 'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-nocCard text-white shadow-sm whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      : 'flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                  }
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>

              {/* Team Manager Emails & Alerts Directory */}
              <button
                type="button"
                onClick={() => openDeptDirectory('directory')}
                className="inline-flex items-center gap-1.5 border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-slateDark dark:text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                <span>
                  {activeMilestone === 'M1'
                    ? 'Energy Manager Emails'
                    : activeMilestone === 'M2'
                    ? 'Maintenance Team Emails'
                    : 'Security & Occupancy Emails'}
                </span>
              </button>

              {/* AI Helper Trigger */}
              <button
                type="button"
                onClick={() => setAiDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Ask AI Helper</span>
              </button>

              {/* Export CSV */}
              <button
                type="button"
                onClick={() => openReportModal('csv')}
                className="inline-flex items-center gap-1.5 border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-slateDark dark:text-white text-xs font-semibold px-3 py-2 rounded-lg shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Export CSV</span>
              </button>

              {/* Create Report */}
              <button
                type="button"
                onClick={() => openReportModal('pdf')}
                className="inline-flex items-center gap-1.5 bg-royalBlue hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Create Report</span>
              </button>
            </div>
          </div>

          {/* Second Row: Aligned Buildings List + Contextual Selectors */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-nocBorder/80">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Unified Building Switcher (with All Buildings portfolio tab in M2) */}
              <div
                className="flex items-center bg-slate-100/90 dark:bg-nocCardElevated/80 p-1 rounded-xl border border-slate-200/70 dark:border-nocBorder shrink-0"
                role="group"
                aria-label="Choose Building"
              >
                <Building2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 ml-2 mr-1.5 shrink-0" />
                {(activeMilestone === 'M2' || activeMilestone === 'M3') && (
                  <button
                    type="button"
                    onClick={() =>
                      activeMilestone === 'M2'
                        ? setMaintenanceBuildingId('ALL')
                        : setOccupancyBuildingId('ALL')
                    }
                    className={
                      (activeMilestone === 'M2'
                        ? maintenanceBuildingId === 'ALL'
                        : occupancyBuildingId === 'ALL')
                        ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/60 dark:border-slate-700 whitespace-nowrap shrink-0 transition-all cursor-pointer'
                        : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                    }
                  >
                    All Buildings
                  </button>
                )}
                {BUILDING_LIST.map((bldg) => {
                  const isActive =
                    activeMilestone === 'M2'
                      ? maintenanceBuildingId === bldg.id
                      : activeMilestone === 'M3'
                      ? occupancyBuildingId === bldg.id
                      : activeBuildingId === bldg.id;
                  return (
                    <button
                      key={bldg.id}
                      type="button"
                      onClick={() =>
                        activeMilestone === 'M2'
                          ? setMaintenanceBuildingId(bldg.id)
                          : activeMilestone === 'M3'
                          ? setOccupancyBuildingId(bldg.id)
                          : setActiveBuildingId(bldg.id)
                      }
                      className={
                        isActive
                          ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/60 dark:border-slate-700 whitespace-nowrap shrink-0 transition-all cursor-pointer'
                          : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      }
                    >
                      {bldg.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Building Area Selector (Milestone 1) */}
              {activeMilestone === 'M1' ? (
                <nav
                  className="flex items-center bg-slate-100/90 dark:bg-nocCardElevated/80 p-1 rounded-xl border border-slate-200/70 dark:border-nocBorder overflow-x-auto"
                  aria-label="Building Area Selector"
                >
                  {ZONES.map((zone) => {
                    const isActive = activeZone === zone;
                    return (
                      <button
                        key={zone}
                        type="button"
                        onClick={() => setActiveZone(zone)}
                        className={
                          isActive
                            ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm border border-slate-200/50 dark:border-slate-700 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer'
                            : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                        }
                      >
                        {isActive && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
                        )}
                        <span>{zone}</span>
                      </button>
                    );
                  })}
                </nav>
              ) : activeMilestone === 'M2' ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
                  ISO 10816 Vibration &amp; Thermal Diagnostics · RUL Failure Prediction · Autonomous Work Orders
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
                  Occupancy Heatmaps &amp; Space Analytics · Access Control &amp; CCTV Alerts · Usage Forecasting
                </p>
              )}
            </div>

            {activeMilestone === 'M1' && (
              <div className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-1 rounded-xl border border-slate-200/70 dark:border-nocBorder self-start xl:self-auto">
                {HORIZONS.map((horizon) => {
                  const isActive = activeHorizon === horizon;
                  return (
                    <button
                      key={horizon}
                      type="button"
                      onClick={() => setActiveHorizon(horizon)}
                      className={
                        isActive
                          ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-nocCard text-slateDark dark:text-white shadow-sm whitespace-nowrap shrink-0 transition-all cursor-pointer'
                          : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white whitespace-nowrap shrink-0 transition-all cursor-pointer'
                      }
                    >
                      {horizon}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
