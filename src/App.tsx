import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DashboardHeader } from './components/dashboard/DashboardHeader';
import { EnergyActivityLogsPanel } from './components/dashboard/EnergyActivityLogsPanel';
import { RowFourAnalytics } from './components/dashboard/RowFourAnalytics';
import { RowOneOverview } from './components/dashboard/RowOneOverview';
import { RowThreeBenchmark } from './components/dashboard/RowThreeBenchmark';
import { RowThreeOperations } from './components/dashboard/RowThreeOperations';
import { RowTwoTelemetry } from './components/dashboard/RowTwoTelemetry';
import { FacilityFloorPlan } from './components/floorplan/FacilityFloorPlan';
import { AiAnalystDrawer } from './components/modals/AiAnalystDrawer';
import { DepartmentDirectoryModal } from './components/modals/DepartmentDirectoryModal';
import { EmailConfirmationModal } from './components/modals/EmailConfirmationModal';
import { IsoReportModal } from './components/modals/IsoReportModal';
import { ZoneDrillDownModal } from './components/modals/ZoneDrillDownModal';
import { MilestoneToolbar } from './components/navigation/MilestoneToolbar';
import {
  EnergyDashboardProvider,
  useEnergyDashboard,
} from './context/EnergyDashboardContext';
import { MaintenanceDashboardView } from './views/MaintenanceDashboardView';
import { OccupancySecurityView } from './views/OccupancySecurityView';
import { CostExecutiveView } from './views/CostExecutiveView';

function DashboardWorkspace() {
  const { activeMilestone, activeSubView, toast } = useEnergyDashboard();

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardHeader />

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 flex-1">
        <MilestoneToolbar />

        {activeMilestone === 'M1' ? (
          activeSubView === 'charts' ? (
            <>
              <RowTwoTelemetry />
              <RowThreeBenchmark />
              <RowFourAnalytics />
            </>
          ) : activeSubView === 'spatial' ? (
            <FacilityFloorPlan defaultOverlay="energy" />
          ) : activeSubView === 'logs' ? (
            <>
              <RowThreeOperations />
              <EnergyActivityLogsPanel />
            </>
          ) : (
            <RowOneOverview />
          )
        ) : activeMilestone === 'M2' ? (
          <MaintenanceDashboardView />
        ) : activeMilestone === 'M3' ? (
          <OccupancySecurityView />
        ) : (
          <CostExecutiveView />
        )}
      </main>

      <ZoneDrillDownModal />
      <IsoReportModal />
      <DepartmentDirectoryModal />
      <EmailConfirmationModal />
      <AiAnalystDrawer />

      {/* Toast Notification */}
      {toast && toast.visible && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 flex items-center gap-2.5 text-xs font-medium shadow-elevated transition-all ${
            toast.isError
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-200'
              : 'border-neutral-800 dark:border-neutral-700 bg-neutral-900 dark:bg-neutral-800 text-white'
          }`}
        >
          {toast.isError ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <EnergyDashboardProvider>
      <DashboardWorkspace />
    </EnergyDashboardProvider>
  );
}
