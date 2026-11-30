import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DashboardHeader } from './components/dashboard/DashboardHeader';
import { RecentDispatchedWidget } from './components/dashboard/RecentDispatchedWidget';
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
import {
  EnergyDashboardProvider,
  useEnergyDashboard,
} from './context/EnergyDashboardContext';
import { MaintenanceDashboardView } from './views/MaintenanceDashboardView';
import { OccupancySecurityView } from './views/OccupancySecurityView';

function DashboardWorkspace() {
  const { activeMilestone, toast } = useEnergyDashboard();

  return (
    <div className="min-h-screen flex flex-col">
      <DashboardHeader />

      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4 flex-1">
        {activeMilestone === 'M1' ? (
          <>
            <RowOneOverview />
            <RowTwoTelemetry />
            <RowThreeBenchmark />
            <RowFourAnalytics />
            <FacilityFloorPlan defaultOverlay="energy" />
            <RowThreeOperations />
            <RecentDispatchedWidget />
          </>
        ) : activeMilestone === 'M2' ? (
          <MaintenanceDashboardView />
        ) : (
          <OccupancySecurityView />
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
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-tooltip flex items-center gap-2.5 text-xs font-medium transition-all ${
            toast.isError
              ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-900 dark:text-rose-200'
              : 'border-slate-200 dark:border-nocBorder bg-slateDark dark:bg-nocCardElevated text-white'
          }`}
        >
          {toast.isError ? (
            <AlertTriangle className="w-4 h-4 text-roseRed shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emeraldAccent shrink-0" />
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
