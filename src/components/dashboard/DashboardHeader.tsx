import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  FileText,
  Mail,
  Menu,
  Users,
  X,
} from 'lucide-react';
import {
  BUILDING_LIST,
  TimeHorizon,
  useEnergyDashboard,
  ZoneContextName,
} from '../../context/EnergyDashboardContext';
import {
  MILESTONE_DEFINITIONS,
  MILESTONE_ORDER,
} from '../navigation/milestoneViews';
import { NavigationDrawer } from '../navigation/NavigationDrawer';

const ZONES: ZoneContextName[] = [
  'All Areas',
  'Floor 1',
  'Floor 2',
  'Cooling Plant',
  'Power Meters',
];

const HORIZONS: TimeHorizon[] = ['Now', '24 Hours', '7 Days', '30-Day Plan'];

export function DashboardHeader() {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
    activeMilestone,
    setActiveMilestone,
    maintenanceBuildingId,
    setMaintenanceBuildingId,
    occupancyBuildingId,
    setOccupancyBuildingId,
    costBuildingId,
    setCostBuildingId,
    activeBuildingId,
    setActiveBuildingId,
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

  const currentBuildingScope =
    activeMilestone === 'M2'
      ? maintenanceBuildingId
      : activeMilestone === 'M3'
      ? occupancyBuildingId
      : activeMilestone === 'M4'
      ? costBuildingId
      : activeBuildingId;

  const setBuildingScope = (val: 'ALL' | 'FAC-001' | 'FAC-002' | 'FAC-003') => {
    if (activeMilestone === 'M2') setMaintenanceBuildingId(val);
    else if (activeMilestone === 'M3') setOccupancyBuildingId(val);
    else if (activeMilestone === 'M4') setCostBuildingId(val);
    else if (val !== 'ALL') setActiveBuildingId(val);
  };

  return (
    <>
      {showAnomalyBanner && (
        <div className="border-b border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/60 text-neutral-900 dark:text-neutral-100 px-4 py-2 text-xs">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                <strong className="font-semibold">High Power Alert (Building A):</strong> Zone B cooling reached{' '}
                <strong className="font-mono">452 kW</strong> at 2:30 PM (18% above normal).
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
                      'Zone B cooling unit (VAV-B-04) jumped to 452 kW at 2:30 PM (normal is 382 kW). Lowering the cooling by 12% is recommended.',
                    kpis: [
                      { label: 'Highest Power', value: '452 kW' },
                      { label: 'Above Normal', value: '+18.0%' },
                      { label: 'Cooling Unit', value: 'VAV-B-04' },
                      { label: 'Alert Level', value: 'Urgent' },
                    ],
                    recommendations: [
                      'Lower Zone B cooling (unit VAV-B-04) by 12% right away.',
                      'Check the cooling valve on Floor 2 to make sure it is not stuck open.',
                    ],
                    toastPrefix: 'High Power Alert',
                  })
                }
                className="inline-flex items-center gap-1 border border-rose-300 dark:border-rose-800 bg-white dark:bg-neutral-900 hover:bg-rose-100/60 dark:hover:bg-rose-900/50 text-rose-800 dark:text-rose-200 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mail className="w-3 h-3" />
                <span>Email Energy Manager</span>
              </button>
              <button
                type="button"
                onClick={() => remediateAnomaly('Zone B Cooling')}
                className="bg-rose-700 hover:bg-rose-800 text-white px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                Lower Cooling by 12%
              </button>
              <button
                type="button"
                onClick={dismissAnomalyBanner}
                aria-label="Hide alert banner"
                className="text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0D1117]/95 backdrop-blur-sm border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          {/* Left Zone: Existing Hamburger Drawer Trigger + Brand Title */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              className="p-2 -ml-2 rounded-lg border border-transparent hover:border-neutral-200 dark:hover:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="font-display text-[15px] font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight whitespace-nowrap shrink-0">
              FacilityOps
            </span>
          </div>

          {/* Center Zone (Desktop xl+): Top-Level Module Switcher */}
          <nav
            aria-label="Modules"
            className="hidden xl:flex items-center gap-0.5 rounded-lg bg-neutral-100/80 dark:bg-neutral-900/80 p-1 border border-neutral-200/80 dark:border-neutral-800 min-w-0 overflow-x-auto"
          >
            {MILESTONE_ORDER.map((mKey) => {
              const def = MILESTONE_DEFINITIONS[mKey];
              const isActive = activeMilestone === mKey;
              return (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => setActiveMilestone(mKey)}
                  aria-current={isActive ? 'page' : undefined}
                  title={def.subtitle}
                  className={`px-2 2xl:px-2.5 py-1 rounded-md text-[11px] 2xl:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#2B4C7E] text-white font-semibold'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-white/70 dark:hover:bg-neutral-800/70'
                  }`}
                >
                  {def.milestoneLabel}
                </button>
              );
            })}
          </nav>

          {/* Right Zone: Scope Selector + Primary Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="header-building-select">
              Choose building
            </label>
            <select
              id="header-building-select"
              value={currentBuildingScope}
              onChange={(e) =>
                setBuildingScope(
                  e.target.value as 'ALL' | 'FAC-001' | 'FAC-002' | 'FAC-003'
                )
              }
              className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
            >
              {activeMilestone !== 'M1' && <option value="ALL">All Buildings</option>}
              {BUILDING_LIST.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.shortName}
                </option>
              ))}
            </select>

            {activeMilestone === 'M1' && (
              <>
                <label className="sr-only" htmlFor="header-zone-select">
                  Select building zone
                </label>
                <select
                  id="header-zone-select"
                  value={activeZone}
                  onChange={(e) => setActiveZone(e.target.value as ZoneContextName)}
                  className="hidden 2xl:block h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>

                <label className="sr-only" htmlFor="header-horizon-select">
                  Select time horizon
                </label>
                <select
                  id="header-horizon-select"
                  value={activeHorizon}
                  onChange={(e) => setActiveHorizon(e.target.value as TimeHorizon)}
                  className="hidden 2xl:block h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-[#2B4C7E] cursor-pointer"
                >
                  {HORIZONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </>
            )}

            <button
              type="button"
              onClick={() => openDeptDirectory('directory')}
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Manager Emails"
            >
              <Users className="w-3.5 h-3.5 text-neutral-500" />
              <span className="hidden xl:inline">Emails</span>
            </button>

            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-neutral-500" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>

            <button
              type="button"
              onClick={() => openReportModal('pdf')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Create Report</span>
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Module Strip (always visible across top bar below xl) */}
        <nav
          aria-label="Modules"
          className="xl:hidden border-t border-neutral-100 dark:border-neutral-800 px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto"
        >
          {MILESTONE_ORDER.map((mKey) => {
            const def = MILESTONE_DEFINITIONS[mKey];
            const isActive = activeMilestone === mKey;
            return (
              <button
                key={mKey}
                type="button"
                onClick={() => setActiveMilestone(mKey)}
                aria-current={isActive ? 'page' : undefined}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#2B4C7E] text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-300 bg-neutral-100/80 dark:bg-neutral-900 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                {def.milestoneLabel}
              </button>
            );
          })}
        </nav>
      </header>

      <NavigationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
