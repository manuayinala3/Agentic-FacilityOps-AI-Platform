import { ArrowUp, Bot, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  BUILDING_PROFILES,
  TELEMETRY_HOURS,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';

const QUICK_ANALYST_PROMPTS = [
  'Which part of the building is using the most electricity right now?',
  'Why did power jump at 2:30 PM and how can we fix it?',
  'How can we lower our electricity bill and carbon emissions?',
];

const QUICK_MAINTENANCE_PROMPTS = [
  'Which assets in this building have the highest vibration or failure risk right now?',
  'Explain ISO 10816 vibration zones and which units need urgent inspection.',
  'How much downtime and ₹ cost can we save by prioritizing pending work orders?',
];

const QUICK_OCCUPANCY_SECURITY_PROMPTS = [
  'Which building zones are overcrowded or underutilized right now?',
  'Summarize open unauthorized badge, tailgate, and visitor security alerts.',
  'How accurate is our 7-day occupancy forecast and how should HVAC adjust?',
];

const QUICK_COST_EXECUTIVE_PROMPTS = [
  'Which pending M1–M4 recommendations deliver the highest monthly OPEX savings and fastest payback?',
  'Which vendor contracts have reclaimable spend or low utilization right now?',
  'How are M1 Energy, M2 Maintenance, and M3 Occupancy agents driving overall facility ROI?',
];

export function AiAnalystDrawer() {
  const {
    activeMilestone,
    maintenanceBuildingId,
    occupancyBuildingId,
    costBuildingId,
    aiDrawerOpen,
    setAiDrawerOpen,
    aiTurns,
    isAnalyzingAi,
    askFacilityAnalyst,
    clearAiTurns,
    activeBuildingMeta,
    activeZone,
    scrubberIndex,
    actualElectricity,
  } = useEnergyDashboard();

  const [input, setInput] = useState('');

  if (!aiDrawerOpen) return null;

  const isMaintenance = activeMilestone === 'M2';
  const isOccupancySecurity = activeMilestone === 'M3';
  const isCostExecutive = activeMilestone === 'M4';
  const currentHour = TELEMETRY_HOURS[scrubberIndex];
  const currentKw = actualElectricity[scrubberIndex];
  const maintScopeLabel =
    maintenanceBuildingId === 'ALL'
      ? 'All Buildings'
      : BUILDING_PROFILES[maintenanceBuildingId].shortName;
  const occScopeLabel =
    occupancyBuildingId === 'ALL'
      ? 'All Buildings'
      : BUILDING_PROFILES[occupancyBuildingId].shortName;
  const costScopeLabel =
    costBuildingId === 'ALL'
      ? 'All Buildings'
      : BUILDING_PROFILES[costBuildingId].shortName;
  const activePrompts = isCostExecutive
    ? QUICK_COST_EXECUTIVE_PROMPTS
    : isOccupancySecurity
    ? QUICK_OCCUPANCY_SECURITY_PROMPTS
    : isMaintenance
    ? QUICK_MAINTENANCE_PROMPTS
    : QUICK_ANALYST_PROMPTS;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isAnalyzingAi) return;
    const q = input;
    setInput('');
    void askFacilityAnalyst(q);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-neutral-950/40 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={() => setAiDrawerOpen(false)} />

      <aside
        className="relative z-10 w-full max-w-xl bg-white dark:bg-[#141923] h-full border-l border-neutral-200 dark:border-neutral-800 shadow-elevated flex flex-col"
        aria-label="AI Building Helper"
      >
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0]">
              {isCostExecutive
                ? `COST & EXECUTIVE AGENT · ${costScopeLabel.toUpperCase()} · OPEX & CROSS-AGENT ROI`
                : isOccupancySecurity
                ? `OCCUPANCY & SECURITY AGENT · ${occScopeLabel.toUpperCase()} · ACCESS & FORECASTING`
                : isMaintenance
                ? `AI MAINTENANCE ASSISTANT · ${maintScopeLabel.toUpperCase()} · ISO 10816 & WORK ORDERS`
                : `AI ENERGY ASSISTANT · ${activeBuildingMeta.shortName.toUpperCase()} · ${activeZone.toUpperCase()} (${currentHour} · ${currentKw} kW)`}
            </div>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
              <span>
                {isCostExecutive
                  ? 'Executive Cost & ROI Helper'
                  : isOccupancySecurity
                  ? 'Occupancy & Security Helper'
                  : isMaintenance
                  ? 'AI Maintenance Helper'
                  : 'AI Building Helper'}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {aiTurns.length > 0 && (
              <button
                type="button"
                onClick={clearAiTurns}
                title="Clear chat"
                className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAiDrawerOpen(false)}
              aria-label="Close AI helper"
              className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {aiTurns.length === 0 && !isAnalyzingAi && (
            <div className="space-y-4">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-4 space-y-1.5">
                <div className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">
                  {isCostExecutive
                    ? 'Ask about OPEX budgets, vendor contracts, or cross-agent ROI'
                    : isOccupancySecurity
                    ? 'Ask about occupancy rates, overcrowding, visitors, or security alerts'
                    : isMaintenance
                    ? 'Ask anything about equipment health, vibration, or work orders'
                    : 'Ask anything about electricity, cooling, lights, or savings'}
                </div>
                <p className="text-[12px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {isCostExecutive
                    ? `Inspect monthly OPEX variance, reclaimable vendor retainers, payback timelines, and cross-agent optimization opportunities across ${costScopeLabel}.`
                    : isOccupancySecurity
                    ? `Analyze live zone utilization, 7-day occupancy forecast accuracy, active visitor passes, and badge/CCTV security alerts across ${occScopeLabel}.`
                    : isMaintenance
                    ? `Ask diagnostic questions about chillers, AHUs, pumps, ISO 10816 vibration thresholds, bearing temperatures, or repair priorities in ${maintScopeLabel}.`
                    : `Type any question below to check live electricity and cooling numbers in ${activeBuildingMeta.shortName} and get simple, clear tips on how to lower your power bills and carbon emissions.`}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Quick Questions
                </div>
                {activePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void askFacilityAnalyst(prompt)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1C2331] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 text-[13px] text-neutral-900 dark:text-neutral-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span>{prompt}</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {aiTurns.map((turn) => (
            <div key={turn.id} className="space-y-2.5">
              {turn.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#2B4C7E] text-white px-4 py-2.5 text-[13px]">
                    {turn.content}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`rounded-xl border p-4 text-[13px] leading-relaxed whitespace-pre-line ${
                      turn.error
                        ? 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {turn.content}
                  </div>

                  {turn.suggestions && turn.suggestions.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Helpful Suggestions ({turn.suggestions.length})
                      </div>
                      {turn.suggestions.map((sug) => (
                        <div
                          key={sug.id}
                          className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1C2331]/70 p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] truncate">
                              {sug.campus} · {sug.equipmentTag}
                            </span>
                            <span
                              className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                                sug.priority === 'High'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                                  : sug.priority === 'Medium'
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {sug.priority} Priority
                            </span>
                          </div>
                          <div className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">
                            {sug.title}
                          </div>
                          <p className="text-[12px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                            {sug.rationale}
                          </p>
                          {(sug.impactLabel ||
                            sug.estimatedSavingsKw > 0 ||
                            sug.estimatedCarbonTco2Yr > 0) && (
                            <div className="pt-1 flex items-center gap-3 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {sug.impactLabel ? (
                                <span>{sug.impactLabel}</span>
                              ) : (
                                <>
                                  <span>Saves ~{sug.estimatedSavingsKw} kW</span>
                                  <span className="text-neutral-300 dark:text-neutral-600">|</span>
                                  <span>{sug.estimatedCarbonTco2Yr} tons CO₂/yr saved</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {isAnalyzingAi && (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-neutral-700 dark:text-neutral-200">
              <Loader2 className="w-4 h-4 animate-spin text-[#2B4C7E] dark:text-[#7BA6E0] shrink-0" />
              <span>
                {isCostExecutive
                  ? 'Analyzing OPEX ledger, vendor contracts & cross-agent savings...'
                  : isOccupancySecurity
                  ? 'Analyzing occupancy, visitor & access control telemetry...'
                  : isMaintenance
                  ? 'Analyzing equipment health, vibration & work orders...'
                  : 'Checking your live building energy data...'}
              </span>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-2.5"
        >
          {aiTurns.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {activePrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isAnalyzingAi}
                  onClick={() => void askFacilityAnalyst(prompt)}
                  className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[11px] text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isAnalyzingAi}
              placeholder={
                isCostExecutive
                  ? 'Ask about OPEX budgets, vendor reclaimable spend, or cross-agent ROI...'
                  : isOccupancySecurity
                  ? 'Ask about occupancy rates, overcrowding, visitors, or badge alerts...'
                  : isMaintenance
                  ? 'Ask about asset health, vibration (mm/s), temps, or work orders...'
                  : 'Ask a question about electricity, cooling, lights, or savings...'
              }
              className="flex-1 h-10 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-[13px] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#2B4C7E] focus:ring-1 focus:ring-[#2B4C7E] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isAnalyzingAi}
              aria-label="Send question"
              className="h-10 w-10 rounded-xl bg-[#2B4C7E] hover:bg-[#223D66] text-white inline-flex items-center justify-center disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
