import {
  Activity,
  Bot,
  LayoutGrid,
  ThermometerSnowflake,
  TrendingUp,
  X,
} from 'lucide-react';
import { useFacilitySimulation } from '../../context/FacilitySimulationContext';
import { ScreenId } from '../../types/facility';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: ScreenId; label: string; icon: typeof LayoutGrid; badgeKey?: string }[] = [
  { id: 'overview', label: 'Command Overview', icon: LayoutGrid },
  { id: 'agent', label: 'Autonomous Agent', icon: Bot, badgeKey: 'pending' },
  { id: 'forecasting', label: 'Resource Forecasting', icon: TrendingUp },
  { id: 'telemetry', label: 'Live IoT Telemetry', icon: Activity, badgeKey: 'faults' },
  { id: 'hvac', label: 'HVAC & Chillers', icon: ThermometerSnowflake },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const {
    activeScreen,
    setActiveScreen,
    filteredAgentActions,
    filteredSensors,
    sites,
    activeSiteId,
    setActiveSiteId,
  } = useFacilitySimulation();

  const pendingCount = filteredAgentActions.filter((a) => a.status === 'Pending').length;
  const faultCount = filteredSensors.filter(
    (s) => s.state === 'Fault Detected' || s.state === 'Load Throttling'
  ).length;

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0] w-[256px] shrink-0">
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => {
            setActiveScreen('overview');
            onCloseMobile();
          }}
          className="text-left focus:outline-none"
        >
          <span className="font-display text-[16px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
            AetherBMS
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Workspace">
        <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#64748B]">Operations</div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeScreen === item.id;
          const badgeVal =
            item.badgeKey === 'pending'
              ? pendingCount
              : item.badgeKey === 'faults'
              ? faultCount
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveScreen(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#004AC6]'
                  : 'text-[#434655] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badgeVal > 0 && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                    item.badgeKey === 'faults'
                      ? 'bg-[#FFF1F2] text-[#9F1239]'
                      : 'bg-[#FAF5FF] text-[#6D28D9]'
                  }`}
                >
                  {badgeVal}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-5 px-2.5 pb-1.5 text-[11px] font-medium text-[#64748B]">
          Campus Portfolio
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setActiveSiteId('all');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[12px] transition-colors ${
              activeSiteId === 'all'
                ? 'bg-[#F8FAFC] font-semibold text-[#0F172A] border border-[#E2E8F0]'
                : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <span className="truncate">All 4 Campuses</span>
            <span className="font-mono text-[11px] tabular-nums">
              {sites.reduce((acc, s) => acc + s.livePowerKw, 0).toLocaleString()} kW
            </span>
          </button>

          {sites.map((site) => {
            const selected = activeSiteId === site.id;
            const dotColor =
              site.state === 'Fault Detected'
                ? 'bg-[#E11D48]'
                : site.state === 'Load Throttling'
                ? 'bg-[#F59E0B]'
                : site.state === 'Active Optimization'
                ? 'bg-[#2563EB]'
                : 'bg-[#10B981]';

            return (
              <button
                key={site.id}
                type="button"
                onClick={() => {
                  setActiveSiteId(site.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[12px] transition-colors ${
                  selected
                    ? 'bg-[#F8FAFC] font-semibold text-[#0F172A] border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                  <span className="truncate">{site.name}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums shrink-0">
                  {site.livePowerKw.toLocaleString()} kW
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="p-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
          <span>Portfolio Footprint</span>
          <span className="font-mono text-[#0F172A] font-medium tabular-nums">1.48M sq ft</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
          <span>Telemetry Protocol</span>
          <span className="font-mono text-[#0F172A]">BACnet · Modbus</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0 shrink-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/25 backdrop-blur-[3px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
