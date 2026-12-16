import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  List,
  Lock,
  Search,
  Sparkles,
  ThermometerSun,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { BUILDING_PROFILES } from '../../context/EnergyDashboardContext';
import type {
  OccupancyZoneRecord,
  ZoneCategory,
  ZoneCategoryDistribution,
  ZoneDensityStatus,
} from '../../types/occupancySecurity';

interface ZoneDistributionAndHeatmapProps {
  distribution: ZoneCategoryDistribution[];
  zones: OccupancyZoneRecord[];
  showBuildingLabel: boolean;
  optimizingZoneId: string | null;
  isBatchOptimizing?: boolean;
  onOptimizeZone: (zoneId: string) => void;
  onOptimizeCrowded?: () => void;
  onAskAiZone: (zone: OccupancyZoneRecord) => void;
}

const CATEGORIES: ('ALL' | ZoneCategory)[] = [
  'ALL',
  'Office Floors',
  'Meeting Rooms',
  'Common Areas',
  'Parking Areas',
];

const DENSITY_FILTERS: ('ALL' | ZoneDensityStatus)[] = [
  'ALL',
  'Overcrowded',
  'High Density',
  'Normal',
  'Underutilized',
];

function getDensityTone(status: OccupancyZoneRecord['status']) {
  switch (status) {
    case 'Overcrowded':
      return {
        surface: 'bg-white dark:bg-neutral-900/40 border border-rose-200 dark:border-rose-900/60',
        bar: 'bg-rose-600',
        text: 'text-rose-600 dark:text-rose-400',
      };
    case 'High Density':
      return {
        surface: 'bg-white dark:bg-neutral-900/40 border border-amber-200 dark:border-amber-900/60',
        bar: 'bg-amber-500',
        text: 'text-amber-700 dark:text-amber-400',
      };
    case 'Underutilized':
      return {
        surface: 'bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800',
        bar: 'bg-[#52719E]',
        text: 'text-[#2B4C7E] dark:text-[#7BA6E0]',
      };
    default:
      return {
        surface: 'bg-white dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800',
        bar: 'bg-emerald-600',
        text: 'text-emerald-700 dark:text-emerald-400',
      };
  }
}

