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
    (activeBuildingMeta.carbonKg * zoneFactor) / 24 +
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
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Smart Building Tools (5 Cols) */}
      <div className="lg:col-span-5 bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
                Smart Building Tools
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Quick controls for {activeBuildingMeta.shortName}
              </p>
            </div>
            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              Live 3s sync
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                showToast(
                  `Live Power Check: ${activeBuildingMeta.shortName} is using ${liveZoneKw} kW right now.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <Activity className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Live Power Check
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Refreshes every 3s
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Money Saved: ${activeBuildingMeta.shortName} saves ₹${hourlySavings.toFixed(0)}/hr by avoiding peak afternoon electricity rates.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Money Saved (₹)
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Avoids peak rates
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Building Score: ${activeBuildingMeta.shortName} scores ${efficiencyScore} out of 100.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Building Score
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Energy health rating
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  `Carbon Saved: ${activeBuildingMeta.shortName} has cut CO₂ by ${carbonPct}%.`
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <Leaf className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Pollution Saved
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Cutting CO₂ pollution
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast('AC & Cooling Control: Keeping cooling machines running smoothly.')
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <Sliders className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    AC &amp; Cooling Control
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Chillers &amp; air flow
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                showToast(
                  'Smart Lighting: Dimming lights automatically when rooms are sunny or empty.'
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <Sun className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Smart Lighting
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Auto dim &amp; motion
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={() =>
                void askFacilityAnalyst(
                  `Summarize what ${activeBuildingMeta.shortName} is using right now and which part of the building is using the most power.`,
                  true
                )
              }
              className="flex items-center justify-between p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800/50 transition-colors group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    AI Helper
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Simple answers &amp; tips
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-300 dark:text-neutral-600 group-hover:text-neutral-600 dark:group-hover:text-neutral-300" />
            </button>

            <button
              type="button"
              onClick={jumpToAnomaly}
              className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors group text-left cursor-pointer ${
                isBldgA && !anomalyResolved
                  ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/40 dark:bg-rose-950/20 hover:border-rose-300'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${
                    isBldgA && !anomalyResolved
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400'
                      : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-medium text-neutral-900 dark:text-neutral-100">
                    Problem Finder
                  </div>
                  <div
                    className={`text-[11px] font-mono ${
                      isBldgA && !anomalyResolved
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {isBldgA && !anomalyResolved ? '1 Issue Found' : 'All Normal'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-700" />
            </button>
          </div>

          {/* Simulator Reseed & Accuracy Controls */}
          <div className="mt-3.5 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void runBenchmarkCheck()}
              disabled={isBenchmarking}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isBenchmarking
                  ? 'Checking...'
                  : `${benchmarkResult.accuracyPct}% Accuracy (${benchmarkResult.totalRecords.toLocaleString()} Readings)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void reseedTelemetryData()}
              disabled={isReseeding}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReseeding ? 'animate-spin' : ''}`} />
              <span>{isReseeding ? 'Reloading...' : 'Reload 14-Day Data'}</span>
            </button>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {freshnessText} · Auto every 3s
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            {activeBuildingMeta.shortName} Meters Live
          </span>
        </div>
      </div>

      {/* Right: 4 Summary Cards (7 Cols) */}
      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* KPI 1 */}
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isNow ? 'Live Power Now' : 'Total Power Used'}
              </span>
              <div className="mt-1.5 font-display font-bold text-3xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                {isNow ? `${liveZoneKw} kW` : energyDisplay}
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                {activeBuildingMeta.shortName} · {activeZone} ·{' '}
                {isNow ? 'Live right now' : activeHorizon}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-[#2B4C7E] dark:text-[#7BA6E0]">
              <Zap className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-end justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {isNow ? (
                <span>Updating every 3s</span>
              ) : (
                <>
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>
                    {resolvedBonus ? '11.4% less than normal' : '8.2% less than normal'}
                  </span>
                </>
              )}
            </span>
            <svg className="w-24 h-7" viewBox="0 0 96 32" fill="none" aria-hidden="true">
              <path
                d={sparkPath}
                stroke="#2B4C7E"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {/* KPI 2 */}
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isNow ? 'Hourly Savings Rate' : 'Money Saved'}
              </span>
              <div className="mt-1.5 font-display font-bold text-3xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                {isNow
                  ? `₹${hourlySavings.toFixed(2)}/hr`
                  : `₹${scaledSavings.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}`}
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                {isNow
                  ? `Saving right now in ${activeBuildingMeta.shortName}`
                  : `Total saved over ${activeHorizon}`}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isNow ? 'Live rate active' : '+12.4% more savings'}</span>
            </span>
            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
              {isNow ? '₹8.50/kWh now' : '₹8.50/kWh avg'}
            </span>
          </div>
        </div>

        {/* KPI 3 */}
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Building Score
              </span>
              <div className="mt-1.5 font-display font-bold text-3xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                {efficiencyScore}{' '}
                <span className="text-base font-medium text-neutral-400 dark:text-neutral-500">
                  / 100
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                {activeBuildingMeta.shortName} vs similar buildings
              </p>
            </div>

            <div className="relative w-11 h-11 shrink-0">
              <svg className="w-11 h-11 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  fill="none"
                  className="text-neutral-200 dark:text-neutral-800"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  stroke="#2B4C7E"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={113.1}
                  strokeDashoffset={113.1 * (1 - efficiencyScore / 100)}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-semibold text-neutral-900 dark:text-neutral-100">
                {efficiencyScore}%
              </span>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              {activeBuildingMeta.rankLabel}
            </span>
            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
              {activeBuildingMeta.eui}
            </span>
          </div>
        </div>

        {/* KPI 4 */}
        <div className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {isNow ? 'Carbon Saved Now' : 'Carbon Saved'}
              </span>
              <div className="mt-1.5 font-display font-bold text-3xl text-neutral-900 dark:text-neutral-100 tabular-nums tracking-tight">
                {isNow ? `${hourlyCarbonKg.toFixed(1)} kg/hr` : `${carbonPct}%`}
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                {isNow
                  ? `${carbonPct}% less CO₂ right now`
                  : `${scaledCarbonKg.toLocaleString()} kg CO₂ prevented`}
              </p>
            </div>
            <div className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-[#2B4C7E] dark:text-[#7BA6E0]">
              <Leaf className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80">
            <div className="w-full h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2B4C7E] rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, carbonPct * 4)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              <span>{isNow ? 'Live CO₂ Rate' : 'Verified Savings'}</span>
              <span>Goal: 20%</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
