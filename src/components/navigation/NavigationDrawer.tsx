import { useEffect } from 'react';
import {
  Bot,
  Building2,
  Check,
  FileSpreadsheet,
  FileText,
  Mail,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import {
  BUILDING_LIST,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';
import {
  formatBuildingName,
  MILESTONE_DEFINITIONS,
} from './milestoneViews';

interface NavigationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NavigationDrawer({ open, onClose }: NavigationDrawerProps) {
  const {
    activeMilestone,
    activeSubView,
    setActiveSubView,
    activeBuildingId,
    setActiveBuildingId,
    maintenanceBuildingId,
    setMaintenanceBuildingId,
    occupancyBuildingId,
    setOccupancyBuildingId,
    costBuildingId,
    setCostBuildingId,
    themeMode,
    setThemeMode,
    openDeptDirectory,
    setAiDrawerOpen,
    openReportModal,
  } = useEnergyDashboard();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentScopeId =
    activeMilestone === 'M2'
      ? maintenanceBuildingId
      : activeMilestone === 'M3'
      ? occupancyBuildingId
      : activeMilestone === 'M4'
      ? costBuildingId
      : activeBuildingId;

  const handleSelectBuilding = (id: 'ALL' | 'FAC-001' | 'FAC-002' | 'FAC-003') => {
    if (activeMilestone === 'M2') setMaintenanceBuildingId(id);
    else if (activeMilestone === 'M3') setOccupancyBuildingId(id);
    else if (activeMilestone === 'M4') setCostBuildingId(id);
    else if (id !== 'ALL') setActiveBuildingId(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation Menu">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-neutral-950/25 dark:bg-black/60 backdrop-blur-[1px] transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-[#141923] border-r border-neutral-200 dark:border-neutral-800 h-full flex flex-col justify-between">
        <div className="overflow-y-auto flex-1">
          {/* Drawer Brand Header */}
          <div className="h-14 px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-[#2B4C7E] text-white flex items-center justify-center">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-tight">
                  FacilityOps
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-tight">
                  Operations Suite
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Active Module Views */}
          <div className="p-3 space-y-5">
            <div>
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                {MILESTONE_DEFINITIONS[activeMilestone].title} Views
              </p>
              <nav
                className="space-y-1"
                aria-label={`${MILESTONE_DEFINITIONS[activeMilestone].title} Views`}
              >
                {MILESTONE_DEFINITIONS[activeMilestone].views.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSubView === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setActiveSubView(item.key);
                        onClose();
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={
                        isActive
                          ? 'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg bg-[#2B4C7E]/10 dark:bg-[#2B4C7E]/25 text-[#2B4C7E] dark:text-[#7BA6E0] text-left transition-colors cursor-pointer'
                          : 'w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-left transition-colors cursor-pointer'
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs leading-tight ${
                              isActive ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {item.label}
                          </span>
                          {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Building Scope */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Building Scope
              </p>
              <div className="space-y-1">
                {activeMilestone !== 'M1' && (
                  <button
                    type="button"
                    onClick={() => handleSelectBuilding('ALL')}
                    className={
                      currentScopeId === 'ALL'
                        ? 'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer'
                        : 'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 cursor-pointer'
                    }
                  >
                    <span>All Buildings</span>
                    <span className="text-[11px] text-neutral-400">A – C</span>
                  </button>
                )}
                {BUILDING_LIST.map((b) => {
                  const active = currentScopeId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleSelectBuilding(b.id)}
                      className={
                        active
                          ? 'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer'
                          : 'w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/60 cursor-pointer'
                      }
                    >
                      <span>{b.shortName}</span>
                      <span className="text-[11px] text-neutral-400">
                        {formatBuildingName(b.id, 'subtitle')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Workspace Actions */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Workspace Tools
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    openDeptDirectory('directory');
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-neutral-500" />
                  <span>Manager Emails &amp; Sent Logs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiDrawerOpen(true);
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-neutral-500" />
                  <span>Ask AI Assistant</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openReportModal('csv');
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-neutral-500" />
                  <span>Export Data Table (CSV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openReportModal('pdf');
                    onClose();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-neutral-500" />
                  <span>Create Report</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Appearance Toggle */}
        <div className="p-3 border-t border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Appearance
            </span>
            <div className="inline-flex items-center p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900">
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className={
                  themeMode === 'light'
                    ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white text-neutral-900 border border-neutral-200 cursor-pointer'
                    : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer'
                }
              >
                <Sun className="w-3 h-3" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={
                  themeMode === 'dark'
                    ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-neutral-800 text-neutral-100 border border-neutral-700 cursor-pointer'
                    : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer'
                }
              >
                <Moon className="w-3 h-3" />
                <span>Dark</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
