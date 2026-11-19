import { ArrowUp, Bot, Loader2, RotateCcw, Sparkles, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { TELEMETRY_HOURS, useEnergyDashboard } from '../../context/EnergyDashboardContext';

export const QUICK_ANALYST_PROMPTS = [
  'Which part of the building is using the most electricity right now?',
  'Why did power jump at 2:30 PM and how can we fix it?',
  'How can we lower our electricity bill and carbon emissions?',
];

export const QUICK_MAINTENANCE_PROMPTS = [
  'Which assets in this building have the highest vibration or failure risk right now?',
  'Explain ISO 10816 vibration zones and which units need urgent inspection.',
  'How much downtime and ₹ cost can we save by prioritizing pending work orders?',
];

export function AiAnalystDrawer() {
  const {
    activeMilestone,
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

  const currentHour = TELEMETRY_HOURS[scrubberIndex];
  const currentKw = actualElectricity[scrubberIndex];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isAnalyzingAi) return;
    const q = input;
    setInput('');
    void askFacilityAnalyst(q);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 dark:bg-black/60 backdrop-blur-[3px]">
      <div className="fixed inset-0" onClick={() => setAiDrawerOpen(false)} />

      <aside
        className="relative z-10 w-full max-w-xl bg-white dark:bg-nocCard h-full border-l border-slate-200 dark:border-nocBorder shadow-2xl flex flex-col"
        aria-label="AI Building Helper"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-nocBorder flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] font-medium text-purple-700 dark:text-purple-400">
              AI BUILDING ASSISTANT · {activeBuildingMeta.shortName.toUpperCase()} ·{' '}
              {activeZone.toUpperCase()} ({currentHour} · {currentKw} kW)
            </div>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-slateDark dark:text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-royalBlue dark:text-blue-400" />
              <span>AI Building Helper</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {aiTurns.length > 0 && (
              <button
                type="button"
                onClick={clearAiTurns}
                title="Clear chat"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAiDrawerOpen(false)}
              aria-label="Close AI helper"
              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {aiTurns.length === 0 && !isAnalyzingAi && (
            <div className="space-y-4">
              <div className="rounded-xl border border-purple-200 dark:border-purple-800/70 bg-purple-50/70 dark:bg-purple-950/30 p-4 space-y-1.5">
                <div className="text-[13px] font-semibold text-slateDark dark:text-white">
                  {activeMilestone === 'M2'
                    ? 'Ask anything about equipment health, vibration, or work orders'
                    : 'Ask anything about electricity, cooling, lights, or savings'}
                </div>
                <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeMilestone === 'M2'
                    ? `Ask diagnostic questions about chillers, AHUs, pumps, ISO 10816 vibration thresholds, or repair priorities in ${activeBuildingMeta.shortName}.`
                    : `Type any question below to check live electricity and cooling numbers in ${activeBuildingMeta.shortName} and get simple, clear tips on how to lower your power bills and carbon emissions.`}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Quick Questions
                </div>
                {(activeMilestone === 'M2'
                  ? QUICK_MAINTENANCE_PROMPTS
                  : QUICK_ANALYST_PROMPTS
                ).map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void askFacilityAnalyst(prompt)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-[13px] text-slateDark dark:text-slate-100 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span>{prompt}</span>
                    <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {aiTurns.map((turn) => (
            <div key={turn.id} className="space-y-2.5">
              {turn.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-royalBlue text-white px-4 py-2.5 text-[13px]">
                    {turn.content}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`rounded-2xl border p-4 text-[13px] leading-relaxed whitespace-pre-line ${
                      turn.error
                        ? 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                        : 'border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated text-slateDark dark:text-slate-100'
                    }`}
                  >
                    {turn.content}
                  </div>

                  {turn.suggestions && turn.suggestions.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Helpful Suggestions ({turn.suggestions.length})
                      </div>
                      {turn.suggestions.map((sug) => (
                        <div
                          key={sug.id}
                          className="rounded-xl border border-purple-200 dark:border-purple-800/60 bg-purple-50/60 dark:bg-purple-950/30 p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-medium text-purple-700 dark:text-purple-300 truncate">
                              {sug.campus} · {sug.equipmentTag}
                            </span>
                            <span
                              className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                sug.priority === 'High'
                                  ? 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200'
                                  : sug.priority === 'Medium'
                                  ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                  : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                              }`}
                            >
                              {sug.priority} Priority
                            </span>
                          </div>
                          <div className="text-[13px] font-semibold text-slateDark dark:text-white">
                            {sug.title}
                          </div>
                          <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {sug.rationale}
                          </p>
                          <div className="pt-1 flex items-center gap-3 font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                            <span>Saves ~{sug.estimatedSavingsKw} kW</span>
                            <span className="text-slate-300 dark:text-slate-600">|</span>
                            <span>{sug.estimatedCarbonTco2Yr} tons CO₂/yr saved</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {isAnalyzingAi && (
            <div className="rounded-xl border border-purple-200 dark:border-purple-800/70 bg-purple-50/70 dark:bg-purple-950/30 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-purple-700 dark:text-purple-300">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Checking your building data...</span>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated/70 space-y-2.5"
        >
          {aiTurns.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {QUICK_ANALYST_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isAnalyzingAi}
                  onClick={() => void askFacilityAnalyst(prompt)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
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
              placeholder="Ask a question about electricity, cooling, lights, or savings..."
              className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard text-[13px] text-slateDark dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-royalBlue focus:ring-[3px] focus:ring-royalBlue/15 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isAnalyzingAi}
              aria-label="Send question"
              className="h-10 w-10 rounded-xl bg-royalBlue hover:bg-blue-700 text-white inline-flex items-center justify-center disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
