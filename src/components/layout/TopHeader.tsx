import { Bot, Menu, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { useFacilitySimulation } from '../../context/FacilitySimulationContext';
import { ScreenId, SiteId } from '../../types/facility';

interface TopHeaderProps {
  onOpenMobileNav: () => void;
}

const SCREEN_TITLES: Record<ScreenId, string> = {
  overview: 'Command Overview',
  agent: 'Autonomous Agent & Setpoints',
  forecasting: 'Resource & Carbon Forecasting',
  telemetry: 'Live IoT Telemetry Stream',
  hvac: 'HVAC Thermal & Chiller Staging',
};

export function TopHeader({ onOpenMobileNav }: TopHeaderProps) {
  const {
    activeScreen,
    activeSiteId,
    setActiveSiteId,
    sites,
    isStreaming,
    toggleStreaming,
    lastTickTime,
    triggerPortfolioPeakShed,
    resetSimulation,
    setAiDrawerOpen,
  } = useFacilitySimulation();

  const currentSiteName =
    activeSiteId === 'all'
      ? 'Global Campus Portfolio'
      : sites.find((s) => s.id === activeSiteId)?.name || 'Campus';

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E2E8F0] px-4 lg:px-7 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-[13px] min-w-0 truncate"
        >
          <span className="hidden sm:inline text-[#64748B] whitespace-nowrap">
            {currentSiteName}
          </span>
          <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-[#0F172A] truncate">
            {SCREEN_TITLES[activeScreen]}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <select
          aria-label="Select campus site"
          value={activeSiteId}
          onChange={(e) => setActiveSiteId(e.target.value as SiteId)}
          className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[12px] font-medium text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-[3px] focus:ring-[#2563EB]/15"
        >
          <option value="all">All Campuses (4)</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.shortCode})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={toggleStreaming}
          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
          title={isStreaming ? 'Pause live 2s telemetry feed' : 'Resume live 2s telemetry feed'}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isStreaming ? 'bg-[#10B981] animate-pulse' : 'bg-[#94A3B8]'
            }`}
            aria-hidden="true"
          />
          {isStreaming ? (
            <Pause className="w-3 h-3 text-[#64748B]" />
          ) : (
            <Play className="w-3 h-3 text-[#2563EB]" />
          )}
          <span className="font-mono text-[11px] tabular-nums hidden md:inline">
            {isStreaming ? `LIVE · ${lastTickTime}` : 'PAUSED'}
          </span>
        </button>

        <button
          type="button"
          onClick={resetSimulation}
          title="Restore baseline setpoints"
          className="h-8 w-8 hidden sm:inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAiDrawerOpen(true)}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E9D5FF] bg-[#FAF5FF] hover:bg-[#F3E8FF] text-[#5B21B6] text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Bot className="w-3.5 h-3.5" />
          <span>Ask AI Analyst</span>
        </button>

        <button
          type="button"
          onClick={triggerPortfolioPeakShed}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Engage Peak Shed</span>
        </button>
      </div>
    </header>
  );
}