export function ZoneDistributionAndHeatmap({
  distribution,
  zones,
  showBuildingLabel,
  optimizingZoneId,
  isBatchOptimizing = false,
  onOptimizeZone,
  onOptimizeCrowded,
  onAskAiZone,
}: ZoneDistributionAndHeatmapProps) {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | ZoneCategory>('ALL');
  const [densityFilter, setDensityFilter] = useState<'ALL' | ZoneDensityStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortByHighest, setSortByHighest] = useState<boolean>(false);
  const [distViewMode, setDistViewMode] = useState<'list' | 'bar'>('list');
  const [hoveredBarCat, setHoveredBarCat] = useState<ZoneCategory | null>(null);

  const crowdedCount = useMemo(
    () =>
      zones.filter(
        (z) => z.status === 'Overcrowded' || z.status === 'High Density'
      ).length,
    [zones]
  );

  const filteredZones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = zones.filter((z) => {
      if (selectedCategory !== 'ALL' && z.category !== selectedCategory) return false;
      if (densityFilter !== 'ALL' && z.status !== densityFilter) return false;
      if (q) {
        const hay = `${z.zone_name} ${z.floor_label} ${z.category} ${z.hvac_sync_status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (!sortByHighest) return matched;
    return [...matched].sort((a, b) => b.utilization_pct - a.utilization_pct);
  }, [densityFilter, searchQuery, selectedCategory, sortByHighest, zones]);

  const totalCurrent = useMemo(
    () => distribution.reduce((sum, d) => sum + d.current_occupancy, 0),
    [distribution]
  );
  const totalCapacity = useMemo(
    () => distribution.reduce((sum, d) => sum + d.capacity, 0),
    [distribution]
  );

  const hasActiveZoneFilters =
    selectedCategory !== 'ALL' || densityFilter !== 'ALL' || searchQuery.trim().length > 0;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Zone Occupancy Distribution */}
      <div className="lg:col-span-5 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors flex flex-col">
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              People by Room Type
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              How full offices, meeting rooms, shared spaces, and parking are right now
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] tabular-nums">
              {totalCurrent}/{totalCapacity}
            </span>
            <div
              role="group"
              aria-label="Distribution view mode"
              className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-0.5"
            >
              <button
                type="button"
                onClick={() => setDistViewMode('list')}
                title="List View"
                className={`p-1 rounded-md cursor-pointer transition-colors ${
                  distViewMode === 'list'
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDistViewMode('bar')}
                title="Bar Chart View"
                className={`p-1 rounded-md cursor-pointer transition-colors ${
                  distViewMode === 'bar'
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {distViewMode === 'list' ? (
          <div className="flex-1 flex flex-col justify-between gap-2.5">
            {distribution.map((item) => {
              const isSelected = selectedCategory === item.category;
              const barColor =
                item.utilization_pct >= 90
                  ? 'bg-rose-600'
                  : item.utilization_pct >= 75
                  ? 'bg-amber-500'
                  : item.utilization_pct <= 40
                  ? 'bg-[#52719E]'
                  : 'bg-[#2B4C7E]';

              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) => (prev === item.category ? 'ALL' : item.category))
                  }
                  className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 dark:border-[#7BA6E0] dark:bg-[#2B4C7E]/15'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        {item.category}
                      </span>
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                        · {item.zone_count} {item.zone_count === 1 ? 'room' : 'rooms'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {item.current_occupancy}/{item.capacity}
                      </span>
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {item.utilization_pct}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.min(100, item.utilization_pct)}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span>{item.active_visitors} guests inside</span>
                    <span className={isSelected ? 'text-[#2B4C7E] dark:text-[#7BA6E0] font-medium' : ''}>
                      {isSelected ? 'Filtered (click to show all)' : 'Click to filter rooms'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          (() => {
            const maxCap = Math.max(
              100,
              ...distribution.map((d) => Math.max(d.capacity, d.current_occupancy))
            );
            const svgW = 420;
            const svgH = 340;
            const padL = 38;
            const padR = 14;
            const padT = 8;
            const padB = 26;
            const plotW = svgW - padL - padR;
            const plotH = svgH - padT - padB;
            const colW = plotW / Math.max(1, distribution.length);
            const activeHover =
              distribution.find((d) => d.category === hoveredBarCat) ||
              distribution.find((d) => d.category === selectedCategory) ||
              distribution[0] ||
              null;

            return (
              <div className="flex-1 flex flex-col justify-between gap-1.5">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  preserveAspectRatio="xMidYMin meet"
                  className="w-full flex-1 min-h-[280px] overflow-visible select-none"
                  role="img"
                  aria-label="Zone occupancy vs capacity bar chart"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((r) => {
                    const y = padT + plotH * (1 - r);
                    return (
                      <g key={r}>
                        <line
                          x1={padL}
                          x2={svgW - padR}
                          y1={y}
                          y2={y}
                          className="stroke-neutral-200 dark:stroke-neutral-800"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-neutral-400 dark:fill-neutral-500 text-[10px] font-mono"
                        >
                          {Math.round(maxCap * r)}
                        </text>
                      </g>
                    );
                  })}

                  {distribution.map((item, idx) => {
                    const cx = padL + colW * idx + colW / 2;
                    const capH = Math.max(4, (item.capacity / maxCap) * plotH);
                    const occH = Math.max(4, (item.current_occupancy / maxCap) * plotH);
                    const visH = Math.max(2, (item.active_visitors / maxCap) * plotH);
                    const barW = 20;
                    const isSelected = selectedCategory === item.category;
                    const isHovered = hoveredBarCat === item.category;
                    const occColor =
                      item.utilization_pct >= 90
                        ? '#E11D48'
                        : item.utilization_pct >= 75
                        ? '#D97706'
                        : '#2B4C7E';

                    return (
                      <g
                        key={item.category}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredBarCat(item.category)}
                        onMouseLeave={() => setHoveredBarCat(null)}
                        onClick={() =>
                          setSelectedCategory((prev) =>
                            prev === item.category ? 'ALL' : item.category
                          )
                        }
                      >
                        {(isHovered || isSelected) && (
                          <rect
                            x={cx - colW * 0.42}
                            y={padT}
                            width={colW * 0.84}
                            height={plotH}
                            rx="6"
                            className="fill-neutral-100/80 dark:fill-neutral-800/50"
                          />
                        )}
                        <rect
                          x={cx - barW - 2}
                          y={padT + plotH - capH}
                          width={barW}
                          height={capH}
                          rx="3"
                          className="fill-neutral-200 dark:fill-neutral-700"
                        />
                        <rect
                          x={cx + 2}
                          y={padT + plotH - occH}
                          width={barW}
                          height={occH}
                          rx="3"
                          fill={occColor}
                          stroke={isSelected ? '#111827' : 'none'}
                          strokeWidth={isSelected ? 1.5 : 0}
                        />
                        <rect
                          x={cx + 2}
                          y={padT + plotH - visH}
                          width={barW}
                          height={visH}
                          rx="2"
                          fill="#10B981"
                        />
                        <text
                          x={cx + 12}
                          y={padT + plotH - occH - 5}
                          textAnchor="middle"
                          className="fill-neutral-800 dark:fill-neutral-200 text-[10px] font-mono font-semibold"
                        >
                          {item.utilization_pct}%
                        </text>
                        <text
                          x={cx}
                          y={svgH - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-medium ${
                            isSelected || isHovered
                              ? 'fill-[#2B4C7E] dark:fill-[#7BA6E0]'
                              : 'fill-neutral-500 dark:fill-neutral-400'
                          }`}
                        >
                          {item.category.replace(' Areas', '').replace(' Rooms', ' Rms')}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 dark:border-neutral-800 pt-2.5 text-[11px]">
                  <div className="flex items-center gap-3 text-neutral-600 dark:text-neutral-300">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-neutral-200 dark:bg-neutral-700 inline-block" />
                      Max Seats
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#2B4C7E] inline-block" />
                      People Inside
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                      Guests
                    </span>
                  </div>
                  {activeHover && (
                    <span className="font-mono text-neutral-800 dark:text-neutral-200 tabular-nums">
                      {activeHover.category}: {activeHover.current_occupancy}/{activeHover.capacity} ({activeHover.active_visitors} guests)
                    </span>
                  )}
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* Occupancy Heatmap & Space/HVAC Optimization */}
      <div className="lg:col-span-7 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Room Crowding Map &amp; Smart Cooling
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Room headcount, door/camera status, and one-click cooling adjustments
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {crowdedCount > 0 && onOptimizeCrowded && (
              <button
                type="button"
                disabled={isBatchOptimizing}
                onClick={onOptimizeCrowded}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <ThermometerSun className="w-3.5 h-3.5" />
                <span>
                  {isBatchOptimizing
                    ? 'Balancing...'
                    : `Balance Busy Rooms (${crowdedCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSortByHighest((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sortByHighest
                  ? 'border-[#2B4C7E]/50 bg-[#2B4C7E]/5 dark:bg-[#2B4C7E]/15 text-[#2B4C7E] dark:text-[#7BA6E0]'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              <ArrowDownUp className="w-3 h-3" />
              <span>{sortByHighest ? 'Most Full First' : 'Sort: Most Full'}</span>
            </button>
          </div>
        </div>

        {/* Category + Density + Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div
            role="group"
            aria-label="Filter rooms by area type"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-0.5"
          >
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }`}
                >
                  {cat === 'ALL' ? 'All Rooms' : cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter rooms by crowd level"
              value={densityFilter}
              onChange={(e) =>
                setDensityFilter(e.target.value as 'ALL' | ZoneDensityStatus)
              }
              className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-[11px] font-medium text-neutral-800 dark:text-neutral-200"
            >
              {DENSITY_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL'
                    ? 'All Crowd Levels'
                    : st === 'Underutilized'
                    ? 'Lightly Used'
                    : st === 'High Density'
                    ? 'Busy'
                    : st === 'Overcrowded'
                    ? 'Crowded'
                    : st}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search room or floor..."
                aria-label="Search rooms by name or floor"
                className="w-40 sm:w-44 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] pl-7 pr-7 py-1.5 text-[11px] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear room search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredZones.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 py-8 text-xs text-neutral-500 dark:text-neutral-400 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800">
            <span>No rooms match your filter.</span>
            {hasActiveZoneFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setDensityFilter('ALL');
                  setSearchQuery('');
                }}
                className="text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
              >
                Show All Rooms
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[430px] overflow-y-auto pr-1">
            {filteredZones.map((zone, idx) => {
              const tone = getDensityTone(zone.status);
              const buildingShort =
                BUILDING_PROFILES[zone.facility_id as keyof typeof BUILDING_PROFILES]?.shortName ||
                zone.facility_id;
              const isOptimizing = optimizingZoneId === zone.zone_id;
              const isSynced =
                zone.hvac_sync_status === 'Overflow Rebalanced + VAV Auto' ||
                zone.hvac_sync_status === 'VAV Fresh-Air Boost Active' ||
                zone.hvac_sync_status === 'Eco Setback Active';
              const needsAction =
                zone.status === 'Overcrowded' ||
                zone.status === 'High Density' ||
                zone.status === 'Underutilized';
              const spanOddLast =
                filteredZones.length % 2 === 1 && idx === filteredZones.length - 1;

              return (
                <div
                  key={zone.zone_id}
                  className={`rounded-lg p-3.5 transition-colors ${tone.surface} ${
                    spanOddLast ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        {showBuildingLabel && (
                          <>
                            <Building2 className="w-3 h-3 shrink-0" />
                            <span>{buildingShort}</span>
                            <span>·</span>
                          </>
                        )}
                        <span>{zone.floor_label}</span>
                        <span>·</span>
                        <span>{zone.category}</span>
                      </div>
                      <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100 truncate mt-0.5">
                        {zone.zone_name}
                      </h3>
                    </div>

                    <span className={`text-[11px] font-semibold shrink-0 ${tone.text}`}>
                      {zone.status === 'Underutilized'
                        ? 'Lightly Used'
                        : zone.status === 'High Density'
                        ? 'Busy'
                        : zone.status === 'Overcrowded'
                        ? 'Crowded'
                        : zone.status}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-neutral-900 dark:text-neutral-100 font-semibold">
                      <Users className="w-3.5 h-3.5 text-neutral-400" />
                      <span>
                        {zone.current_occupancy}/{zone.capacity}
                      </span>
                      <span className="text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
                        ({zone.active_visitors} guests)
                      </span>
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                      {zone.utilization_pct}%
                    </div>
                  </div>

                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                      style={{ width: `${Math.min(100, zone.utilization_pct)}%` }}
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-300 font-mono">
                    <span className="inline-flex items-center gap-1">
                      {isSynced ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Wind className="w-3 h-3 text-neutral-400" />
                      )}
                      {zone.hvac_sync_status}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Camera className="w-3 h-3 text-neutral-400" />
                      {zone.camera_count} cams
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-neutral-400" />
                      {zone.door_status}
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                    {zone.recommended_action}
                  </p>

                  <div className="mt-2.5 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                      Next 4h: {zone.forecast_next_4h_pct}% · Busiest {zone.peak_window}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAskAiZone(zone)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Ask AI</span>
                      </button>
                      <button
                        type="button"
                        disabled={isOptimizing}
                        onClick={() => onOptimizeZone(zone.zone_id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors ${
                          needsAction
                            ? 'bg-[#2B4C7E] hover:bg-[#223D66] text-white'
                            : 'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                        }`}
                      >
                        <ThermometerSun className="w-3 h-3" />
                        <span>{isOptimizing ? 'Adjusting...' : 'Balance Cooling'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
