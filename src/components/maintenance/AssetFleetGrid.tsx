import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Search,
  Thermometer,
  Wrench,
} from 'lucide-react';
import type { HealthTier, MaintenanceAsset } from '../../types/maintenance';

interface AssetFleetGridProps {
  assets: MaintenanceAsset[];
  selectedTier: 'ALL' | HealthTier;
  onSelectTier: (tier: 'ALL' | HealthTier) => void;
  onInspectAsset: (assetId: string) => void;
  showBuildingLabel?: boolean;
}

const BUILDING_SHORT_MAP: Record<string, string> = {
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

const TIER_TABS: ('ALL' | HealthTier)[] = [
  'ALL',
  'Critical',
  'Warning',
  'Good',
  'Excellent',
];

const TIER_LABELS: Record<'ALL' | HealthTier, string> = {
  ALL: 'All',
  Critical: 'Urgent',
  Warning: 'Watch',
  Good: 'Good',
  Excellent: 'Excellent',
};

export function AssetFleetGrid({
  assets,
  selectedTier,
  onSelectTier,
  onInspectAsset,
  showBuildingLabel = false,
}: AssetFleetGridProps) {
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      const tierOk = selectedTier === 'ALL' || asset.health_tier === selectedTier;
      if (!tierOk) return false;
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.asset_id.toLowerCase().includes(q) ||
        asset.asset_type.toLowerCase().includes(q) ||
        asset.location.toLowerCase().includes(q)
      );
    });
  }, [assets, selectedTier, searchQuery]);

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
            All Monitored Machines
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Click any machine to view sensor readings, health details, or schedule a repair
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search machine or room..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100 w-56 focus:outline-none focus:border-[#2B4C7E]"
            />
          </div>

          <div className="flex items-center bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
            {TIER_TABS.map((tier) => {
              const active = selectedTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onSelectTier(tier)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {TIER_LABELS[tier]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {filteredAssets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-8 text-center space-y-2">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            No machines match your search or filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              onSelectTier('ALL');
            }}
            className="text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
          >
            Show All Machines
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const isCritical = asset.health_tier === 'Critical';
            const isWarning = asset.health_tier === 'Warning';
            const isUnderMaint = asset.status === 'Under Maintenance';

            const scoreColor = isCritical
              ? 'text-rose-700 dark:text-rose-400'
              : isWarning
              ? 'text-amber-700 dark:text-amber-400'
              : asset.health_tier === 'Good'
              ? 'text-[#2B4C7E] dark:text-[#7BA6E0]'
              : 'text-emerald-700 dark:text-emerald-400';

            const barColor = isCritical
              ? 'bg-rose-600'
              : isWarning
              ? 'bg-amber-500'
              : asset.health_tier === 'Good'
              ? 'bg-[#2B4C7E]'
              : 'bg-emerald-600';

            return (
              <button
                key={asset.asset_id}
                type="button"
                onClick={() => onInspectAsset(asset.asset_id)}
                className="text-left rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/40 hover:border-[#2B4C7E]/60 dark:hover:border-[#7BA6E0]/60 p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100 truncate">
                        {asset.name}
                      </h3>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                        {showBuildingLabel
                          ? `${BUILDING_SHORT_MAP[asset.facility_id] || asset.facility_id} · `
                          : ''}
                        {asset.asset_id} · {asset.asset_type} · {asset.location}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`font-display font-bold text-lg tabular-nums ${scoreColor}`}
                      >
                        {asset.health_score}
                      </span>
                      <span className="text-[11px] text-neutral-400 font-mono">
                        /100
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, Math.min(100, asset.health_score))}%` }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-[11px]">
                  <div>
                    <span className="text-neutral-400 flex items-center gap-1">
                      <Activity className="w-3 h-3" />
                      Shaking
                    </span>
                    <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {asset.vibration_mm_s.toFixed(2)} mm/s
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-400 flex items-center gap-1">
                      <Thermometer className="w-3 h-3" />
                      Temp
                    </span>
                    <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {asset.temp_c.toFixed(1)} °C
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-400 flex items-center gap-1">
                      <Gauge className="w-3 h-3" />
                      Pressure
                    </span>
                    <span className="font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {asset.pressure_psi > 0 ? `${asset.pressure_psi.toFixed(0)} PSI` : 'N/A'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] pt-1">
                  <span className={`inline-flex items-center gap-1 font-medium ${scoreColor}`}>
                    {isCritical || isWarning ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : isUnderMaint ? (
                      <Wrench className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {TIER_LABELS[asset.health_tier]}
                      {isUnderMaint ? ' · Being Repaired' : ''}
                    </span>
                  </span>

                  <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {asset.active_work_order_no
                      ? asset.active_work_order_no
                      : `Est. left ${asset.predicted_failure_hours}h`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
