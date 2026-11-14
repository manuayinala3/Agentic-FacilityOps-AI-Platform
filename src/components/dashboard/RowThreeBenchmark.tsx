import {
  Building2,
  Database,
  IndianRupee,
  Leaf,
  PieChart,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BUILDING_LIST,
  type BuildingId,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';

interface PortfolioBuildingBenchmark {
  facility_id: string;
  short_name: string;
  label: string;
  total_records: number;
  peak_kw: number;
  avg_kw: number;
  daily_kwh: number;
  daily_savings_inr: number;
  efficiency_score: number;
  carbon_reduction_pct: number;
  hvac_pct: number;
  lighting_pct: number;
  equipment_pct: number;
  other_pct: number;
  hvac_kwh: number;
  lighting_kwh: number;
  equipment_kwh: number;
  other_kwh: number;
}

const INR_PER_KWH = 8.5;

export function RowThreeBenchmark() {
  const {
    themeMode,
    activeBuildingId,
    setActiveBuildingId,
    activeBuildingMeta,
    activeZone,
    activeHorizon,
    liveElectricityKwh,
    anomalyResolved,
    rec1Status,
    isReseeding,
  } = useEnergyDashboard();

  const [buildings, setBuildings] = useState<PortfolioBuildingBenchmark[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [tariffRate, setTariffRate] = useState<number>(INR_PER_KWH);

  useEffect(() => {
    if (isReseeding) return;
    let cancelled = false;
    fetch('/api/energy/portfolio-benchmark')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            tariff_inr_per_kwh?: number;
            buildings?: PortfolioBuildingBenchmark[];
          } | null
        ) => {
          if (cancelled) return;
          if (data && Array.isArray(data.buildings) && data.buildings.length > 0) {
            setBuildings(data.buildings);
            if (typeof data.tariff_inr_per_kwh === 'number') {
              setTariffRate(data.tariff_inr_per_kwh);
            }
          }
        }
      )
      .catch(() => {
        // fallback handled gracefully below
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeBuildingId, isReseeding]);

  // Resolve active building SQLite distribution or profile fallback
  const activeBenchmark = buildings.find((b) => b.facility_id === activeBuildingId);

  const zoneFactor =
    activeZone === 'All Areas'
      ? 1
      : activeZone === 'Floor 1'
      ? 0.28
      : activeZone === 'Floor 2'
      ? 0.36
      : activeZone === 'Cooling Plant'
      ? activeBuildingMeta.hvacPct / 100
      : 1;

  const horizonScale =
    activeHorizon === 'Now' || activeHorizon === '24 Hours'
      ? 1
      : activeHorizon === '7 Days'
      ? 6.8
      : 28.4;

  const hvacPctRaw = activeBenchmark?.hvac_pct ?? activeBuildingMeta.hvacPct;
  const hvacPct = Number(
    (activeBuildingId === 'FAC-001' && anomalyResolved
      ? Math.max(36, hvacPctRaw - 3)
      : hvacPctRaw
    ).toFixed(1)
  );
  const lightingPct = Number(
    (activeBenchmark?.lighting_pct ?? activeBuildingMeta.lightingPct).toFixed(1)
  );
  const equipPct = Number(
    (activeBenchmark?.equipment_pct ?? activeBuildingMeta.equipPct).toFixed(1)
  );
  const otherPct = Number(Math.max(0, 100 - hvacPct - lightingPct - equipPct).toFixed(1));

  const totalKwh = Math.round(liveElectricityKwh * zoneFactor * horizonScale);
  const totalInr = Math.round(totalKwh * tariffRate);

  const hvacKwh = Math.round(totalKwh * (hvacPct / 100));
  const lightingKwh = Math.round(totalKwh * (lightingPct / 100));
  const equipKwh = Math.round(totalKwh * (equipPct / 100));
  const otherKwh = Math.max(0, totalKwh - hvacKwh - lightingKwh - equipKwh);

  const subsystems = [
    {
      label: 'Heating & Cooling (AC)',
      pct: hvacPct,
      kwh: hvacKwh,
      inr: Math.round(hvacKwh * tariffRate),
      color: '#2563EB',
      dotClass: 'bg-royalBlue',
    },
    {
      label: 'Lights',
      pct: lightingPct,
      kwh: lightingKwh,
      inr: Math.round(lightingKwh * tariffRate),
      color: '#0D9488',
      dotClass: 'bg-tealAccent',
    },
    {
      label: 'Computers & Wall Plugs',
      pct: equipPct,
      kwh: equipKwh,
      inr: Math.round(equipKwh * tariffRate),
      color: '#F59E0B',
      dotClass: 'bg-amberAccent',
    },
    {
      label: 'Other Equipment',
      pct: otherPct,
      kwh: otherKwh,
      inr: Math.round(otherKwh * tariffRate),
      color: '#64748B',
      dotClass: 'bg-slate-500',
    },
  ];

  // Static SVG Donut Geometry (r = 52 -> circumference = 326.73)
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSegments = subsystems.map((sub) => {
    const segLen = (sub.pct / 100) * circ;
    const seg = {
      ...sub,
      dashArray: `${segLen.toFixed(2)} ${circ.toFixed(2)}`,
      dashOffset: -runningOffset,
    };
    runningOffset += segLen;
    return seg;
  });

  // Merge live SQLite benchmark rows with interactive state adjustments
  const benchmarkRows = (
    buildings.length > 0
      ? buildings
      : BUILDING_LIST.map((b) => ({
          facility_id: b.id,
          short_name: b.shortName,
          label: b.label,
          total_records: 1345,
          peak_kw: Math.max(...b.baseSeries),
          avg_kw: Math.round(b.baseSeries.reduce((s, v) => s + v, 0) / b.baseSeries.length),
          daily_kwh: Math.round(b.dailyMwh * 1000),
          daily_savings_inr: b.dailySavings,
          efficiency_score: b.baseScore,
          carbon_reduction_pct: b.carbonPct,
          hvac_pct: b.hvacPct,
          lighting_pct: b.lightingPct,
          equipment_pct: b.equipPct,
          other_pct: b.otherPct,
          hvac_kwh: 0,
          lighting_kwh: 0,
          equipment_kwh: 0,
          other_kwh: 0,
        }))
  ).map((b) => {
    const isCurrent = b.facility_id === activeBuildingId;
    const isBldgA = b.facility_id === 'FAC-001';
    const peakKw = isBldgA && anomalyResolved ? Math.min(b.peak_kw, 382) : b.peak_kw;
    const dailySavingsInr =
      b.daily_savings_inr +
      (isBldgA && anomalyResolved ? 2360 : 0) +
      (isCurrent && rec1Status === 'applied' ? 2450 : 0);
    const efficiencyScore = Math.min(
      99,
      b.efficiency_score +
        (isBldgA && anomalyResolved ? 5 : 0) +
        (isCurrent && rec1Status === 'applied' ? 3 : 0)
    );
    const carbonReductionPct = Number(
      (
        b.carbon_reduction_pct +
        (isBldgA && anomalyResolved ? 2 : 0) +
        (isCurrent && rec1Status === 'applied' ? 1 : 0)
      ).toFixed(1)
    );

    return {
      ...b,
      peakKw,
      dailySavingsInr,
      efficiencyScore,
      carbonReductionPct,
    };
  });

  const maxPeakKw = Math.max(460, ...benchmarkRows.map((b) => b.peakKw));
  const maxSavingsInr = Math.max(16000, ...benchmarkRows.map((b) => b.dailySavingsInr));

  return (
    <section
      id="radial-and-benchmark-section"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6"
    >
      {/* Left: Radial Subsystem Donut (kWh & ₹ Cost Share) (5 Cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex items-start justify-between gap-2 pb-3 mb-4 border-b border-slate-100 dark:border-nocBorder">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white flex items-center gap-2">
                <PieChart className="w-4 h-4 text-royalBlue dark:text-blue-400" />
                <span>Radial Subsystem Donut — {activeBuildingMeta.shortName}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeZone} · {activeHorizon === 'Now' ? '24h rolling' : activeHorizon} · ₹
                {tariffRate.toFixed(2)}/kWh tariff
              </p>
            </div>
            <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
              ₹{totalInr.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            {/* Static SVG Donut Ring */}
            <div className="relative w-40 h-40 shrink-0">
              <svg
                viewBox="0 0 140 140"
                className="w-40 h-40 -rotate-90"
                role="img"
                aria-label={`Subsystem energy cost donut for ${activeBuildingMeta.shortName}`}
              >
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={themeMode === 'dark' ? '#1E293B' : '#F1F5F9'}
                  strokeWidth="18"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Total Use
                </span>
                <span className="font-mono text-sm font-extrabold text-slateDark dark:text-white tabular-nums">
                  {totalKwh.toLocaleString()} kWh
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{totalInr.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Percentage, kWh & Rupee Labels Beside Donut */}
            <div className="flex-1 w-full divide-y divide-slate-100 dark:divide-slate-800">
              {subsystems.map((sub) => (
                <div
                  key={sub.label}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slateDark dark:text-slate-100">
                      <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${sub.dotClass}`} />
                      <span className="truncate">{sub.label}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pl-4.5 tabular-nums">
                      {sub.kwh.toLocaleString()} kWh
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <div className="text-xs font-bold text-slateDark dark:text-white">
                      {sub.pct}%
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      ₹{sub.inr.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-nocBorder flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>Top Consumer: Heating &amp; Cooling ({hvacPct}%)</span>
          <span>SQLite Sub-Meter Split</span>
        </div>
      </div>

      {/* Right: Cross-Building Benchmark Bars (Building A vs B vs C) (7 Cols) */}
      <div className="lg:col-span-7 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 mb-4 border-b border-slate-100 dark:border-nocBorder">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Cross-Building Benchmark Bars (Building A vs B vs C)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Live SQLite comparison of Peak Load (kW), Daily Savings (₹/day), Efficiency Score
                (/100), and Carbon Reduction (%)
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-royalBlue dark:text-blue-300">
              <Database className="w-3 h-3" />
              Live SQLite Across 3 Buildings
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-48 rounded-xl bg-slate-100 dark:bg-nocCardElevated animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {benchmarkRows.map((bldg) => {
                const isSelected = bldg.facility_id === activeBuildingId;
                const peakBarPct = Math.min(100, Math.round((bldg.peakKw / maxPeakKw) * 100));
                const savingsBarPct = Math.min(
                  100,
                  Math.round((bldg.dailySavingsInr / maxSavingsInr) * 100)
                );
                const scoreBarPct = Math.min(100, bldg.efficiencyScore);
                const carbonBarPct = Math.min(100, Math.round((bldg.carbonReductionPct / 25) * 100));

                return (
                  <button
                    key={bldg.facility_id}
                    type="button"
                    onClick={() => setActiveBuildingId(bldg.facility_id as BuildingId)}
                    className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-royalBlue bg-blue-50/40 dark:bg-blue-950/30 shadow-xs'
                        : 'border-slate-200/80 dark:border-nocBorder bg-slate-50/50 dark:bg-nocCardElevated/40 hover:border-blue-300 dark:hover:border-blue-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200/60 dark:border-slate-800">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm text-slateDark dark:text-white truncate">
                          {bldg.short_name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {bldg.facility_id} · {bldg.total_records.toLocaleString()} rows
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold whitespace-nowrap ${
                          isSelected
                            ? 'text-royalBlue dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isSelected ? 'Active' : 'Select'}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {/* 1. Peak Load (kW) */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <Zap className="w-3 h-3 text-royalBlue dark:text-blue-400" />
                            Peak Load
                          </span>
                          <span className="font-mono font-bold text-slateDark dark:text-white tabular-nums">
                            {bldg.peakKw} kW
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-royalBlue rounded-full transition-all duration-500"
                            style={{ width: `${peakBarPct}%` }}
                          />
                        </div>
                      </div>

                      {/* 2. Daily Savings (₹/day) */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <IndianRupee className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            Daily Savings
                          </span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            ₹{bldg.dailySavingsInr.toLocaleString('en-IN')}/day
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emeraldAccent rounded-full transition-all duration-500"
                            style={{ width: `${savingsBarPct}%` }}
                          />
                        </div>
                      </div>

                      {/* 3. Efficiency Score (/100) */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <ShieldCheck className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                            Efficiency Score
                          </span>
                          <span className="font-mono font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                            {bldg.efficiencyScore} / 100
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-purple-600 rounded-full transition-all duration-500"
                            style={{ width: `${scoreBarPct}%` }}
                          />
                        </div>
                      </div>

                      {/* 4. Carbon Reduction (%) */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <Leaf className="w-3 h-3 text-tealAccent dark:text-teal-400" />
                            Carbon Reduction
                          </span>
                          <span className="font-mono font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                            -{bldg.carbonReductionPct}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-tealAccent rounded-full transition-all duration-500"
                            style={{ width: `${carbonBarPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>Click any building card to switch active telemetry stream</span>
          <span>Peak · ₹ Savings · Score · CO₂ Cut</span>
        </div>
      </div>
    </section>
  );
}
