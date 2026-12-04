import {
  BUILDING_PROFILES,
  TimeHorizon,
  useEnergyDashboard,
  ZoneContextName,
} from '../../context/EnergyDashboardContext';
import { MILESTONE_DEFINITIONS } from './milestoneViews';

const ZONES: ZoneContextName[] = [
  'All Areas',
  'Floor 1',
  'Floor 2',
  'Cooling Plant',
  'Power Meters',
];

const HORIZONS: TimeHorizon[] = ['Now', '24 Hours', '7 Days', '30-Day Plan'];

export function MilestoneToolbar() {
  const {
    activeMilestone,
    activeSubView,
    activeBuildingId,
    maintenanceBuildingId,
    occupancyBuildingId,
    costBuildingId,
    activeZone,
    setActiveZone,
    activeHorizon,
    setActiveHorizon,
  } = useEnergyDashboard();

  const milestoneDef = MILESTONE_DEFINITIONS[activeMilestone];
  const currentView =
    milestoneDef.views.find((v) => v.key === activeSubView) ??
    milestoneDef.views[0];

  const currentBuildingScope =
    activeMilestone === 'M2'
      ? maintenanceBuildingId
      : activeMilestone === 'M3'
      ? occupancyBuildingId
      : activeMilestone === 'M4'
      ? costBuildingId
      : activeBuildingId;

  const scopeLabel =
    currentBuildingScope === 'ALL'
      ? 'All Buildings (Building A – Building C)'
      : BUILDING_PROFILES[currentBuildingScope].label;

  return (
    <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      {/* Left: Active Module & Active Sub-View Breadcrumb */}
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <h2 className="font-display font-semibold text-sm sm:text-base text-neutral-900 dark:text-neutral-100 truncate">
            {milestoneDef.title}
          </h2>
          <span className="text-neutral-300 dark:text-neutral-700">/</span>
          <span className="text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] truncate">
            {currentView.label}
          </span>
        </div>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
          {scopeLabel}
          {activeMilestone === 'M1' ? ` · ${activeZone} · ${activeHorizon}` : ''}
        </p>
      </div>

      {/* Right: Responsive M1 Zone & Horizon Controls below 2xl */}
      {activeMilestone === 'M1' && (
        <div className="flex 2xl:hidden items-center gap-1.5 shrink-0">
          <select
            aria-label="Zone filter"
            value={activeZone}
            onChange={(e) => setActiveZone(e.target.value as ZoneContextName)}
            className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2 text-xs text-neutral-700 dark:text-neutral-200"
          >
            {ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
          <select
            aria-label="Time horizon"
            value={activeHorizon}
            onChange={(e) => setActiveHorizon(e.target.value as TimeHorizon)}
            className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] px-2 text-xs text-neutral-700 dark:text-neutral-200"
          >
            {HORIZONS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
