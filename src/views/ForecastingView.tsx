import { useMemo, useState } from 'react';
import { ForecastComparisonChart, ForecastSeriesPoint } from '../components/charts/ForecastComparisonChart';
import { useFacilitySimulation } from '../context/FacilitySimulationContext';

type ResourceTab = 'electricity' | 'water' | 'carbon';
type HorizonTab = '24h' | '30d';

export function ForecastingView() {
  const { filteredSites } = useFacilitySimulation();

  const [resource, setResource] = useState<ResourceTab>('electricity');
  const [horizon, setHorizon] = useState<HorizonTab>('24h');
  const [shavingAggressiveness, setShavingAggressiveness] = useState<number>(68);
  const [occupancyAssumption, setOccupancyAssumption] = useState<'Nominal' | 'Peak Lab' | 'Holiday'>('Nominal');

  const baseKw = filteredSites.reduce((acc, s) => acc + s.basePowerKw, 0);
  const baseWaterKl = filteredSites.reduce((acc, s) => acc + s.dailyWaterKl, 0);
  const avgGridIntensity =
    filteredSites.reduce((acc, s) => acc + s.gridIntensityGco2, 0) / (filteredSites.length || 1);

  const occupancyMultiplier =
    occupancyAssumption === 'Peak Lab' ? 1.14 : occupancyAssumption === 'Holiday' ? 0.68 : 1.0;

  const optimizationFactor = 1 - (0.04 + (shavingAggressiveness / 100) * 0.14);

  const seriesData: ForecastSeriesPoint[] = useMemo(() => {
    const labels =
      horizon === '24h'
        ? ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00']
        : ['Day 01', 'Day 04', 'Day 07', 'Day 10', 'Day 13', 'Day 16', 'Day 19', 'Day 22', 'Day 25', 'Day 28', 'Day 30'];

    return labels.map((label, idx) => {
      const diurnalCurve =
        horizon === '24h'
          ? 0.68 + Math.sin(((idx - 2) / 11) * Math.PI) * 0.38
          : 0.92 + Math.sin(idx * 0.7) * 0.12;

      if (resource === 'electricity') {
        const baseline = Math.round(baseKw * diurnalCurve * occupancyMultiplier);
        const peakExtraShave = diurnalCurve > 0.92 ? optimizationFactor - 0.03 : optimizationFactor;
        const optimized = Math.round(baseline * peakExtraShave);
        return { label, baseline, optimized };
      }

      if (resource === 'water') {
        const scale = horizon === '24h' ? baseWaterKl / 12 : baseWaterKl;
        const baseline = Math.round(scale * diurnalCurve * occupancyMultiplier);
        const optimized = Math.round(baseline * (0.86 - (shavingAggressiveness / 100) * 0.08));
        return { label, baseline, optimized };
      }

      const mwhScale = horizon === '24h' ? (baseKw * 2) / 1000 : (baseKw * 24) / 1000;
      const baseline = Math.round(
        mwhScale * diurnalCurve * occupancyMultiplier * (avgGridIntensity / 1000) * 10
      );
      const optimized = Math.round(baseline * (optimizationFactor - 0.04));
      return { label, baseline, optimized };
    });
  }, [avgGridIntensity, baseKw, baseWaterKl, horizon, occupancyMultiplier, optimizationFactor, resource, shavingAggressiveness]);

  const totalBaseline = seriesData.reduce((acc, d) => acc + d.baseline, 0);
  const totalOptimized = seriesData.reduce((acc, d) => acc + d.optimized, 0);
  const netReduction = totalBaseline - totalOptimized;
  const pctReduction = ((netReduction / (totalBaseline || 1)) * 100).toFixed(1);

  const annualizedSavingsUsd = Math.round(
    (baseKw * (1 - optimizationFactor) * 8760 * 0.16) / 1000
  ) * 1000;
  const tariffAvoidanceUsd = Math.round(shavingAggressiveness * 1840);
  const paybackMonths = Math.max(4.2, Number((14.5 - shavingAggressiveness * 0.09).toFixed(1)));

  const chartMeta: Record<
    ResourceTab,
    { title: string; unit: string; accent: string; tint: string }
  > = {
    electricity: {
      title: 'Electricity Demand & Peak-Shaving Forecast',
      unit: 'kW',
      accent: '#2563EB',
      tint: '#EFF6FF',
    },
    water: {
      title: 'Hydraulic Cooling & Greywater Replenishment Model',
      unit: 'kL',
      accent: '#0D9488',
      tint: '#F0FDFA',
    },
    carbon: {
      title: 'Scope 2 Grid Carbon Intensity Forecast',
      unit: 'tCO2e',
      accent: '#10B981',
      tint: '#F0FDF4',
    },
  };

  const activeMeta = chartMeta[resource];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Predictive Resource & Carbon Forecasting
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Model demand-response tariff aggressiveness and campus occupancy scenarios against ML load baselines
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E2E8F0]/60">
            {(['electricity', 'water', 'carbon'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setResource(tab)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium capitalize transition-colors whitespace-nowrap ${
                  resource === tab
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E2E8F0]/60">
            {(['24h', '30d'] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizon(h)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-mono font-medium transition-colors whitespace-nowrap ${
                  horizon === h
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {h === '24h' ? '24 Hours' : '30 Days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scenario Simulator Controls + Forecast Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-4 surface-card rounded-2xl p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Scenario Parameters
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Adjust control boundaries to preview projected utility abatement
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12px]">
                <label htmlFor="shaving-slider" className="font-medium text-[#0F172A]">
                  Peak Demand Shaving Target
                </label>
                <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                  {shavingAggressiveness}%
                </span>
              </div>
              <input
                id="shaving-slider"
                type="range"
                min={15}
                max={95}
                value={shavingAggressiveness}
                onChange={(e) => setShavingAggressiveness(Number(e.target.value))}
                className="w-full accent-[#2563EB] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-[#64748B]">
                <span>Conservative Comfort</span>
                <span>Aggressive Tariff Shed</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-medium text-[#0F172A]">
                Campus Occupancy Profile
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Nominal', 'Peak Lab', 'Holiday'] as const).map((occ) => (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setOccupancyAssumption(occ)}
                    className={`h-8 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap ${
                      occupancyAssumption === occ
                        ? 'border-[#2563EB] bg-[#EFF6FF] text-[#004AC6]'
                        : 'border-[#E2E8F0] bg-white text-[#434655] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {occ}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCFCE7] bg-[#F0FDF4] p-4 space-y-2">
            <div className="text-[11px] font-medium text-[#065F46]">
              PROJECTED {horizon.toUpperCase()} ABATEMENT
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[24px] font-semibold text-[#0F172A] tabular-nums">
                -{netReduction.toLocaleString()} {activeMeta.unit}
              </span>
              <span className="font-mono text-[13px] font-semibold text-[#10B981] tabular-nums">
                -{pctReduction}%
              </span>
            </div>
            <div className="text-[11px] text-[#434655]">
              Baseline: {totalBaseline.toLocaleString()} {activeMeta.unit} → Autonomous:{' '}
              {totalOptimized.toLocaleString()} {activeMeta.unit}
            </div>
          </div>
        </section>

        <section className="xl:col-span-8 surface-card rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                {activeMeta.title}
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Shaded ribbon indicates net resource savings captured by autonomous setpoint scheduling
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-[#94A3B8]" />
                <span>Baseline</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5" style={{ backgroundColor: activeMeta.accent }} />
                <span>Autonomous ML</span>
              </span>
            </div>
          </div>

          <ForecastComparisonChart
            data={seriesData}
            unit={activeMeta.unit}
            accentColor={activeMeta.accent}
            tintColor={activeMeta.tint}
          />
        </section>
      </div>

      {/* Financial Payback & Scope 2 Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="text-[12px] text-[#64748B]">Annualized Utility Savings</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold text-[#0F172A] tabular-nums">
            ${annualizedSavingsUsd.toLocaleString()}
          </div>
          <div className="mt-2 text-[12px] text-[#065F46]">
            Blended industrial kWh rate ($0.16/kWh) across active sites
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-[12px] text-[#64748B]">Peak Tariff Demand Avoidance</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold text-[#2563EB] tabular-nums">
            ${tariffAvoidanceUsd.toLocaleString()}
          </div>
          <div className="mt-2 text-[12px] text-[#434655]">
            Avoided 15-minute coincident peak ratchet charges
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="text-[12px] text-[#64748B]">Autonomous Control Payback</div>
          <div className="mt-1.5 font-mono text-[26px] font-semibold text-[#0D9488] tabular-nums">
            {paybackMonths} mo
          </div>
          <div className="mt-2 text-[12px] text-[#434655]">
            Projected ROI horizon based on current {shavingAggressiveness}% shaving profile
          </div>
        </div>
      </div>
    </div>
  );
}
