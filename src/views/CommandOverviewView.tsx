import { ArrowUpRight, Bot, Check, SlidersHorizontal, Sparkles } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useFacilitySimulation } from '../context/FacilitySimulationContext';
import { BASELINE_24H_SERIES } from '../data/initialFacilityData';
import { FacilityFloorplanHeatmap } from '../components/charts/FacilityFloorplanHeatmap';
import { TelemetryAreaChart } from '../components/charts/TelemetryAreaChart';
import { StatusBadge } from '../components/ui/StatusBadge';

export function CommandOverviewView() {
  const {
    filteredSites,
    sites,
    filteredSensors,
    filteredAgentActions,
    approveAgentAction,
    setEditingActionId,
    setSelectedSensorId,
    setActiveScreen,
    setActiveSiteId,
    activeSiteId,
    askFacilityAnalyst,
    isAnalyzingAi,
  } = useFacilitySimulation();

  const [quickPrompt, setQuickPrompt] = useState('');

  const handleQuickAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim() || isAnalyzingAi) return;
    const q = quickPrompt;
    setQuickPrompt('');
    void askFacilityAnalyst(q, true);
  };

  const totalLivePowerKw = filteredSites.reduce((acc, s) => acc + s.livePowerKw, 0);
  const totalBasePowerKw = filteredSites.reduce((acc, s) => acc + s.basePowerKw, 0);
  const powerDeltaPct = Number(
    (((totalLivePowerKw - totalBasePowerKw) / (totalBasePowerKw || 1)) * 100).toFixed(1)
  );

  const avgWaterReclaim =
    filteredSites.reduce((acc, s) => acc + s.waterReclaimPct, 0) / (filteredSites.length || 1);
  const totalDailyWaterKl = filteredSites.reduce((acc, s) => acc + s.dailyWaterKl, 0);

  const totalCarbonOffset = filteredSites.reduce((acc, s) => acc + s.carbonOffsetTco2, 0);
  const runningChillers = filteredSites.flatMap((s) =>
    s.chillers.filter((c) => c.status === 'Running')
  );
  const avgCop =
    runningChillers.reduce((acc, c) => acc + c.cop, 0) / (runningChillers.length || 1);

  const pendingActions = filteredAgentActions.filter((a) => a.status === 'Pending');
  const prioritySensors = [...filteredSensors]
    .sort((a, b) => {
      const rank = {
        'Fault Detected': 0,
        'Load Throttling': 1,
        'Active Optimization': 2,
        'Autonomous Nominal': 3,
      };
      return rank[a.state] - rank[b.state];
    })
    .slice(0, 5);

  const portfolioBaseSum = sites.reduce((acc, s) => acc + s.basePowerKw, 0) || 1;
  const scaleFactor = totalBasePowerKw / portfolioBaseSum;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#0F172A]">
            {activeSiteId === 'all'
              ? 'Global R&D Portfolio Command'
              : `${filteredSites[0]?.name} Operations`}
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            {filteredSites.length} campus{filteredSites.length > 1 ? 'es' : ''} ·{' '}
            {filteredSites.reduce((acc, s) => acc + s.areaSqFt, 0).toLocaleString()} sq ft monitored ·{' '}
            {runningChillers.length} active chillers online
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveScreen('telemetry')}
            className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Inspect {filteredSensors.length} Registers</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#64748B]" />
          </button>
        </div>
      </div>

      {/* LangGraph AI Telemetry Spotlight Bar */}
      <div className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="h-8 w-8 rounded-lg bg-white border border-[#E9D5FF] flex items-center justify-center text-[#6D28D9]">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[13px] font-semibold text-[#0F172A]">
              LangGraph AI Facility Analyst
            </div>
            <div className="text-[11px] text-[#64748B]">
              Ask where current/power is peaking or request read-only optimization advice
            </div>
          </div>
        </div>

        <form onSubmit={handleQuickAsk} className="flex flex-1 max-w-2xl items-center gap-2">
          <input
            type="text"
            value={quickPrompt}
            onChange={(e) => setQuickPrompt(e.target.value)}
            placeholder="e.g. Where is electrical current utilizing the most right now?"
            className="flex-1 h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] focus:ring-[3px] focus:ring-[#2563EB]/15"
          />
          <button
            type="button"
            onClick={() =>
              void askFacilityAnalyst(
                'Where is electrical current utilizing the most right now?',
                true
              )
            }
            className="hidden sm:inline-flex h-9 px-3 rounded-lg border border-[#E9D5FF] bg-white hover:bg-[#F3E8FF] text-[12px] font-medium text-[#5B21B6] items-center gap-1 whitespace-nowrap transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analyze Peak Current</span>
          </button>
          <button
            type="submit"
            disabled={!quickPrompt.trim() || isAnalyzingAi}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            Ask Analyst
          </button>
        </form>
      </div>

      {/* Bento KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#EFF6FF] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[13px] font-semibold text-[#0F172A]">
              Grid Electrical Load
            </span>
            <span className="font-mono text-[11px] text-[#1E40AF]">METER-BUS-A</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[28px] font-semibold text-[#0F172A] tabular-nums tracking-tight">
              {totalLivePowerKw.toLocaleString()}
              <span className="text-[14px] font-medium text-[#434655] ml-1">kW</span>
            </span>
            <span
              className={`font-mono text-[12px] font-medium tabular-nums ${
                powerDeltaPct <= 0 ? 'text-[#065F46]' : 'text-[#9F1239]'
              }`}
            >
              {powerDeltaPct > 0 ? `+${powerDeltaPct}%` : `${powerDeltaPct}%`} vs base
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#DBEAFE] text-[11px] text-[#434655] flex justify-between">
            <span>Scheduled Baseline</span>
            <span className="font-mono tabular-nums">{totalBasePowerKw.toLocaleString()} kW</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F0FDFA] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[13px] font-semibold text-[#0F172A]">
              Hydraulic Reclaim Loop
            </span>
            <span className="font-mono text-[11px] text-[#0F766E]">HYD-RECLAIM</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[28px] font-semibold text-[#0F172A] tabular-nums tracking-tight">
              {avgWaterReclaim.toFixed(1)}
              <span className="text-[14px] font-medium text-[#434655] ml-1">%</span>
            </span>
            <span className="font-mono text-[12px] font-medium text-[#0D9488] tabular-nums">
              {totalDailyWaterKl.toFixed(1)} kL/d
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#CCFBF1] text-[11px] text-[#434655] flex justify-between">
            <span>Greywater Condenser Offset</span>
            <span className="font-mono tabular-nums">+6.4% YoY</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F0FDF4] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[13px] font-semibold text-[#0F172A]">
              Net Carbon Offset
            </span>
            <span className="font-mono text-[11px] text-[#047857]">SCOPE-2-NET</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[28px] font-semibold text-[#0F172A] tabular-nums tracking-tight">
              {totalCarbonOffset.toFixed(1)}
              <span className="text-[14px] font-medium text-[#434655] ml-1">tCO2e</span>
            </span>
            <span className="font-mono text-[12px] font-medium text-[#065F46] tabular-nums">
              Today
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#DCFCE7] text-[11px] text-[#434655] flex justify-between">
            <span>Weighted Grid Intensity</span>
            <span className="font-mono tabular-nums">
              {Math.round(
                filteredSites.reduce((a, s) => a + s.gridIntensityGco2, 0) /
                  (filteredSites.length || 1)
              )}{' '}
              g/kWh
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[13px] font-semibold text-[#0F172A]">
              Thermal Plant Efficiency
            </span>
            <span className="font-mono text-[11px] text-[#B45309]">CHW-HEADER</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-[28px] font-semibold text-[#0F172A] tabular-nums tracking-tight">
              {avgCop.toFixed(2)}
              <span className="text-[14px] font-medium text-[#434655] ml-1">COP</span>
            </span>
            <span className="font-mono text-[12px] font-medium text-[#0F172A] tabular-nums">
              {filteredSites[0]?.setpoints.chilledWaterTempC.toFixed(1)}°C CHW
            </span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#E2E8F0] text-[11px] text-[#434655] flex justify-between">
            <span>Avg Duct Static Target</span>
            <span className="font-mono tabular-nums">
              {Math.round(
                filteredSites.reduce((a, s) => a + s.setpoints.staticDuctPressurePa, 0) /
                  (filteredSites.length || 1)
              )}{' '}
              Pa
            </span>
          </div>
        </div>
      </div>

      {/* Main 12-Col Split: Chart (8 cols) + Priority Agentic Recommendations (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-8 surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                24-Hour Electrical & Thermal Load Telemetry
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Live substation power draw compared against unoptimized baseline and chiller load
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#64748B] shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#2563EB]" />
                <span>Autonomous kW</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#F59E0B]" />
                <span>Thermal kW</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 border-t border-dashed border-[#94A3B8]" />
                <span>Baseline</span>
              </span>
            </div>
          </div>

          <TelemetryAreaChart
            data={BASELINE_24H_SERIES}
            scaleFactor={scaleFactor}
            livePowerKw={totalLivePowerKw}
          />
        </section>

        <section className="xl:col-span-4 surface-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Autonomous Agent Queue
              </h2>
              <p className="text-[12px] text-[#64748B]">
                {pendingActions.length} pending optimization{pendingActions.length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveScreen('agent')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#004AC6] whitespace-nowrap"
            >
              View All
            </button>
          </div>

          <div className="space-y-3 flex-1">
            {pendingActions.length === 0 ? (
              <div className="h-full min-h-[180px] rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 flex flex-col items-center justify-center text-center">
                <div className="text-[13px] font-semibold text-[#0F172A]">
                  All Agent Recommendations Resolved
                </div>
                <p className="text-[12px] text-[#64748B] mt-1">
                  Autonomous control loops are operating within nominal efficiency envelopes.
                </p>
              </div>
            ) : (
              pendingActions.slice(0, 2).map((action) => (
                <div
                  key={action.id}
                  className="rounded-xl border border-[#E9D5FF] bg-[#FAF5FF] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-[#6D28D9] truncate">
                      {action.equipmentTag}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#5B21B6] tabular-nums shrink-0">
                      CONFIDENCE: {action.confidencePct}%
                    </span>
                  </div>

                  <div className="text-[13px] font-semibold text-[#0F172A] leading-snug">
                    {action.title}
                  </div>

                  <div className="font-mono text-[11px] text-[#434655] bg-white/80 border border-[#E9D5FF] rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="truncate">{action.proposedVector}</span>
                    <span className="text-[#065F46] font-semibold shrink-0 tabular-nums">
                      -{action.projectedSavingsKw} kW
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => approveAgentAction(action.id)}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Autonomous Action</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingActionId(action.id)}
                      className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-[12px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#64748B]" />
                      <span>Modify Setpoint</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Spatial Architectural Floor-Plan Heat Map */}
      <FacilityFloorplanHeatmap />

      {/* Bottom 12-Col Split: Campus Matrix (5 cols) + Priority Telemetry Registers (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Campus Telemetry Matrix
            </h2>
            <button
              type="button"
              onClick={() => setActiveScreen('hvac')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#004AC6]"
            >
              Chiller Staging
            </button>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {sites.map((site) => {
              const isSelected = activeSiteId === site.id;
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setActiveSiteId(isSelected ? 'all' : site.id)}
                  className={`w-full py-2.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-3 text-left transition-colors ${
                    isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-[#0F172A] truncate">
                      {site.name}
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      {site.location} · {site.occupancyPct}% occ · {site.outsideTempC}°C ext
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="font-mono text-[13px] font-semibold text-[#0F172A] tabular-nums">
                        {site.livePowerKw.toLocaleString()} kW
                      </div>
                      <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {site.setpoints.chilledWaterTempC.toFixed(1)}°C CHW
                      </div>
                    </div>
                    <StatusBadge state={site.state} compact />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="xl:col-span-7 surface-card rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Priority Sensor Registers
              </h2>
              <p className="text-[12px] text-[#64748B]">
                Click any register row to inspect envelope bounds and diagnostics
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveScreen('telemetry')}
              className="text-[12px] font-medium text-[#2563EB] hover:text-[#004AC6] whitespace-nowrap"
            >
              Full Stream
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 px-4">Register</th>
                  <th className="py-2.5 px-3">Point Description</th>
                  <th className="py-2.5 px-3 text-right">Live Value</th>
                  <th className="py-2.5 px-3 text-right">Delta</th>
                  <th className="py-2.5 px-4 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[12px]">
                {prioritySensors.map((sen) => (
                  <tr
                    key={sen.id}
                    onClick={() => setSelectedSensorId(sen.id)}
                    className="h-10 hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    <td className="px-4 font-mono text-[11px] font-medium text-[#434655] whitespace-nowrap">
                      {sen.register}
                    </td>
                    <td className="px-3 text-[#0F172A] font-medium truncate max-w-[200px]">
                      {sen.name}
                    </td>
                    <td className="px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {sen.value.toFixed(1)} {sen.unit}
                    </td>
                    <td
                      className={`px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                        sen.deltaPct > 15
                          ? 'text-[#E11D48] font-semibold'
                          : sen.deltaPct < 0
                          ? 'text-[#065F46]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {sen.deltaPct > 0 ? `+${sen.deltaPct}%` : `${sen.deltaPct}%`}
                    </td>
                    <td className="px-4 text-right">
                      <StatusBadge state={sen.state} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
