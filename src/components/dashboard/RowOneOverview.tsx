import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Cpu,
  IndianRupee,
  Leaf,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sun,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

export function RowOneOverview() {
  const {
    activeBuildingId,
    activeBuildingMeta,
    liveKw,
    liveElectricityKwh,
    actualElectricity,
    secondsSinceUpdate,
    activeZone,
    activeHorizon,
    anomalyResolved,
    rec1Status,
    showToast,
    jumpToAnomaly,
    askFacilityAnalyst,
    benchmarkResult,
    isBenchmarking,
    isReseeding,
    runBenchmarkCheck,
    reseedTelemetryData,
  } = useEnergyDashboard();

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

  const isNow = activeHorizon === 'Now';
  const horizonFactor =
    activeHorizon === '24 Hours' ? 1 : activeHorizon === '7 Days' ? 6.8 : 28.4;

  const isBldgA = activeBuildingId === 'FAC-001';
  const resolvedBonus = isBldgA && anomalyResolved ? 1 : 0;

  // Live "Now" instantaneous metrics (updating every 3 seconds) in Indian Rupees (₹)
  const liveZoneKw = Math.max(18, Math.round(liveKw * zoneFactor));
  const hourlySavings =
    (activeBuildingMeta.dailySavings / 24) * zoneFactor +
    (resolvedBonus ? 98.5 : 0) +
    (rec1Status === 'applied' ? activeBuildingMeta.chillerSavingPerDay / 24 : 0) +
    (liveZoneKw % 5) * 3.2;
  const hourlyCarbonKg =
    ((activeBuildingMeta.carbonKg * zoneFactor) / 24) +
    (resolvedBonus ? 1.9 : 0) +
    (rec1Status === 'applied' ? 1.3 : 0) +
    (liveZoneKw % 4) * 0.1;

  // Cumulative period metrics (24 Hours, 7 Days, 30-Day Plan)
  const liveDailyMwh = liveElectricityKwh / 1000;
  const scaledMwh = liveDailyMwh * zoneFactor * horizonFactor;
  const energyDisplay =
    scaledMwh >= 1
      ? `${scaledMwh.toFixed(2)} MWh`
      : `${Math.round(scaledMwh * 1000).toLocaleString()} kWh`;

  const scaledSavings =
    activeBuildingMeta.dailySavings * zoneFactor * horizonFactor +
    (resolvedBonus ? 2360 : 0) +
    (rec1Status === 'applied' ? activeBuildingMeta.chillerSavingPerDay * horizonFactor : 0);

  const efficiencyScore = Math.min(
    99,
    activeBuildingMeta.baseScore +
      (resolvedBonus ? 5 : 0) +
      (rec1Status === 'applied' ? 3 : 0)
  );

  const carbonPct =
    activeBuildingMeta.carbonPct +
    (resolvedBonus ? 2 : 0) +
    (rec1Status === 'applied' ? 1 : 0);

  const scaledCarbonKg = Math.round(
    activeBuildingMeta.carbonKg * zoneFactor * horizonFactor +
      (resolvedBonus ? 45 : 0) +
      (rec1Status === 'applied' ? 32 * horizonFactor : 0)
  );

  const freshnessText =
    secondsSinceUpdate === 0 ? 'Updated just now' : `Updated ${secondsSinceUpdate}s ago`;

  // Real data sparkline path from actualElectricity
  const sparkMin = Math.min(...actualElectricity);
  const sparkMax = Math.max(sparkMin + 10, ...actualElectricity);
  const sparkPath = actualElectricity
    .map((val, idx) => {
      const x = 2 + (idx / Math.max(1, actualElectricity.length - 1)) * 92;
      const y = 28 - ((val - sparkMin) / (sparkMax - sparkMin)) * 22;
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Smart Building Tools (5 Cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white flex items-center gap-2">
                Smart Building Tools
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Live helpers for {activeBuildingMeta.shortName}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-full border border-emerald-200/60 dark:border-emerald-800">
              <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
              Auto-Updating
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                showToast(
                  `Live Power Check: ${activeBuildingMeta.shortName} is using ${liveZoneKw} kW right now.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Activity className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Live Power Check
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Refreshes every 3s
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-royalBlue" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Money Saved: ${activeBuildingMeta.shortName} saves ₹${hourlySavings.toFixed(0)}/hr by avoiding peak afternoon electricity rates.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-emerald-200 dark:hover:border-emerald-800 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Money Saved (₹)
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Avoids peak rates
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-emerald-600" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Building Score: ${activeBuildingMeta.shortName} scores ${efficiencyScore} out of 100.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-purple-200 dark:hover:border-purple-800 hover:bg-purple-50/30 dark:hover:bg-purple-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Building Score
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Energy health rating
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-purple-600" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Carbon Saved: ${activeBuildingMeta.shortName} has cut CO₂ by ${carbonPct}%.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-teal-200 dark:hover:border-teal-800 hover:bg-teal-50/30 dark:hover:bg-teal-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-tealAccent dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Leaf className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Pollution Saved
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    CO₂ emission tracking
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-tealAccent" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast('AC & Cooling Control: Keeping cooling machines running smoothly.')
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    AC &amp; Cooling Control
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Chillers &amp; air flow
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-sky-600" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  'Smart Lighting: Dimming lights automatically when rooms are sunny or empty.'
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-amber-200 dark:hover:border-amber-800 hover:bg-amber-50/30 dark:hover:bg-amber-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amberAccent dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Sun className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Smart Lighting
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Auto dim &amp; motion
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-amberAccent" />
            </button>

            <button
              type="button"
              onClick={() =>
                void askFacilityAnalyst(
                  `Summarize what ${activeBuildingMeta.shortName} is using right now and which part of the building is using the most power.`,
                  true
                )
              }
              className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-indigo-200 dark:hover:border-indigo-800 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    AI Helper
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                    Simple answers &amp; tips
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-600" />
            </button>

            <button
              type="button"
              onClick={jumpToAnomaly}
              className="flex items-center justify-between p-2.5 rounded-xl border border-rose-200/80 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-700 transition-all group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-roseRed dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-slateDark dark:text-slate-100">
                    Problem Finder
                  </div>
                  <div className="text-[10px] font-mono text-roseRed dark:text-rose-400 font-semibold">
                    {isBldgA && !anomalyResolved ? '1 Issue Found' : 'All Normal'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-rose-400 group-hover:text-roseRed" />
            </button>
          </div>

          {/* 14-Day Simulator Reseed & 98.22% Accuracy Benchmark Controls */}
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void runBenchmarkCheck()}
              disabled={isBenchmarking}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isBenchmarking
                  ? 'Checking...'
                  : `${benchmarkResult.accuracyPct}% Accuracy (${benchmarkResult.totalRecords.toLocaleString()} Rows)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void reseedTelemetryData()}
              disabled={isReseeding}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReseeding ? 'animate-spin' : ''}`} />
              <span>{isReseeding ? 'Reloading...' : 'Reload 14-Day Data'}</span>
            </button>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-nocBorder flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emeraldAccent" />
            {freshnessText} · Auto every 3s
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
            {activeBuildingMeta.shortName} Meters Live
          </span>
        </div>
      </div>

      {/* Right: 4 Summary Cards (7 Cols) */}
      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* KPI 1: Live Power Now vs Total Power Used */}
        <div className="bg-[#EFF6FF] dark:bg-blue-950/35 rounded-2xl border border-blue-200/70 dark:border-blue-900/60 p-5 shadow-card flex flex-col justify-between transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                {isNow ? 'Live Power Now' : 'Total Power Used'}
              </span>
              <div className="mt-2 font-display font-extrabold text-3xl text-slateDark dark:text-white tabular-nums">
                {isNow ? `${liveZoneKw} kW` : energyDisplay}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                {activeBuildingMeta.shortName} · {activeZone} ·{' '}
                {isNow ? 'Live right now' : activeHorizon}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-nocCard flex items-center justify-center text-royalBlue dark:text-blue-400 shadow-xs">
              <Zap className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-white/80 dark:bg-nocCard px-2.5 py-1 rounded-full">
              {isNow ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emeraldAccent pulse-dot" />
                  <span>Updating every 3s</span>
                </>
              ) : (
                <>
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>
                    {resolvedBonus ? '11.4% less than normal' : '8.2% less than normal'}
                  </span>
                </>
              )}
            </span>
            <svg className="w-24 h-8" viewBox="0 0 96 32" fill="none" aria-hidden="true">
              <path
                d={sparkPath}
                stroke="#2563EB"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {/* KPI 2: Hourly Savings Rate vs Total Money Saved (in Indian Rupees ₹) */}
        <div className="bg-[#F0FDF4] dark:bg-emerald-950/35 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/60 p-5 shadow-card flex flex-col justify-between transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                {isNow ? 'Hourly Savings Rate' : 'Money Saved'}
              </span>
              <div className="mt-2 font-display font-extrabold text-3xl text-slateDark dark:text-white tabular-nums">
                {isNow
                  ? `₹${hourlySavings.toFixed(2)}/hr`
                  : `₹${scaledSavings.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                {isNow
                  ? `Saving right now in ${activeBuildingMeta.shortName}`
                  : `Total saved over ${activeHorizon}`}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-nocCard flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-xs">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-white/80 dark:bg-nocCard px-2.5 py-1 rounded-full">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isNow ? 'Live rate active' : '+12.4% more savings'}</span>
            </span>
            <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold">
              {isNow ? '₹8.50/kWh now' : '₹8.50/kWh avg'}
            </span>
          </div>
        </div>

        {/* KPI 3: Building Score */}
        <div className="bg-[#FAF5FF] dark:bg-purple-950/35 rounded-2xl border border-purple-200/70 dark:border-purple-900/60 p-5 shadow-card flex flex-col justify-between transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
                Building Score
              </span>
              <div className="mt-2 font-display font-extrabold text-3xl text-slateDark dark:text-white tabular-nums">
                {efficiencyScore}{' '}
                <span className="text-base font-semibold text-slate-400 dark:text-slate-500">
                  / 100
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                {activeBuildingMeta.shortName} vs similar buildings
              </p>
            </div>

            {/* Circular Progress Ring */}
            <div className="relative w-12 h-12 shrink-0">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                  className="text-purple-200 dark:text-purple-900/70"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  stroke="#7C3AED"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={113.1}
                  strokeDashoffset={113.1 * (1 - efficiencyScore / 100)}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300">
                {efficiencyScore}%
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="font-medium text-purple-800 dark:text-purple-300 bg-white/80 dark:bg-nocCard px-2.5 py-1 rounded-full">
              {activeBuildingMeta.rankLabel}
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {activeBuildingMeta.eui}
            </span>
          </div>
        </div>

        {/* KPI 4: Carbon Saved Now vs Total Carbon Saved */}
        <div className="bg-[#F0FDFA] dark:bg-teal-950/35 rounded-2xl border border-teal-200/70 dark:border-teal-900/60 p-5 shadow-card flex flex-col justify-between transition-colors">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 uppercase tracking-wider">
                {isNow ? 'Carbon Saved Now' : 'Carbon Saved'}
              </span>
              <div className="mt-2 font-display font-extrabold text-3xl text-slateDark dark:text-white tabular-nums">
                {isNow ? `${hourlyCarbonKg.toFixed(1)} kg/hr` : `${carbonPct}%`}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                {isNow
                  ? `${carbonPct}% less CO₂ right now`
                  : `${scaledCarbonKg.toLocaleString()} kg CO₂ prevented`}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-white/80 dark:bg-nocCard flex items-center justify-center text-tealAccent dark:text-teal-400 shadow-xs">
              <Leaf className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <div className="w-full h-2 bg-teal-100 dark:bg-teal-950 rounded-full overflow-hidden">
              <div
                className="h-full bg-tealAccent rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, carbonPct * 4)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-teal-800 dark:text-teal-300">
              <span>{isNow ? 'Live CO₂ Rate' : 'Verified Savings'}</span>
              <span>Goal: 20%</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
