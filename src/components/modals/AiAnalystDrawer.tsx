import {
  ArrowUp,
  Bot,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, ReactNode, useState } from 'react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

const STARTER_PROMPTS: string[] = [
  'Hello! What can you help me with?',
  'How are Energy, Machine Health, Rooms & Security, and Budget performing together?',
  'Which machines need urgent repair soon across Building A, B & C?',
  'Where can we cut electricity waste and save money fastest?',
];

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={idx}
          className="font-semibold text-neutral-950 dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedPointAnswer({ content }: { content: string }) {
  const normalized = content
    .replace(/([^\n])\s*-\s+(\*\*[^*]+\*\*)/g, '$1\n- $2')
    .replace(/([^\n])\s+(\d+\.)\s+(\*\*[^*]+\*\*)/g, '$1\n$2 $3');

  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return <span>{content}</span>;
  }

  return (
    <div className="space-y-2.5 text-[13px] leading-relaxed">
      {lines.map((line, index) => {
        const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
        if (headingMatch) {
          return (
            <div
              key={index}
              className="text-[13px] font-semibold text-neutral-950 dark:text-white pt-0.5"
            >
              {renderInlineBold(headingMatch[1])}
            </div>
          );
        }

        const standaloneBoldHeading =
          line.startsWith('**') &&
          line.endsWith('**') &&
          line.indexOf('**', 2) === line.length - 2;
        if (standaloneBoldHeading) {
          return (
            <div
              key={index}
              className="text-[13px] font-semibold text-neutral-950 dark:text-white border-b border-neutral-200/80 dark:border-neutral-800 pb-1.5"
            >
              {line.slice(2, -2)}
            </div>
          );
        }

        const numberedMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
        if (numberedMatch) {
          return (
            <div key={index} className="flex items-start gap-2.5">
              <span className="mt-0.5 w-5 h-5 rounded-md bg-[#2B4C7E]/10 dark:bg-[#7BA6E0]/15 text-[#2B4C7E] dark:text-[#7BA6E0] font-mono text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                {numberedMatch[1]}
              </span>
              <div className="flex-1 text-neutral-800 dark:text-neutral-200">
                {renderInlineBold(numberedMatch[2])}
              </div>
            </div>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2.5">
              <span
                className="mt-2 w-1.5 h-1.5 rounded-full bg-[#2B4C7E] dark:bg-[#7BA6E0] shrink-0"
                aria-hidden="true"
              />
              <div className="flex-1 text-neutral-800 dark:text-neutral-200">
                {renderInlineBold(bulletMatch[1])}
              </div>
            </div>
          );
        }

        return (
          <p key={index} className="text-neutral-800 dark:text-neutral-200">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
}

export function AiAnalystDrawer() {
  const {
    aiDrawerOpen,
    setAiDrawerOpen,
    aiTurns,
    isAnalyzingAi,
    askFacilityAnalyst,
    clearAiTurns,
  } = useEnergyDashboard();

  const [input, setInput] = useState('');

  if (!aiDrawerOpen) return null;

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
        aria-label="AI Assistant"
      >
        {/* Clean Minimalist Header */}
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[17px] font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0] shrink-0" />
              <span>AI Assistant</span>
            </h2>
            <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400 truncate">
              Ask any general question or check live building operations
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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
              aria-label="Close AI assistant"
              className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {aiTurns.length === 0 && !isAnalyzingAi && (
            <div className="space-y-4">
              <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-4 space-y-1.5">
                <div className="text-[13px] font-semibold text-neutral-900 dark:text-neutral-100">
                  How can I help you today?
                </div>
                <p className="text-[12px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  Chat normally, ask general questions, or ask about Energy, Machine Health, Rooms &amp; Security, and Budgets across Building A, Building B, and Building C.
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Try Saying
                </div>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void askFacilityAnalyst(prompt)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1C2331] hover:bg-neutral-50 dark:hover:bg-neutral-800/80 text-[13px] text-neutral-900 dark:text-neutral-100 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="leading-snug">{prompt}</span>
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
                <div className="space-y-2.5">
                  <div
                    className={`rounded-xl border p-4 ${
                      turn.error
                        ? 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {turn.error ? (
                      <div className="text-[13px] leading-relaxed">{turn.content}</div>
                    ) : (
                      <FormattedPointAnswer content={turn.content} />
                    )}
                  </div>

                  {turn.suggestions && turn.suggestions.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Helpful Next Actions ({turn.suggestions.length})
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
              <span>Thinking...</span>
            </div>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isAnalyzingAi}
              placeholder="Say hello, ask any general question, or ask about your buildings..."
              className="flex-1 h-10 px-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-[13px] text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#2B4C7E] focus:ring-1 focus:ring-[#2B4C7E] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isAnalyzingAi}
              aria-label="Send message"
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
