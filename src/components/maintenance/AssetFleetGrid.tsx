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
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
            Monitored Equipment Fleet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Click any asset card to inspect 48-hour sensor traces, ISO 10816 diagnostics, or create a repair ticket
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, or location..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated text-xs text-slateDark dark:text-white w-56 focus:outline-none focus:ring-2 focus:ring-royalBlue/30"
            />
          </div>

          <div className="flex items-center bg-slate-100 dark:bg-nocCardElevated p-1 rounded-xl border border-slate-200/70 dark:border-nocBorder overflow-x-auto">
            {TIER_TABS.map((tier) => {
              const active = selectedTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => onSelectTier(tier)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slateDark dark:hover:text-white'
                  }`}
                >
                  {tier === 'ALL' ? 'All' : tier}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {filteredAssets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-8 text-center space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No equipment matches your current filter or search term.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              onSelectTier('ALL');
            }}
            className="text-xs font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const isCritical = asset.health_tier === 'Critical';
            const isWarning = asset.health_tier === 'Warning';
            const isUnderMaint = asset.status === 'Under Maintenance';

            const scoreColor = isCritical
              ? 'text-roseRed dark:text-rose-400'
              : isWarning
              ? 'text-amber-600 dark:text-amber-400'
              : asset.health_tier === 'Good'
              ? 'text-royalBlue dark:text-blue-400'
              : 'text-emerald-600 dark:text-emerald-400';

            const barColor = isCritical
              ? 'bg-roseRed'
              : isWarning
              ? 'bg-amber-500'
              : asset.health_tier === 'Good'
              ? 'bg-royalBlue'
              : 'bg-emerald-500';

            return (
              <button
                key={asset.asset_id}
                type="button"
                onClick={() => onInspectAsset(asset.asset_id)}
                className="text-left rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/50 dark:bg-nocCardElevated/40 hover:bg-white dark:hover:bg-nocCardElevated hover:border-royalBlue/50 dark:hover:border-blue-500/50 p-4 transition-all cursor-pointer flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-sm text-slateDark dark:text-white truncate">
                        {asset.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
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
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                        /100
                      </span>
                    </div>
                  </div>

                  {/* Health bar */}
                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(4, Math.min(100, asset.health_score))}%` }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                </div>

                {/* Live Telemetry Row */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-nocBorder/70 text-[11px]">
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1">
                      <Activity className="w-3 h-3" />
                      Vib
                    </span>
                    <span className="font-mono font-semibold text-slateDark dark:text-white tabular-nums">
                      {asset.vibration_mm_s.toFixed(2)} mm/s
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1">
                      <Thermometer className="w-3 h-3" />
                      Temp
                    </span>
                    <span className="font-mono font-semibold text-slateDark dark:text-white tabular-nums">
                      {asset.temp_c.toFixed(1)} °C
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1">
                      <Gauge className="w-3 h-3" />
                      Pressure
                    </span>
                    <span className="font-mono font-semibold text-slateDark dark:text-white tabular-nums">
                      {asset.pressure_psi > 0 ? `${asset.pressure_psi.toFixed(0)} PSI` : 'N/A'}
                    </span>
                  </div>
                </div>

                {/* Status Footer */}
                <div className="flex items-center justify-between gap-2 text-[11px] pt-1">
                  <span className={`inline-flex items-center gap-1 font-semibold ${scoreColor}`}>
                    {isCritical || isWarning ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    ) : isUnderMaint ? (
                      <Wrench className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {asset.health_tier}
                      {isUnderMaint ? ' · In Maintenance' : ''}
                    </span>
                  </span>

                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {asset.active_work_order_no
                      ? asset.active_work_order_no
                      : `RUL ${asset.predicted_failure_hours}h`}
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
