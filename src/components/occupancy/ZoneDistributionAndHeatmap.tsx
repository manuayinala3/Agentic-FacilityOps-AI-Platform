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
        surface: 'bg-rose-50/75 dark:bg-rose-950/25',
        bar: 'bg-roseRed',
        text: 'text-roseRed dark:text-rose-400',
      };
    case 'High Density':
      return {
        surface: 'bg-amber-50/75 dark:bg-amber-950/25',
        bar: 'bg-amberAccent',
        text: 'text-amber-700 dark:text-amber-400',
      };
    case 'Underutilized':
      return {
        surface: 'bg-sky-50/70 dark:bg-sky-950/25',
        bar: 'bg-sky-500',
        text: 'text-sky-700 dark:text-sky-400',
      };
    default:
      return {
        surface: 'bg-emerald-50/60 dark:bg-emerald-950/20',
        bar: 'bg-emeraldAccent',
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
      <div className="lg:col-span-5 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors flex flex-col">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Zone Occupancy Distribution
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live space utilization across office floors, meeting rooms, common &amp; parking areas
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs font-semibold text-royalBlue dark:text-blue-400 tabular-nums">
              {totalCurrent}/{totalCapacity}
            </span>
            <div
              role="group"
              aria-label="Distribution view mode"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-nocCardElevated p-0.5"
            >
              <button
                type="button"
                onClick={() => setDistViewMode('list')}
                title="List View"
                className={`p-1 rounded-md cursor-pointer ${
                  distViewMode === 'list'
                    ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDistViewMode('bar')}
                title="Bar Chart View"
                className={`p-1 rounded-md cursor-pointer ${
                  distViewMode === 'bar'
                    ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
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
                  ? 'bg-roseRed'
                  : item.utilization_pct >= 75
                  ? 'bg-amberAccent'
                  : item.utilization_pct <= 40
                  ? 'bg-sky-500'
                  : 'bg-royalBlue';

              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) => (prev === item.category ? 'ALL' : item.category))
                  }
                  className={`w-full text-left rounded-xl p-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-950/35'
                      : 'bg-slate-50/70 dark:bg-nocCardElevated/50 hover:bg-slate-100/80 dark:hover:bg-nocCardElevated'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-slateDark dark:text-white truncate">
                        {item.category}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        · {item.zone_count} {item.zone_count === 1 ? 'zone' : 'zones'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.current_occupancy}/{item.capacity}
                      </span>
                      <span className="font-bold text-slateDark dark:text-white">
                        {item.utilization_pct}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${Math.min(100, item.utilization_pct)}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{item.active_visitors} active visitors</span>
                    <span>{isSelected ? 'Filtered (click to reset)' : 'Click to filter heatmap'}</span>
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
                          className="stroke-slate-200 dark:stroke-slate-800"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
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
                        ? '#F59E0B'
                        : '#2563EB';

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
                            className="fill-slate-100/80 dark:fill-slate-800/50"
                          />
                        )}
                        <rect
                          x={cx - barW - 2}
                          y={padT + plotH - capH}
                          width={barW}
                          height={capH}
                          rx="3"
                          className="fill-slate-200 dark:fill-slate-700"
                        />
                        <rect
                          x={cx + 2}
                          y={padT + plotH - occH}
                          width={barW}
                          height={occH}
                          rx="3"
                          fill={occColor}
                          stroke={isSelected ? '#1E293B' : 'none'}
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
                          className="fill-slateDark dark:fill-slate-200 text-[10px] font-mono font-bold"
                        >
                          {item.utilization_pct}%
                        </text>
                        <text
                          x={cx}
                          y={svgH - 8}
                          textAnchor="middle"
                          className={`text-[10px] font-semibold ${
                            isSelected || isHovered
                              ? 'fill-royalBlue dark:fill-blue-400'
                              : 'fill-slate-600 dark:fill-slate-400'
                          }`}
                        >
                          {item.category.replace(' Areas', '').replace(' Rooms', ' Rms')}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-nocBorder/80 pt-2.5 text-[11px]">
                  <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 dark:bg-slate-700 inline-block" />
                      Capacity
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-royalBlue inline-block" />
                      Occupied
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                      Visitors
                    </span>
                  </div>
                  {activeHover && (
                    <span className="font-mono text-slateDark dark:text-white tabular-nums">
                      {activeHover.category}: {activeHover.current_occupancy}/{activeHover.capacity} ({activeHover.active_visitors} vis)
                    </span>
                  )}
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* Occupancy Heatmap & Space/HVAC Optimization */}
      <div className="lg:col-span-7 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-2.5">
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Occupancy Heatmap &amp; Workspace Optimization
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Zone density telemetry, CCTV/door status, and automated HVAC &amp; workspace rebalancing
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {crowdedCount > 0 && onOptimizeCrowded && (
              <button
                type="button"
                disabled={isBatchOptimizing}
                onClick={onOptimizeCrowded}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <ThermometerSun className="w-3.5 h-3.5" />
                <span>
                  {isBatchOptimizing
                    ? 'Rebalancing...'
                    : `Rebalance Crowded (${crowdedCount})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSortByHighest((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sortByHighest
                  ? 'border-royalBlue/50 bg-blue-50/70 dark:bg-blue-950/40 text-royalBlue dark:text-blue-400'
                  : 'border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated text-slate-600 dark:text-slate-300'
              }`}
            >
              <ArrowDownUp className="w-3 h-3" />
              <span>{sortByHighest ? 'Sorted: Highest %' : 'Sort by Density'}</span>
            </button>
          </div>
        </div>

        {/* Category + Density + Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div
            role="group"
            aria-label="Filter heatmap by zone category"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-nocCardElevated p-1"
          >
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
                  }`}
                >
                  {cat === 'ALL' ? 'All Zones' : cat}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter zones by density status"
              value={densityFilter}
              onChange={(e) =>
                setDensityFilter(e.target.value as 'ALL' | ZoneDensityStatus)
              }
              className="rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-2.5 py-1.5 text-[11px] font-medium text-slateDark dark:text-white"
            >
              {DENSITY_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st === 'ALL' ? 'All Density Levels' : st}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search zone or floor..."
                aria-label="Search zones by name or floor"
                className="w-40 sm:w-44 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated pl-7 pr-7 py-1.5 text-[11px] text-slateDark dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear zone search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slateDark dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {filteredZones.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 py-8 text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-nocBorder">
            <span>No zones match the selected filters.</span>
            {hasActiveZoneFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setDensityFilter('ALL');
                  setSearchQuery('');
                }}
                className="text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
              >
                Reset Zone Filters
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
                  className={`rounded-xl p-3.5 transition-colors ${tone.surface} ${
                    spanOddLast ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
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
                      <h3 className="font-display font-bold text-sm text-slateDark dark:text-white truncate mt-0.5">
                        {zone.zone_name}
                      </h3>
                    </div>

                    <span className={`text-[11px] font-bold shrink-0 ${tone.text}`}>
                      {zone.status}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-slateDark dark:text-white font-semibold">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {zone.current_occupancy}/{zone.capacity}
                      </span>
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        ({zone.active_visitors} visitors)
                      </span>
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slateDark dark:text-white">
                      {zone.utilization_pct}%
                    </div>
                  </div>

                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/80 dark:bg-slate-900/60 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                      style={{ width: `${Math.min(100, zone.utilization_pct)}%` }}
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                    <span className="inline-flex items-center gap-1">
                      {isSynced ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Wind className="w-3 h-3 text-slate-400" />
                      )}
                      {zone.hvac_sync_status}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Camera className="w-3 h-3 text-slate-400" />
                      {zone.camera_count} cams
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-400" />
                      {zone.door_status}
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                    {zone.recommended_action}
                  </p>

                  <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      +4h forecast: {zone.forecast_next_4h_pct}% · Peak {zone.peak_window}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAskAiZone(zone)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Ask AI</span>
                      </button>
                      <button
                        type="button"
                        disabled={isOptimizing}
                        onClick={() => onOptimizeZone(zone.zone_id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                          needsAction
                            ? 'bg-royalBlue hover:bg-blue-700 text-white'
                            : 'bg-white/90 dark:bg-nocCard text-slateDark dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800'
                        }`}
                      >
                        <ThermometerSun className="w-3 h-3" />
                        <span>{isOptimizing ? 'Applying...' : 'Optimize Space & HVAC'}</span>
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
